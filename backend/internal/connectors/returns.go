package connectors

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type shopeeReturn struct {
	ID          string       `json:"return_sn"`
	Order       string       `json:"order_sn"`
	Status      string       `json:"status"`
	Type        string       `json:"return_refund_type,omitempty"`
	Updated     int64        `json:"update_time"`
	Created     *int64       `json:"create_time,omitempty"`
	Currency    string       `json:"currency,omitempty"`
	Refund      *json.Number `json:"refund_amount,omitempty"`
	Partial     *bool        `json:"is_partial_quantity_return,omitempty"`
	Logistics   *bool        `json:"needs_logistics,omitempty"`
	DeliveredAt *int64       `json:"return_delivered_at,omitempty"`
	Items       []struct {
		ItemID       int64        `json:"item_id"`
		ModelID      *int64       `json:"model_id,omitempty"`
		ItemSKU      string       `json:"item_sku,omitempty"`
		VariationSKU string       `json:"variation_sku,omitempty"`
		Quantity     *int         `json:"amount,omitempty"`
		Refund       *json.Number `json:"refund_amount,omitempty"`
		MainItem     *bool        `json:"is_main_item,omitempty"`
	} `json:"item,omitempty"`
}

func (f *providerFeed) fetchShopeeReturns(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	pageSize := 50
	if f.config.ReverseTracking {
		pageSize = 10
	}
	query := url.Values{
		"update_time_from": {strconv.FormatInt(state.Start.Unix(), 10)},
		"update_time_to":   {strconv.FormatInt(state.End.Unix(), 10)},
		"page_no":          {strconv.Itoa(state.Page)},
		"page_size":        {strconv.Itoa(pageSize)},
	}
	var result struct {
		Error    string
		Response *struct {
			More    *bool
			Returns []shopeeReturn `json:"return"`
		}
	}
	if err := f.shopeeGET(ctx, "returns/get_return_list", query, &result); err != nil {
		return false, err
	}
	if err := shopeeResponseError(result.Error); err != nil {
		return false, err
	}
	if result.Response == nil || result.Response.More == nil || len(result.Response.Returns) > pageSize ||
		(*result.Response.More && len(result.Response.Returns) == 0) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	for _, item := range result.Response.Returns {
		if item.ID == "" || item.Order == "" || item.Status == "" || item.Updated <= 0 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		updated := time.Unix(item.Updated, 0).UTC()
		if updated.After(state.End) {
			continue
		}
		// The list response does not prove that a parcel reached the seller.
		item.DeliveredAt = nil
		if f.config.ReverseTracking {
			if item.Logistics != nil && *item.Logistics &&
				(item.Status == "ACCEPTED" || item.Status == "REFUND_PAID" || item.Status == "CLOSED") {
				var err error
				item.DeliveredAt, err = f.fetchShopeeReturnDelivery(ctx, item.ID)
				if err != nil {
					return false, err
				}
			}
			// A newer logistics observation can change even when update_time is unchanged.
			updated = state.End
		}
		payload, err := json.Marshal(item)
		if err != nil {
			return false, err
		}
		page.Records = append(page.Records, Record{Stream: "returns", SourceID: item.ID, SourceUpdatedAt: updated, Payload: payload})
	}
	if f.config.ReverseTracking && *result.Response.More {
		page.Pause = time.Second
	}
	return *result.Response.More, nil
}

