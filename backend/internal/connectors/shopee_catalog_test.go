package connectors

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestShopeeCatalogPublishesVariantOffersAndDeletion(t *testing.T) {
	t.Setenv("TEST_SHOPEE_CATALOG_KEY", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		if r.Method != http.MethodGet || query.Get("sign") == "" || query.Get("shop_id") != "42" || query.Get("access_token") != "fixture" {
			t.Error("expected a signed Shopee GET")
		}
		switch r.URL.Path {
		case "/api/v2/product/get_item_list":
			if len(query["item_status"]) != 6 || query.Get("page_size") != "10" {
				t.Error("expected supported listing statuses and page size")
			}
			if query.Get("offset") == "23" {
				fmt.Fprint(w, `{"response":{"has_next_page":false,"item":[{"item_id":123,"item_status":"SHOPEE_DELETE","update_time":1767225600}]}}`)
				return
			}
			if query.Get("offset") != "0" || query.Has("update_time_from") || query.Has("update_time_to") {
				t.Error("initial sync should scan the shop catalog")
			}
			fmt.Fprint(w, `{"response":{"has_next_page":true,"next_offset":23,"item":[{"item_id":121,"item_status":"NORMAL","update_time":1767225600},{"item_id":122,"item_status":"UNLIST","update_time":1767225600}]}}`)
		case "/api/v2/product/get_item_base_info":
			if query.Get("item_id_list") != "121,122" {
				t.Error("expected the two non-deleted products in a batch")
			}
			fmt.Fprint(w, `{"response":{"item_list":[{"item_id":121,"item_status":"NORMAL","update_time":1767225600,"has_model":true,"item_name":"Serum","item_sku":"PARENT","category_id":123,"description_type":"extended","description_info":{"extended_description":{"field_list":[{"field_type":"text","text":"First paragraph"},{"field_type":"image","image_info":{"image_url":"ignored"}},{"field_type":"text","text":"Second paragraph"}]}},"attribute_list":[{"attribute_id":1,"original_attribute_name":"Material","attribute_value_list":[{"value_id":0,"original_value_name":"Glass"}]}],"logistic_info":[{"ignored":"ignored"}]},{"item_id":122,"item_status":"UNLIST","update_time":1767225600,"item_name":"Travel size","has_model":false,"price_info":[{"currency":"IDR","current_price":9000.01}],"stock_info_v2":{"summary_info":{"total_available_stock":0}}}]}}`)
		case "/api/v2/product/get_model_list":
			if query.Get("item_id") != "121" {
				t.Error("only the item with variants needs a model request")
			}
			fmt.Fprint(w, `{"response":{"tier_variation":[{"name":"Size","option_list":[{"option":"30 ml"}]}],"model":[{"model_id":10,"model_sku":"SERUM-30","model_status":"MODEL_NORMAL","tier_index":[0],"price_info":[{"currency":"IDR","current_price":12345.67,"original_price":15000}],"stock_info_v2":{"summary_info":{"total_available_stock":0},"seller_stock":[{"stock":14,"location_id":"ignored","if_saleable":false}]}}]}}`)
		default:
			t.Errorf("unexpected request %s", r.URL.Path)
			w.WriteHeader(404)
		}
	}))
	defer server.Close()
	address, _ := url.Parse(server.URL)
	feed, err := makeFeed(profileConfig{Adapter: "shopee", Platform: "shopee", Account: "42", PartnerID: "123", SigningKeyEnv: "TEST_SHOPEE_CATALOG_KEY", Streams: []string{"catalog"}}, address, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	first, err := feed.Fetch(context.Background(), "", "")
	if err != nil || first.NextCursor == "" || first.NextCheckpoint != "" || first.Pause == 0 || len(first.Records) != 2 {
		t.Fatalf("first page = %+v, %v", first, err)
	}
	has := func(index int, fragments ...string) {
		t.Helper()
		payload := string(first.Records[index].Payload)
		if strings.Contains(payload, "ignored") {
			t.Fatalf("unexpected provider fields: %s", payload)
		}
		for _, fragment := range fragments {
			if !strings.Contains(payload, fragment) {
				t.Fatalf("missing %q in %s", fragment, payload)
			}
		}
	}
	has(0, `"item_id":121`, `"item_sku":"PARENT"`, `"model_sku":"SERUM-30"`, `"current_price":12345.67`, `"total_available_stock":0`,
		`"description":"First paragraph\nSecond paragraph"`, `"original_value_name":"Glass"`, `"option":"30 ml"`)
	has(1, `"item_id":122`, `"item_status":"UNLIST"`, `"current_price":9000.01`, `"total_available_stock":0`)
	last, err := feed.Fetch(context.Background(), "", first.NextCursor)
	if err != nil || last.NextCursor != "" || last.NextCheckpoint == "" || len(last.Records) != 1 ||
		last.Records[0].SourceID != "123" || !strings.Contains(string(last.Records[0].Payload), `"item_status":"SHOPEE_DELETE"`) {
		t.Fatalf("last page = %+v, %v", last, err)
	}
	if last.Records[0].SourceUpdatedAt.Format(time.RFC3339) != last.NextCheckpoint || !last.Records[0].SourceUpdatedAt.Equal(first.Records[0].SourceUpdatedAt) {
		t.Fatalf("unstable snapshot observation time: %v, %v", first.Records[0].SourceUpdatedAt, last.Records[0].SourceUpdatedAt)
	}
}

func TestShopeeCatalogMissingModelKeepsCheckpoint(t *testing.T) {
	t.Setenv("TEST_SHOPEE_CATALOG_KEY", "fixture")
	prior := time.Now().UTC().AddDate(0, 0, -15).Truncate(time.Second)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v2/product/get_item_list":
			query := r.URL.Query()
			start := prior.Add(-time.Minute)
			if query.Get("update_time_from") != strconv.FormatInt(start.Unix(), 10) ||
				query.Get("update_time_to") != strconv.FormatInt(start.AddDate(0, 0, 7).Unix(), 10) {
				t.Error("catch-up should keep the overlap and bound the update window")
			}
			fmt.Fprintf(w, `{"response":{"has_next_page":false,"item":[{"item_id":1,"item_status":"NORMAL","update_time":%d}]}}`, prior.Unix())
		case "/api/v2/product/get_item_base_info":
			fmt.Fprintf(w, `{"response":{"item_list":[{"item_id":1,"item_status":"NORMAL","has_model":true,"update_time":%d}]}}`, prior.Unix())
		case "/api/v2/product/get_model_list":
			fmt.Fprint(w, `{"response":{"model":[]}}`)
		default:
			t.Errorf("unexpected request %s", r.URL.Path)
			w.WriteHeader(404)
		}
	}))
	defer server.Close()
	address, _ := url.Parse(server.URL)
	feed, err := makeFeed(profileConfig{Adapter: "shopee", Platform: "shopee", Account: "42", PartnerID: "123", SigningKeyEnv: "TEST_SHOPEE_CATALOG_KEY", Streams: []string{"catalog"}}, address, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	page, err := feed.Fetch(context.Background(), prior.Format(time.RFC3339), "")
	failure, ok := err.(*feedError)
	if !ok || failure.code != "CATALOG_DETAIL_UNAVAILABLE" || page.NextCheckpoint != "" || len(page.Records) != 0 {
		t.Fatalf("incomplete model response advanced sync: %+v, %v", page, err)
	}
}
