package connectors

import (
	"context"
	"encoding/json"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type shopeeCatalogItem struct {
	ID      int64  `json:"item_id"`
	Status  string `json:"item_status"`
	Updated int64  `json:"update_time"`
}

type shopeeCatalogOffer struct {
	Prices []struct {
		Currency string       `json:"currency,omitempty"`
		Current  *json.Number `json:"current_price,omitempty"`
		Original *json.Number `json:"original_price,omitempty"`
	} `json:"price_info,omitempty"`
	Stock *struct {
		Summary *struct {
			Available *int `json:"total_available_stock,omitempty"`
		} `json:"summary_info,omitempty"`
	} `json:"stock_info_v2,omitempty"`
}

type shopeeCatalogDetails struct {
	shopeeCatalogItem
	shopeeCatalogOffer
	Title       string `json:"item_name,omitempty"`
	SKU         string `json:"item_sku,omitempty"`
	Category    *int64 `json:"category_id,omitempty"`
	HasModel    *bool  `json:"has_model,omitempty"`
	Description string `json:"description,omitempty"`
	Attributes  []struct {
		ID     int64  `json:"attribute_id"`
		Name   string `json:"original_attribute_name,omitempty"`
		Values []struct {
			ID   int64  `json:"value_id"`
			Name string `json:"original_value_name,omitempty"`
			Unit string `json:"value_unit,omitempty"`
		} `json:"attribute_value_list,omitempty"`
	} `json:"attribute_list,omitempty"`
}

type shopeeCatalogDescription struct {
	Extended struct {
		Fields []struct {
			Type string `json:"field_type"`
			Text string `json:"text"`
		} `json:"field_list"`
	} `json:"extended_description"`
}

type shopeeCatalogModels struct {
	Tiers []struct {
		Name    string `json:"name"`
		Options []struct {
			Name string `json:"option"`
		} `json:"option_list"`
	} `json:"tier_variation,omitempty"`
	Models []struct {
		shopeeCatalogOffer
		ID     int64  `json:"model_id"`
		SKU    string `json:"model_sku,omitempty"`
		Status string `json:"model_status,omitempty"`
		Tiers  []int  `json:"tier_index,omitempty"`
	} `json:"model"`
}

func (f *providerFeed) fetchShopeeCatalog(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	const pageSize = 10
	offset := 0
	if state.Token != "" {
		var err error
		offset, err = strconv.Atoi(state.Token)
		if err != nil || offset < 0 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
	}
	query := url.Values{
		"offset": {strconv.Itoa(offset)}, "page_size": {strconv.Itoa(pageSize)},
		"item_status": {"NORMAL", "UNLIST", "BANNED", "REVIEWING", "SELLER_DELETE", "SHOPEE_DELETE"},
	}
	if !state.Start.IsZero() {
		query.Set("update_time_from", strconv.FormatInt(state.Start.Unix(), 10))
		query.Set("update_time_to", strconv.FormatInt(state.End.Unix(), 10))
	}
	var listed struct {
		Error    string
		Response *struct {
			Items []shopeeCatalogItem `json:"item"`
			More  *bool               `json:"has_next_page"`
			Next  int                 `json:"next_offset"`
		}
	}
	if err := f.shopeeGET(ctx, "product/get_item_list", query, &listed); err != nil {
		return false, err
	}
	if err := shopeeResponseError(listed.Error); err != nil {
		return false, err
	}
	if listed.Response == nil || listed.Response.More == nil || len(listed.Response.Items) > pageSize ||
		(*listed.Response.More && (listed.Response.Next <= offset || len(listed.Response.Items) == 0)) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	expected := make(map[int64]shopeeCatalogItem, len(listed.Response.Items))
	seen := make(map[int64]bool, len(listed.Response.Items))
	var ids []string
	for _, item := range listed.Response.Items {
		if seen[item.ID] || item.ID <= 0 || item.Status == "" || item.Updated <= 0 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		seen[item.ID] = true
		if item.Updated > state.End.Unix() {
			continue
		}
		if shopeeDeletedListing(item.Status) {
			if err := addShopeeCatalogRecord(page, state.End, shopeeCatalogDetails{shopeeCatalogItem: item}, nil); err != nil {
				return false, err
			}
			continue
		}
		expected[item.ID] = item
		ids = append(ids, strconv.FormatInt(item.ID, 10))
	}
	if len(ids) > 0 {
		if err := f.fetchShopeeCatalogDetails(ctx, state, page, expected, ids); err != nil {
			return false, err
		}
	}
	if *listed.Response.More {
		state.Token = strconv.Itoa(listed.Response.Next)
		page.Pause = time.Second
	}
	return *listed.Response.More, nil
}

func (f *providerFeed) fetchShopeeCatalogDetails(ctx context.Context, state *providerCursor, page *Page, expected map[int64]shopeeCatalogItem, ids []string) error {
	var result struct {
		Error    string
		Response struct {
			Items []struct {
				shopeeCatalogDetails
				DescriptionInfo shopeeCatalogDescription `json:"description_info"`
				DescriptionType string                   `json:"description_type"`
			} `json:"item_list"`
		}
	}
	query := url.Values{"item_id_list": {strings.Join(ids, ",")}}
	if err := f.shopeeGET(ctx, "product/get_item_base_info", query, &result); err != nil {
		return err
	}
	if err := shopeeResponseError(result.Error); err != nil {
		return err
	}
	for _, detail := range result.Response.Items {
		item := detail.shopeeCatalogDetails
		listed, ok := expected[item.ID]
		if !ok || item.Updated < listed.Updated || item.Status == "" {
			return &feedError{code: "CATALOG_DETAIL_UNAVAILABLE"}
		}
		delete(expected, item.ID)
		if item.Updated > state.End.Unix() {
			continue
		}
		if shopeeDeletedListing(item.Status) {
			item = shopeeCatalogDetails{shopeeCatalogItem: item.shopeeCatalogItem}
		} else if item.HasModel == nil {
			return &feedError{code: "CATALOG_DETAIL_UNAVAILABLE"}
		}
		if (detail.DescriptionType == "extended" || item.Description == "") && !shopeeDeletedListing(item.Status) {
			var text []string
			for _, field := range detail.DescriptionInfo.Extended.Fields {
				if field.Type == "text" && field.Text != "" {
					text = append(text, field.Text)
				}
			}
			item.Description = strings.Join(text, "\n")
		}
		var models *shopeeCatalogModels
		if item.HasModel != nil && *item.HasModel {
			var err error
			models, err = f.fetchShopeeCatalogModels(ctx, item.ID)
			if err != nil {
				return err
			}
		}
		if err := addShopeeCatalogRecord(page, state.End, item, models); err != nil {
			return err
		}
	}
	if len(expected) > 0 {
		return &feedError{code: "CATALOG_DETAIL_UNAVAILABLE"}
	}
	return nil
}

func (f *providerFeed) fetchShopeeCatalogModels(ctx context.Context, id int64) (*shopeeCatalogModels, error) {
	var result struct {
		Error    string
		Response *shopeeCatalogModels
	}
	if err := f.shopeeGET(ctx, "product/get_model_list", url.Values{"item_id": {strconv.FormatInt(id, 10)}}, &result); err != nil {
		return nil, err
	}
	if err := shopeeResponseError(result.Error); err != nil {
		return nil, err
	}
	if result.Response == nil || len(result.Response.Models) == 0 {
		return nil, &feedError{code: "CATALOG_DETAIL_UNAVAILABLE"}
	}
	seen := make(map[int64]bool, len(result.Response.Models))
	for _, model := range result.Response.Models {
		if model.ID <= 0 || seen[model.ID] {
			return nil, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		seen[model.ID] = true
	}
	return result.Response, nil
}

func shopeeDeletedListing(status string) bool {
	return status == "SELLER_DELETE" || status == "SHOPEE_DELETE"
}

func addShopeeCatalogRecord(page *Page, observedAt time.Time, item shopeeCatalogDetails, models *shopeeCatalogModels) error {
	payload, err := json.Marshal(struct {
		shopeeCatalogDetails
		Marketplace string               `json:"marketplace"`
		Variants    *shopeeCatalogModels `json:"variants,omitempty"`
	}{item, "shopee", models})
	if err != nil {
		return err
	}
	// Model stock and price do not carry version timestamps.
	page.Records = append(page.Records, Record{Stream: "catalog", SourceID: strconv.FormatInt(item.ID, 10), SourceUpdatedAt: observedAt, Payload: payload})
	return nil
}
