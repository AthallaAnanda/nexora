package connectors

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"

	"golang.org/x/net/html"
)

type partnerProductOffer struct {
	Currency          string `json:"currency,omitempty"`
	SalePrice         string `json:"sale_price,omitempty"`
	TaxExclusivePrice string `json:"tax_exclusive_price,omitempty"`
}

type partnerProductInventory struct {
	Warehouse string `json:"warehouse_id"`
	Quantity  *int64 `json:"quantity,omitempty"`
}

func (f *providerFeed) fetchPartnerProductContent(ctx context.Context, state *providerCursor, page *Page) error {
	type attributeValue struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}
	type attribute struct {
		ID     string           `json:"id"`
		Name   string           `json:"name"`
		Values []attributeValue `json:"values,omitempty"`
	}
	type sku struct {
		partnerCatalogSKU
		Price     *partnerProductOffer      `json:"price,omitempty"`
		Inventory []partnerProductInventory `json:"inventory,omitempty"`
	}
	var result struct {
		Code *int
		Data *struct {
			ID          string
			Title       string
			Description string
			Status      string                    `json:"product_status"`
			Integrated  []partnerIntegratedStatus `json:"integrated_platform_statuses"`
			Attributes  []attribute               `json:"product_attributes"`
			SKUs        []sku
		}
	}
	path := "product/202309/products/" + f.config.Query
	if err := f.partnerJSON(ctx, http.MethodGet, path, url.Values{}, nil, &result); err != nil {
		return err
	}
	if result.Code == nil || *result.Code != 0 {
		return &feedError{code: "PROVIDER_REJECTED"}
	}
	if result.Data == nil || result.Data.ID != f.config.Query {
		return &feedError{code: "CATALOG_DETAIL_UNAVAILABLE"}
	}
	product := result.Data
	status, err := partnerCatalogStatus(f.config.Platform, product.Status, product.Integrated)
	if err != nil {
		return err
	}
	present := status != ""
	var payload struct {
		Marketplace string      `json:"marketplace"`
		ProductID   string      `json:"partner_product_id"`
		Present     bool        `json:"channel_present"`
		Status      string      `json:"status,omitempty"`
		Title       string      `json:"title,omitempty"`
		Description string      `json:"description_text,omitempty"`
		Attributes  []attribute `json:"attributes,omitempty"`
		SKUs        []sku       `json:"skus,omitempty"`
	}
	payload.Marketplace, payload.ProductID, payload.Present, payload.Status = f.config.Platform, product.ID, present, status
	if present {
		payload.Title = product.Title
		payload.Description = partnerDescriptionText(product.Description)
		payload.Attributes, payload.SKUs = product.Attributes, product.SKUs
		seen := make(map[string]bool, len(payload.SKUs))
		for i := range payload.SKUs {
			item := &payload.SKUs[i]
			if !validSourceIdentifier(item.ID) || seen[item.ID] {
				return &feedError{code: "INVALID_PROVIDER_RESPONSE"}
			}
			seen[item.ID] = true
			if f.config.Platform == "tokopedia" {
				item.Price, item.Inventory = nil, nil
			}
		}
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	page.Records = append(page.Records, Record{Stream: "product_content", SourceID: product.ID, SourceUpdatedAt: state.End, Payload: raw, existingOnly: !present})
	return nil
}

func partnerDescriptionText(value string) string {
	tokenizer := html.NewTokenizer(strings.NewReader(value))
	var text strings.Builder
	var skip string
	for {
		kind := tokenizer.Next()
		switch kind {
		case html.ErrorToken:
			return strings.Join(strings.Fields(text.String()), " ")
		case html.StartTagToken, html.EndTagToken, html.SelfClosingTagToken:
			name, _ := tokenizer.TagName()
			tag := string(name)
			if kind == html.StartTagToken && (tag == "script" || tag == "style") {
				skip = tag
			} else if kind == html.EndTagToken && skip == tag {
				skip = ""
			}
			switch tag {
			case "p", "div", "br", "li", "tr", "td":
				text.WriteByte(' ')
			}
		case html.TextToken:
			if skip == "" {
				text.Write(tokenizer.Text())
			}
		}
	}
}
