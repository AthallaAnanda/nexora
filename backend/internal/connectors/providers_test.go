package connectors

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

const providerTestWorkspace = "a0000000-0000-0000-0000-000000000001"

func TestProviderProfileWithoutCredential(t *testing.T) {
	t.Setenv("NEXORA_TEST_PROVIDER_TOKEN", "")
	config := fmt.Sprintf(`[{"adapter":"x","workspace_id":%q,"id":"x","platform":"x","account":"search","query":"nexora","token_env":"NEXORA_TEST_PROVIDER_TOKEN","streams":["posts"]}]`, providerTestWorkspace)
	registry, err := LoadRegistry(config)
	if err != nil {
		t.Fatal(err)
	}
	for workspace := range registry.profiles {
		profile, ok := registry.Lookup(workspace, "x")
		if !ok || profile.Ready() || registry.HasSchedule() {
			t.Fatal("credentialless profile must remain visible and disabled")
		}
	}
	t.Setenv("NEXORA_TEST_PROVIDER_TOKEN", "test")
	registry, err = LoadRegistry(config)
	if err != nil {
		t.Fatal(err)
	}
	for workspace := range registry.profiles {
		profile, _ := registry.Lookup(workspace, "x")
		if !profile.Ready() || registry.HasSchedule() {
			t.Fatal("paid source must default to manual sync")
		}
	}
}

func TestProviderAdapters(t *testing.T) {
	var host string
	router := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v2/user/info/":
			fmt.Fprint(w, `{"data":{"user":{"open_id":"owner"}},"error":{"code":"ok"}}`)
		case "/v2/video/list/":
			if r.Method != "POST" {
				t.Error("TikTok video list requires POST")
			}
			fmt.Fprintf(w, `{"data":{"videos":[{"id":"tiktok-1","create_time":%d}],"has_more":false},"error":{"code":"ok"}}`, time.Now().Add(-time.Hour).Unix())
		case "/v23.0/123/media":
			fmt.Fprintf(w, `{"data":[{"id":"ig-1","timestamp":%q}]}`, time.Now().Add(-time.Hour).Format(time.RFC3339))
		case "/x":
			if r.URL.Query().Get("query") != "nexora" || r.Header.Get("Authorization") != "Bearer fixture" {
				t.Error("X request lost query or auth")
			}
			if r.URL.Query().Get("next_token") == "" {
				fmt.Fprint(w, `{"data":[{"id":"1","created_at":"2026-01-01T00:00:00Z"}],"meta":{"result_count":1,"next_token":"next"}}`)
			} else {
				fmt.Fprint(w, `{"meta":{"result_count":0}}`)
			}
		case "/projects/1/data/mentions":
			if r.URL.Query().Get("queryId") != "2" {
				t.Error("Brandwatch request lost query")
			}
			fmt.Fprint(w, `{"resultsTotal":1,"results":[{"guid":"post-3","date":"2026-01-01T00:00:00.000+0000","pageType":"tiktok"}]}`)
		case "/v3/exports/one-time":
			if r.Method != "POST" || r.Header.Get("apikey") != "fixture" {
				t.Error("invalid Meltwater create request")
			}
			fmt.Fprint(w, `{"onetime_export":{"id":"export-1","status":"PENDING"}}`)
		case "/v3/exports/one-time/export-1":
			fmt.Fprintf(w, `{"onetime_export":{"id":"export-1","status":"FINISHED","data_url":"%s/download"}}`, host)
		case "/download":
			if r.Header.Get("apikey") != "" || r.Header.Get("Authorization") != "" {
				t.Error("Meltwater credential sent to download host")
			}
			fmt.Fprint(w, `{"docs":[{"id":"post-4","published_date":"2026-01-01T00:00:00Z","source":{"id":"social:tiktok"}}]}`)
		default:
			http.NotFound(w, r)
		}
	})
	server := httptest.NewTLSServer(router)
	defer server.Close()
	previous := feedClient
	feedClient = server.Client()
	defer func() { feedClient = previous }()
	host = server.URL
	base, err := url.Parse(host)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct{ adapter, platform, account, query, first, final string }{
		{"x", "x", "search", "nexora", "1", ""},
		{"brandwatch", "tiktok", "1", "2", "post-3", "post-3"},
		{"meltwater", "tiktok", "search", "4", "", "post-4"},
		{"tiktok_display", "tiktok", "owner", "", "tiktok-1", "tiktok-1"},
		{"instagram", "instagram", "123", "", "ig-1", "ig-1"},
	} {
		t.Run(tc.adapter, func(t *testing.T) {
			address := base
			if tc.adapter == "x" {
				address = base.JoinPath("x")
			} else if tc.adapter == "instagram" {
				address = base.JoinPath("v23.0")
			}
			if tc.adapter == "instagram" {
				address = base.JoinPath("v23.0")
			}
			f, err := makeFeed(profileConfig{Adapter: tc.adapter, Platform: tc.platform, Account: tc.account, Query: tc.query,
				Streams: []string{"posts"}, DownloadHost: base.Host}, address, "fixture")
			if err != nil {
				t.Fatal(err)
			}
			p, err := f.Fetch(context.Background(), "", "")
			if err != nil {
				t.Fatal(err)
			}
			if tc.first != "" && (len(p.Records) != 1 || p.Records[0].SourceID != tc.first) {
				t.Fatalf("unexpected first page: %+v", p)
			}
			if p.NextCursor != "" {
				p, err = f.Fetch(context.Background(), "", p.NextCursor)
				if err != nil {
					t.Fatal(err)
				}
			}
			if p.NextCheckpoint == "" || (tc.final != "" && (len(p.Records) != 1 || !strings.EqualFold(p.Records[0].SourceID, tc.final))) {
				t.Fatalf("unexpected final page: %+v", p)
			}
		})
	}
}