func (f *providerFeed) fetchShopeeReturnDelivery(ctx context.Context, id string) (*int64, error) {
	var result struct {
		Error    string
		Response *struct {
			ID             string `json:"return_sn"`
			RequestType    *int   `json:"return_refund_request_type"`
			ValidationType string `json:"validation_type"`
			Status         string `json:"reverse_logistics_status"`
			Updated        int64  `json:"reverse_logistics_update_time"`
		}
	}
	query := url.Values{"return_sn": {id}}
	if err := f.shopeeGET(ctx, "returns/get_reverse_tracking_info", query, &result); err != nil {
		return nil, err
	}
	if result.Error == "returns.error_reverse_logistics_tracking_info" {
		return nil, &feedError{code: "PROVIDER_UNAVAILABLE", retryable: true}
	}
	if err := shopeeResponseError(result.Error); err != nil {
		return nil, err
	}
	tracking := result.Response
	if tracking == nil || tracking.ID != id {
		return nil, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	if tracking.RequestType == nil || *tracking.RequestType != 0 || tracking.ValidationType != "seller_validation" ||
		tracking.Status != "LOGISTICS_DELIVERY_DONE" {
		return nil, nil
	}
	if tracking.Updated <= 0 || tracking.Updated > time.Now().Unix() {
		return nil, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	return &tracking.Updated, nil
}

type partnerRefund struct {
	Currency string `json:"currency,omitempty"`
	Total    string `json:"refund_total,omitempty"`
	Subtotal string `json:"refund_subtotal,omitempty"`
}

type partnerReturn struct {
	ID       string         `json:"return_id"`
	Order    string         `json:"order_id"`
	Previous string         `json:"pre_return_id,omitempty"`
	Next     string         `json:"next_return_id,omitempty"`
	KeepItem *bool          `json:"can_buyer_keep_item,omitempty"`
	Platform string         `json:"commerce_platform,omitempty"`
	Type     string         `json:"return_type"`
	Status   string         `json:"return_status"`
	Updated  int64          `json:"update_time"`
	Created  *int64         `json:"create_time,omitempty"`
	Refund   *partnerRefund `json:"refund_amount,omitempty"`
	Items    []struct {
		ID        string         `json:"return_line_item_id"`
		OrderLine string         `json:"order_line_item_id"`
		SubLine   string         `json:"sub_order_line_item_id,omitempty"`
		SKU       string         `json:"sku_id,omitempty"`
		Refund    *partnerRefund `json:"refund_amount,omitempty"`
	} `json:"return_line_items,omitempty"`
}

func (f *providerFeed) fetchPartnerReturns(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	// Get Order Detail accepts up to 50 IDs, so one lookup can cover the entire page.
	query := url.Values{"page_size": {"50"}}
	if state.Token != "" {
		query.Set("page_token", state.Token)
	}
	body, err := json.Marshal(map[string]int64{"update_time_ge": state.Start.Unix(), "update_time_lt": state.End.Unix()})
	if err != nil {
		return false, err
	}
	var result struct {
		Code *int
		Data *struct {
			Next    string          `json:"next_page_token"`
			Returns []partnerReturn `json:"return_orders"`
		}
	}
	if err := f.partnerJSON(ctx, http.MethodPost, "return_refund/202610/returns/search", query, body, &result); err != nil {
		return false, err
	}
	if result.Code == nil || *result.Code != 0 {
		return false, &feedError{code: "PROVIDER_REJECTED"}
	}
	if result.Data == nil || len(result.Data.Returns) > 50 || (result.Data.Next != "" && result.Data.Next == state.Token) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}

	channels := make(map[string]string, len(result.Data.Returns))
	var orderIDs []string
	for _, item := range result.Data.Returns {
		if item.ID == "" || item.Order == "" || strings.ContainsAny(item.Order, ",\x00") || item.Status == "" || item.Type == "" || item.Updated <= 0 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		if _, seen := channels[item.Order]; !seen {
			channels[item.Order] = ""
			orderIDs = append(orderIDs, item.Order)
		}
	}
	if len(orderIDs) > 0 {
		if err := f.fetchPartnerReturnChannels(ctx, orderIDs, channels); err != nil {
			return false, err
		}
	}
	for _, item := range result.Data.Returns {
		platform := channels[item.Order]
		if item.Platform != "" && partnerOrderPlatform(item.Platform) != partnerOrderPlatform(platform) {
			return false, &feedError{code: "ORDER_CHANNEL_UNAVAILABLE"}
		}
		if partnerOrderPlatform(platform) != f.config.Platform {
			continue
		}
		updated := time.Unix(item.Updated, 0).UTC()
		if !updated.Before(state.End) {
			continue
		}
		item.Platform = platform
		payload, err := json.Marshal(item)
		if err != nil {
			return false, err
		}
		page.Records = append(page.Records, Record{Stream: "returns", SourceID: item.ID, SourceUpdatedAt: updated, Payload: payload})
	}
	state.Token = result.Data.Next
	return state.Token != "", nil
}

func (f *providerFeed) fetchPartnerReturnChannels(ctx context.Context, ids []string, channels map[string]string) error {
	var result struct {
		Code *int
		Data struct {
			Orders []struct {
				ID       string `json:"id"`
				Platform string `json:"commerce_platform"`
			}
		}
	}
	query := url.Values{"ids": {strings.Join(ids, ",")}}
	if err := f.partnerJSON(ctx, http.MethodGet, "order/202507/orders", query, nil, &result); err != nil {
		return err
	}
	if result.Code == nil || *result.Code != 0 || len(result.Data.Orders) != len(ids) {
		return &feedError{code: "ORDER_CHANNEL_UNAVAILABLE"}
	}
	for _, order := range result.Data.Orders {
		if current, expected := channels[order.ID]; !expected || current != "" || partnerOrderPlatform(order.Platform) == "" {
			return &feedError{code: "ORDER_CHANNEL_UNAVAILABLE"}
		}
		channels[order.ID] = order.Platform
	}
	return nil
}
