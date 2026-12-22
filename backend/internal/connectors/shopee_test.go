package connectors

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestShopeeReviews(t *testing.T) {
	t.Setenv("TEST_SHOPEE_REVIEW_KEY", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v2/product/get_comment" || r.URL.Query().Get("item_id") != "10" {
			t.Error("expected a listing-scoped reviews request")
		}
		if r.URL.Query().Get("cursor") == "review-page-2" {
			fmt.Fprint(w, `{"response":{"more":false,"item_comment_list":[{"comment_id":101,"item_id":10,"create_time":1767225600,"hidden":true,"rating_star":4,"comment":"hidden text","buyer_username":"private"}]}}`)
			return
		}
		fmt.Fprint(w, `{"response":{"more":true,"next_cursor":"review-page-2","item_comment_list":[{"comment_id":"100","item_id":10,"model_id_list":[1,2],"create_time":1767225600,"rating_star":0,"comment":"public text","buyer_username":"private"}]}}`)
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL)
	f, err := makeFeed(profileConfig{Adapter: "shopee", Platform: "shopee", PartnerID: "1", Account: "42", Query: "10", SigningKeyEnv: "TEST_SHOPEE_REVIEW_KEY", Streams: []string{"reviews"}}, base, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	first, err := f.Fetch(context.Background(), "", "")
	if err != nil || first.NextCursor == "" || first.NextCheckpoint != "" || len(first.Records) != 1 {
		t.Fatalf("unexpected first page: %+v %v", first, err)
	}
	payload := string(first.Records[0].Payload)
	if first.Records[0].SourceID != "100" || strings.Contains(payload, "private") || strings.Contains(payload, `"rating"`) || !strings.Contains(payload, `"model_ids":[1,2]`) {
		t.Fatalf("unexpected review projection: %s", payload)
	}
	last, err := f.Fetch(context.Background(), "", first.NextCursor)
	if err != nil || last.NextCheckpoint == "" || len(last.Records) != 1 || last.Records[0].SourceID != "101" {
		t.Fatalf("unexpected final page: %+v %v", last, err)
	}
	payload = string(last.Records[0].Payload)
	if strings.Contains(payload, "hidden text") || strings.Contains(payload, `"rating"`) || !strings.Contains(payload, `"hidden":true`) {
		t.Fatalf("unexpected hidden review: %s", payload)
	}
}

func TestMissingShopeeOrderDetailsKeepCheckpoint(t *testing.T) {
	t.Setenv("TEST_SHOPEE_DETAIL_KEY", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v2/order/get_order_list" {
			fmt.Fprint(w, `{"response":{"order_list":[{"order_sn":"one"},{"order_sn":"two"}]}}`)
			return
		}
		fmt.Fprint(w, `{"response":{"order_list":[{"order_sn":"one","update_time":1767225600,"item_list":[]}]}}`)
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL)
	f, err := makeFeed(profileConfig{Adapter: "shopee", Platform: "shopee", PartnerID: "1", Account: "42",
		SigningKeyEnv: "TEST_SHOPEE_DETAIL_KEY", Streams: []string{"orders"}}, base, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	page, err := f.Fetch(context.Background(), "", "")
	if err == nil || err.Error() != "ORDER_DETAIL_UNAVAILABLE" || page.NextCheckpoint != "" || len(page.Records) != 0 {
		t.Fatalf("incomplete orders must not advance the checkpoint: %+v %v", page, err)
	}
}
