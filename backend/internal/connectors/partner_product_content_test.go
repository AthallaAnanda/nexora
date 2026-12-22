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

func TestPartnerProductDetailsScopeOffersToTikTokShop(t *testing.T) {
	t.Setenv("TEST_PARTNER_CONTENT_KEY", "fixture")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/product/202309/products/123" || r.Method != http.MethodGet || r.URL.Query().Get("sign") == "" {
			t.Error("expected signed product detail request")
		}
		fmt.Fprint(w, `{"code":0,"data":{"id":"123","title":"Serum","product_status":"ACTIVATE","integrated_platform_statuses":[{"platform":"TOKOPEDIA","status":"PENDING"}],"description":"<p>Serum &amp; refill</p><script>ignore()</script><style>ignored CSS</style><p>30 ml</p>","product_attributes":[{"id":"a","name":"Packaging","values":[{"id":"b","name":"Glass"}]}],"skus":[{"id":"sku-1","seller_sku":"SERUM","price":{"currency":"IDR","tax_exclusive_price":"10000.99"},"inventory":[{"warehouse_id":"warehouse","quantity":0}]}]}}`)
	}))
	defer server.Close()
	address, _ := url.Parse(server.URL)
	for _, platform := range []string{"tiktok_shop", "tokopedia"} {
		t.Run(platform, func(t *testing.T) {
			feed, err := makeFeed(profileConfig{Adapter: "tiktok_shop", Platform: platform, Account: "fixture-shop", PartnerID: "partner",
				SigningKeyEnv: "TEST_PARTNER_CONTENT_KEY", Query: "123", Streams: []string{"product_content"}}, address, "fixture")
			if err != nil {
				t.Fatal(err)
			}
			page, err := feed.Fetch(context.Background(), "", "")
			if err != nil || len(page.Records) != 1 || page.NextCheckpoint == "" || page.Records[0].Stream != "product_content" {
				t.Fatalf("page=%+v, error=%v", page, err)
			}
			payload := string(page.Records[0].Payload)
			if !strings.Contains(payload, `"description_text":"Serum \u0026 refill 30 ml"`) || strings.Contains(payload, "ignore") ||
				!strings.Contains(payload, `"name":"Glass"`) || !strings.Contains(payload, `"seller_sku":"SERUM"`) {
				t.Fatalf("unexpected product payload: %s", payload)
			}
			if platform == "tiktok_shop" {
				if !strings.Contains(payload, `"status":"ACTIVATE"`) || !strings.Contains(payload, `"tax_exclusive_price":"10000.99"`) ||
					!strings.Contains(payload, `"quantity":0`) {
					t.Fatalf("missing TikTok Shop status or offer: %s", payload)
				}
			} else if !strings.Contains(payload, `"status":"PENDING"`) || strings.Contains(payload, `"price"`) || strings.Contains(payload, `"inventory"`) {
				t.Fatalf("unexpected cross-channel data: %s", payload)
			}
		})
	}
}
