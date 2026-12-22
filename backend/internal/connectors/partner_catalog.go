package connectors

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

type partnerCatalogSKU struct {
	ID        string `json:"id"`
	SellerSKU string `json:"seller_sku,omitempty"`
}

type partnerCatalogProduct struct {
	ID         string                    `json:"id"`
	Title      string                    `json:"title"`
	Status     string                    `json:"status"`
	Updated    int64                     `json:"update_time"`
	SKUs       []partnerCatalogSKU       `json:"skus"`
	Integrated []partnerIntegratedStatus `json:"integrated_platform_statuses"`
}

func (f *providerFeed) fetchPartnerCatalog(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	const pageSize = 100
	query := url.Values{"page_size": {strconv.Itoa(pageSize)}}
	if state.Token != "" {
		query.Set("page_token", state.Token)
	}
	filter := struct {
		Status  string `json:"status"`
		After   int64  `json:"update_time_ge,omitempty"`
		Through int64  `json:"update_time_le"`
	}{Status: "ALL", Through: state.End.Unix()}
	if !state.Start.IsZero() {
		filter.After = state.Start.Unix()
	}
	body, err := json.Marshal(filter)
	if err != nil {
		return false, err
	}
	var result struct {
		Code *int
		Data *struct {
			Next     string                  `json:"next_page_token"`
			Products []partnerCatalogProduct `json:"products"`
		}
	}
	if err := f.partnerJSON(ctx, http.MethodPost, "product/202502/products/search", query, body, &result); err != nil {
		return false, err
	}
	if result.Code == nil || *result.Code != 0 {
		return false, &feedError{code: "PROVIDER_REJECTED"}
	}
	if result.Data == nil || len(result.Data.Products) > pageSize || (result.Data.Next != "" && result.Data.Next == state.Token) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, product := range result.Data.Products {
		if !validSourceIdentifier(product.ID) || product.Updated <= 0 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		updated := time.Unix(product.Updated, 0).UTC()
		if updated.After(state.End) {
			continue
		}
		status, err := partnerCatalogStatus(f.config.Platform, product.Status, product.Integrated)
		if err != nil {
			return false, err
		}
		present := status != ""
		if !present {
			// The provider still knows the product but no longer reports this channel.
			product.Title, product.SKUs = "", nil
		}
		seen := make(map[string]bool, len(product.SKUs))
		for _, sku := range product.SKUs {
			if !validSourceIdentifier(sku.ID) || seen[sku.ID] {
				return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
			}
			seen[sku.ID] = true
		}
		payload, err := json.Marshal(struct {
			Marketplace      string              `json:"marketplace"`
			PartnerProductID string              `json:"partner_product_id"`
			Title            string              `json:"title,omitempty"`
			ChannelPresent   bool                `json:"channel_present"`
			Status           string              `json:"status,omitempty"`
			SKUs             []partnerCatalogSKU `json:"skus,omitempty"`
		}{f.config.Platform, product.ID, product.Title, present, status, product.SKUs})
		if err != nil {
			return false, err
		}
		page.Records = append(page.Records, Record{Stream: "catalog", SourceID: product.ID, SourceUpdatedAt: updated, Payload: payload, existingOnly: !present})
	}
	state.Token = result.Data.Next
	return state.Token != "", nil
}

type partnerIntegratedStatus struct {
	Platform string `json:"platform"`
	Status   string `json:"status"`
}

func partnerCatalogStatus(platform, tiktokStatus string, integrated []partnerIntegratedStatus) (string, error) {
	var tokopediaStatus string
	for _, item := range integrated {
		if item.Platform != "TOKOPEDIA" {
			continue
		}
		if item.Status == "" || tokopediaStatus != "" {
			return "", &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		tokopediaStatus = item.Status
	}
	if tiktokStatus == "" && tokopediaStatus == "" {
		return "", &feedError{code: "CATALOG_CHANNEL_UNAVAILABLE"}
	}
	if platform == "tokopedia" {
		return tokopediaStatus, nil
	}
	return tiktokStatus, nil
}
