package connectors

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

func (f *providerFeed) shopeeGET(ctx context.Context, path string, query url.Values, output any) error {
	address := f.base.JoinPath("api", "v2", path)
	timestamp := strconv.FormatInt(time.Now().Unix(), 10)
	key := os.Getenv(f.config.SigningKeyEnv)
	if key == "" {
		return &feedError{code: "CONFIGURATION_REQUIRED"}
	}
	signer := hmac.New(sha256.New, []byte(key))
	_, _ = signer.Write([]byte(f.config.PartnerID + "/" + strings.TrimPrefix(address.EscapedPath(), "/") + timestamp + f.token + f.config.Account))
	query.Set("partner_id", f.config.PartnerID)
	query.Set("shop_id", f.config.Account)
	query.Set("timestamp", timestamp)
	query.Set("access_token", f.token)
	query.Set("sign", hex.EncodeToString(signer.Sum(nil)))
	address.RawQuery = query.Encode()
	return providerJSON(ctx, "GET", address, "", "", nil, output)
}

func shopeeResponseError(code string) error {
	switch code {
	case "error_auth", "error_permission", "error_access_token", "error_api_call_restricted":
		return &feedError{code: "AUTHORIZATION_REQUIRED"}
	case "error_rate_limit":
		return &feedError{code: "RATE_LIMITED", retryable: true}
	case "error_server", "error_system_busy", "error_inner":
		return &feedError{code: "PROVIDER_UNAVAILABLE", retryable: true}
	case "":
		return nil
	default:
		return &feedError{code: "PROVIDER_REJECTED"}
	}
}

type shopeeOrder struct {
	ID       string       `json:"order_sn"`
	Status   string       `json:"order_status"`
	Created  *int64       `json:"create_time,omitempty"`
	Updated  int64        `json:"update_time"`
	Currency string       `json:"currency,omitempty"`
	Total    *json.Number `json:"total_amount,omitempty"`
	Items    []struct {
		OrderItemID *int64       `json:"order_item_id,omitempty"`
		ItemID      int64        `json:"item_id"`
		ModelID     *int64       `json:"model_id,omitempty"`
		ItemSKU     string       `json:"item_sku,omitempty"`
		ModelSKU    string       `json:"model_sku,omitempty"`
		Quantity    int          `json:"model_quantity_purchased"`
		Original    *json.Number `json:"model_original_price,omitempty"`
		Discounted  *json.Number `json:"model_discounted_price,omitempty"`
	} `json:"item_list"`
}

func (f *providerFeed) fetchShopeeOrders(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	query := url.Values{"time_range_field": {"update_time"}, "time_from": {strconv.FormatInt(state.Start.Unix(), 10)},
		"time_to": {strconv.FormatInt(state.End.Unix(), 10)}, "page_size": {"50"}}
	if state.Token != "" {
		query.Set("cursor", state.Token)
	}
	var listed struct {
		Error    string
		Response *struct {
			Orders []struct {
				ID string `json:"order_sn"`
			} `json:"order_list"`
			More bool
			Next string `json:"next_cursor"`
		}
	}
	if err := f.shopeeGET(ctx, "order/get_order_list", query, &listed); err != nil {
		return false, err
	}
	if err := shopeeResponseError(listed.Error); err != nil {
		return false, err
	}
	if listed.Response == nil || len(listed.Response.Orders) > 50 ||
		(listed.Response.More && (listed.Response.Next == "" || listed.Response.Next == state.Token || len(listed.Response.Orders) == 0)) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	orders := listed.Response.Orders
	if len(orders) > 0 {
		expected := make(map[string]bool, len(orders))
		ids := make([]string, 0, len(orders))
		for _, order := range orders {
			if order.ID == "" || strings.ContainsAny(order.ID, ",\x00") || expected[order.ID] {
				return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
			}
			expected[order.ID] = true
			ids = append(ids, order.ID)
		}
		var detailed struct {
			Error    string
			Response struct {
				Orders []shopeeOrder `json:"order_list"`
			}
		}
		params := url.Values{"order_sn_list": {strings.Join(ids, ",")}, "response_optional_fields": {"item_list,total_amount"}}
		if err := f.shopeeGET(ctx, "order/get_order_detail", params, &detailed); err != nil {
			return false, err
		}
		if err := shopeeResponseError(detailed.Error); err != nil {
			return false, err
		}
		for _, order := range detailed.Response.Orders {
			if !expected[order.ID] || order.Updated <= 0 || order.Items == nil {
				return false, &feedError{code: "ORDER_DETAIL_UNAVAILABLE"}
			}
			if time.Unix(order.Updated, 0).After(state.End) {
				// An order updated after this window belongs to a subsequent sync.
				delete(expected, order.ID)
				continue
			}
			for _, item := range order.Items {
				if item.ItemID <= 0 || item.Quantity <= 0 {
					return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
				}
			}
			payload, err := json.Marshal(order)
			if err != nil {
				return false, err
			}
			page.Records = append(page.Records, Record{Stream: "orders", SourceID: order.ID, SourceUpdatedAt: time.Unix(order.Updated, 0).UTC(), Payload: payload})
			delete(expected, order.ID)
		}
		if len(expected) > 0 {
			return false, &feedError{code: "ORDER_DETAIL_UNAVAILABLE"}
		}
	}
	state.Token = listed.Response.Next
	return listed.Response.More, nil
}