func TestShopeeOrderProjection(t *testing.T) {
	t.Setenv("NEXORA_TEST_SHOPEE_SIGN", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		if query.Get("partner_id") != "42" || query.Get("shop_id") != "123" || query.Get("sign") == "" {
			t.Error("missing signed shop scope")
		}
		if r.URL.Path == "/api/v2/order/get_order_detail" {
			if query.Get("order_sn_list") != "ORDER-1" || query.Get("response_optional_fields") != "item_list,total_amount" {
				t.Error("Shopee detail request must name the selected order and commerce fields")
			}
			fmt.Fprint(w, `{"error":"","response":{"order_list":[{"order_sn":"ORDER-1","order_status":"COMPLETED","update_time":1767225600,"item_list":[{"item_id":10,"model_id":0,"item_sku":"SKU","model_quantity_purchased":2,"model_discounted_price":0}],"recipient_address":{"name":"private"}}]}}`)
			return
		}
		fmt.Fprint(w, `{"error":"","response":{"more":false,"order_list":[{"order_sn":"ORDER-1"}]}}`)
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL)
	f, err := makeFeed(profileConfig{Adapter: "shopee", Platform: "shopee", PartnerID: "42", Account: "123", SigningKeyEnv: "NEXORA_TEST_SHOPEE_SIGN", Streams: []string{"orders"}}, base, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	p, err := f.Fetch(context.Background(), "", "")
	if err != nil || len(p.Records) != 1 || strings.Contains(string(p.Records[0].Payload), "private") || !strings.Contains(string(p.Records[0].Payload), `"model_quantity_purchased":2`) {
		t.Fatalf("unexpected result: %+v %v", p, err)
	}
}

func TestPartnerOrderChannel(t *testing.T) {
	t.Setenv("NEXORA_TEST_PARTNER_SIGN", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/order/202309/orders/search" || r.URL.Query().Get("sign") == "" ||
			r.Header.Get("x-tts-access-token") != "fixture" || r.Method != "POST" {
			t.Error("expected a signed Partner Center request")
		}
		fmt.Fprint(w, `{"code":0,"data":{"orders":[{"id":"tt-1","commerce_platform":"TIKTOK_SHOP","status":"COMPLETED","update_time":1767225600},{"id":"tok-1","commerce_platform":"TOKOPEDIA","update_time":1767225600,"line_items":[{"id":"line-1","product_id":"p","sku_id":"sku","seller_sku":"seller-sku","sale_price":"0.00","is_gift":false,"tracking_number":"private"}],"recipient_address":{"name":"private"}}]}}`)
	}))
	defer server.Close()
	base, _ := url.Parse(server.URL)
	f, err := makeFeed(profileConfig{Adapter: "tiktok_shop", Platform: "tokopedia", Account: "shop-cipher", PartnerID: "app",
		SigningKeyEnv: "NEXORA_TEST_PARTNER_SIGN", Streams: []string{"orders"}}, base, "fixture")
	if err != nil {
		t.Fatal(err)
	}
	p, err := f.Fetch(context.Background(), "", "")
	if err != nil || len(p.Records) != 1 || p.Records[0].SourceID != "tok-1" ||
		!strings.Contains(string(p.Records[0].Payload), `"sale_price":"0.00"`) ||
		!strings.Contains(string(p.Records[0].Payload), `"is_gift":false`) ||
		strings.Contains(string(p.Records[0].Payload), "private") {
		t.Fatalf("incorrect platform attribution: %+v %v", p, err)
	}
}
