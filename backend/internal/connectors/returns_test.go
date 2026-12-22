package connectors

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestShopeeReturns(t *testing.T) {
	t.Setenv("TEST_SHOPEE_RETURNS_KEY", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		if r.URL.Path != "/api/v2/returns/get_return_list" || query.Get("sign") == "" ||
			query.Get("update_time_from") == "" || query.Get("update_time_to") == "" {
			t.Errorf("unexpected return list request")
		}
		switch query.Get("page_no") {
		case "0":
			fmt.Fprint(w, `{"response":{"more":true,"return":[{"return_sn":"first","order_sn":"order","status":"REQUESTED","update_time":1700000000,"refund_amount":0,"user":{"email":"private"},"text_reason":"private"}]}}`)
		case "1":
			fmt.Fprint(w, `{"response":{"more":false,"return":[{"return_sn":"second","order_sn":"order","status":"REFUND_PAID","currency":"IDR","update_time":1700000001,"is_partial_quantity_return":true,"refund_amount":5248.25,"needs_logistics":false,"item":[{"item_id":12,"model_id":3,"amount":1,"refund_amount":5248.25,"images":["private"]}]}]}}`)
		default:
			t.Error("invalid page number")
		}
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL)
	f, err := makeFeed(profileConfig{Adapter: "shopee", Platform: "shopee", Account: "42", PartnerID: "1",
		SigningKeyEnv: "TEST_SHOPEE_RETURNS_KEY", Streams: []string{"returns"}}, base, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	first, err := f.Fetch(context.Background(), "", "")
	if err != nil || first.NextCursor == "" || first.NextCheckpoint != "" || len(first.Records) != 1 {
		t.Fatalf("first page = %+v, %v", first, err)
	}
	if payload := string(first.Records[0].Payload); strings.Contains(payload, "private") ||
		!strings.Contains(payload, `"refund_amount":0`) || !strings.Contains(payload, "REQUESTED") {
		t.Fatalf("unexpected pending return payload %s", payload)
	}
	last, err := f.Fetch(context.Background(), "", first.NextCursor)
	if err != nil || last.NextCursor != "" || last.NextCheckpoint == "" || len(last.Records) != 1 {
		t.Fatalf("last page = %+v, %v", last, err)
	}
	record := last.Records[0]
	if payload := string(record.Payload); record.Stream != "returns" || record.SourceID != "second" ||
		record.SourceUpdatedAt.Unix() != 1700000001 || strings.Contains(payload, "private") ||
		!strings.Contains(payload, `"refund_amount":5248.25`) || !strings.Contains(payload, `"amount":1`) ||
		!strings.Contains(payload, `"is_partial_quantity_return":true`) || !strings.Contains(payload, `"needs_logistics":false`) {
		t.Fatalf("unexpected completed return %+v", record)
	}
}

func TestShopeeReverseTrackingRequiresDirectSellerDelivery(t *testing.T) {
	t.Setenv("TEST_SHOPEE_RETURNS_KEY", "fixture")
	tests := []struct {
		name, tracking string
		delivered      bool
		fail           bool
	}{
		{"delivered", `{"return_sn":"return-1","return_refund_request_type":0,"validation_type":"seller_validation","reverse_logistics_status":"LOGISTICS_DELIVERY_DONE","reverse_logistics_update_time":1700000002,"tracking_number":"private"}`, true, false},
		{"warehouse", `{"return_sn":"return-1","return_refund_request_type":0,"validation_type":"warehouse_validation","reverse_logistics_status":"LOGISTICS_DELIVERY_DONE","reverse_logistics_update_time":1700000002}`, false, false},
		{"still shipping", `{"return_sn":"return-1","return_refund_request_type":0,"validation_type":"seller_validation","reverse_logistics_status":"LOGISTICS_PICKUP_DONE","reverse_logistics_update_time":1700000002}`, false, false},
		{"wrong return", `{"return_sn":"other","return_refund_request_type":0,"validation_type":"seller_validation","reverse_logistics_status":"LOGISTICS_DELIVERY_DONE","reverse_logistics_update_time":1700000002}`, false, true},
		{"missing delivery time", `{"return_sn":"return-1","return_refund_request_type":0,"validation_type":"seller_validation","reverse_logistics_status":"LOGISTICS_DELIVERY_DONE"}`, false, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				query := r.URL.Query()
				switch r.URL.Path {
				case "/api/v2/returns/get_return_list":
					if query.Get("page_size") != "10" {
						t.Error("expected bounded list page for reverse tracking")
					}
					fmt.Fprint(w, `{"response":{"more":false,"return":[{"return_sn":"return-1","order_sn":"order","status":"REFUND_PAID","update_time":1700000000,"needs_logistics":true},{"return_sn":"no-shipment","order_sn":"order","status":"REFUND_PAID","update_time":1700000001,"needs_logistics":false,"return_delivered_at":1700000002}]}}`)
				case "/api/v2/returns/get_reverse_tracking_info":
					if query.Get("return_sn") != "return-1" || query.Get("shop_id") != "42" || query.Get("sign") == "" {
						t.Error("expected signed lookup for an eligible case")
					}
					fmt.Fprintf(w, `{"response":%s}`, tc.tracking)
				default:
					t.Errorf("unexpected path %s", r.URL.Path)
					w.WriteHeader(http.StatusNotFound)
				}
			}))
			defer server.Close()
			base, _ := url.Parse(server.URL)
			feed, err := makeFeed(profileConfig{Adapter: "shopee", Platform: "shopee", Account: "42", PartnerID: "1",
				SigningKeyEnv: "TEST_SHOPEE_RETURNS_KEY", Streams: []string{"returns"}, ReverseTracking: true}, base, "fixture")
			if err != nil {
				t.Fatal(err)
			}
			page, err := feed.Fetch(context.Background(), "", "")
			if tc.fail {
				var failure *feedError
				if !errors.As(err, &failure) || failure.code != "INVALID_PROVIDER_RESPONSE" || page.NextCheckpoint != "" || len(page.Records) != 0 {
					t.Fatalf("invalid tracking published a page: %+v (%v)", page, err)
				}
				return
			}
			if err != nil || len(page.Records) != 2 || page.NextCheckpoint == "" {
				t.Fatalf("invalid page: %+v (%v)", page, err)
			}
			payload := string(page.Records[0].Payload)
			if strings.Contains(payload, `"return_delivered_at":1700000002`) != tc.delivered || strings.Contains(payload, "private") ||
				strings.Contains(string(page.Records[1].Payload), "return_delivered_at") {
				t.Fatalf("unexpected tracking projection: %+v", page.Records)
			}
		})
	}
}