func (f *providerFeed) fetchShopeeReviews(ctx context.Context, state *providerCursor, page *Page) (bool, error) {
	query := url.Values{"item_id": {f.config.Query}, "cursor": {state.Token}, "page_size": {"50"}}
	var result struct {
		Error    string
		Response *struct {
			More    bool
			Next    string `json:"next_cursor"`
			Reviews []struct {
				ID        json.RawMessage `json:"comment_id"`
				Item      int64           `json:"item_id"`
				Models    []int64         `json:"model_id_list,omitempty"`
				Published int64           `json:"create_time"`
				Rating    *int            `json:"rating_star,omitempty"`
				Text      *string         `json:"comment,omitempty"`
				Hidden    bool            `json:"hidden"`
			} `json:"item_comment_list"`
		}
	}
	if err := f.shopeeGET(ctx, "product/get_comment", query, &result); err != nil {
		return false, err
	}
	if err := shopeeResponseError(result.Error); err != nil {
		return false, err
	}
	if result.Response == nil || (result.Response.More && (result.Response.Next == "" || result.Response.Next == state.Token)) {
		return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	expected, _ := strconv.ParseUint(f.config.Query, 10, 63)
	for _, review := range result.Response.Reviews {
		id, ok := shopeeReviewID(review.ID)
		if !ok || review.Item != int64(expected) || review.Published <= 0 {
			return false, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		published := time.Unix(review.Published, 0).UTC()
		if published.After(state.End) {
			continue
		}
		if review.Hidden {
			review.Text = nil
			review.Rating = nil
		} else if review.Rating != nil && (*review.Rating < 1 || *review.Rating > 5) {
			review.Rating = nil
		}
		payload, err := json.Marshal(struct {
			ID        string    `json:"source_review_id"`
			Item      int64     `json:"source_listing_id"`
			Models    []int64   `json:"model_ids,omitempty"`
			Published time.Time `json:"published_at"`
			Rating    *int      `json:"rating,omitempty"`
			Text      *string   `json:"text,omitempty"`
			Hidden    bool      `json:"hidden"`
		}{id, review.Item, review.Models, published, review.Rating, review.Text, review.Hidden})
		if err != nil {
			return false, err
		}
		page.Records = append(page.Records, Record{Stream: "reviews", SourceID: id, SourceUpdatedAt: state.End, Payload: payload})
	}
	state.Token = result.Response.Next
	return result.Response.More, nil
}

func shopeeReviewID(raw json.RawMessage) (string, bool) {
	var id string
	if json.Unmarshal(raw, &id) != nil {
		id = string(raw)
	}
	parsed, err := strconv.ParseUint(id, 10, 64)
	return id, err == nil && parsed > 0
}