func TestPartnerReturnsByOrderChannel(t *testing.T) {
	t.Setenv("TEST_PARTNER_RETURNS_KEY", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		if query.Get("sign") == "" || query.Get("shop_cipher") != "cipher" || r.Header.Get("x-tts-access-token") != "fixture" {
			t.Error("expected a signed Partner Center request")
		}
		switch r.URL.Path {
		case "/return_refund/202610/returns/search":
			if r.Method != http.MethodPost || query.Get("page_size") != "50" {
				t.Error("expected a paginated POST request")
			}
			if query.Get("page_token") == "next" {
				fmt.Fprint(w, `{"code":0,"data":{}}`)
				return
			}
			fmt.Fprint(w, `{"code":0,"data":{"next_page_token":"next","return_orders":[{"return_id":"first","order_id":"101","return_type":"REFUND","return_status":"RETURN_OR_REFUND_REQUEST_COMPLETE","update_time":1700000000,"buyer_user_id":"private","refund_amount":{"currency":"IDR","refund_total":"12200.75"},"pre_return_id":"previous","return_line_items":[{"return_line_item_id":"line","order_line_item_id":"order-line","sku_id":"sku","product_image":{"url":"private"}}]},{"return_id":"second","order_id":"102","return_type":"RETURN_AND_REFUND","return_status":"AWAITING_BUYER_SHIP","update_time":1700000001}]}}`)
		case "/order/202507/orders":
			if r.Method != http.MethodGet || query.Get("ids") != "101,102" || r.Header.Get("Content-Type") != "" {
				t.Error("expected one order-channel lookup")
			}
			fmt.Fprint(w, `{"code":0,"data":{"orders":[{"id":"102","commerce_platform":"TIKTOK_SHOP_APP"},{"id":"101","commerce_platform":"TOKOPEDIA","buyer_email":"private"}]}}`)
		default:
			t.Errorf("unexpected path %s", r.URL.Path)
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL)
	for platform, expected := range map[string]string{"tokopedia": "first", "tiktok_shop": "second"} {
		t.Run(platform, func(t *testing.T) {
			f, err := makeFeed(profileConfig{Adapter: "tiktok_shop", Platform: platform, Account: "cipher", PartnerID: "app",
				SigningKeyEnv: "TEST_PARTNER_RETURNS_KEY", Streams: []string{"returns"}}, base, "fixture")
			if err != nil {
				t.Fatal(err)
			}
			first, err := f.Fetch(context.Background(), "", "")
			if err != nil || first.NextCursor == "" || first.NextCheckpoint != "" || len(first.Records) != 1 || first.Records[0].SourceID != expected {
				t.Fatalf("first page = %+v, %v", first, err)
			}
			payload := string(first.Records[0].Payload)
			if strings.Contains(payload, "private") || (platform == "tokopedia" &&
				(!strings.Contains(payload, `"refund_total":"12200.75"`) || !strings.Contains(payload, `"order_line_item_id":"order-line"`) ||
					!strings.Contains(payload, `"pre_return_id":"previous"`))) {
				t.Fatalf("unexpected return payload %s", payload)
			}
			last, err := f.Fetch(context.Background(), "", first.NextCursor)
			if err != nil || last.NextCheckpoint == "" || last.NextCursor != "" || len(last.Records) != 0 {
				t.Fatalf("last page = %+v, %v", last, err)
			}
		})
	}
}

func TestPartnerReturnsKeepCheckpointWithoutVerifiedChannel(t *testing.T) {
	t.Setenv("TEST_PARTNER_RETURNS_KEY", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			fmt.Fprint(w, `{"code":0,"data":{"return_orders":[{"return_id":"first","order_id":"101","return_type":"REFUND","return_status":"RETURN_OR_REFUND_REQUEST_COMPLETE","update_time":1700000000}]}}`)
			return
		}
		fmt.Fprint(w, `{"code":0,"data":{"orders":[]}}`)
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL)
	f, err := makeFeed(profileConfig{Adapter: "tiktok_shop", Platform: "tokopedia", Account: "cipher", PartnerID: "app",
		SigningKeyEnv: "TEST_PARTNER_RETURNS_KEY", Streams: []string{"returns"}}, base, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	p, err := f.Fetch(context.Background(), "", "")
	var providerError *feedError
	if !errors.As(err, &providerError) || providerError.code != "ORDER_CHANNEL_UNAVAILABLE" ||
		p.NextCheckpoint != "" || p.NextCursor != "" || len(p.Records) != 0 {
		t.Fatalf("page = %+v, error = %v", p, err)
	}
}
