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

func TestOrderReconciliationFeed(t *testing.T) {
	const item = `{"line_id":"line-1","sku":"SERUM","ordered_quantity":2,"fulfilled_quantity":2,"physical_returned_quantity":0,"evidence_reference":"receipt-1"}`
	const visible = `{"platform":"shopee","hidden":false,"as_of":"2026-01-07T07:00:00+07:00","items":[` + item + `],"buyer_address":"discard"}`
	tests := []struct{ name, payload, want string }{
		{"reconciled zero", visible, `{"platform":"shopee","hidden":false,"as_of":"2026-01-07T00:00:00Z","items":[` + item + `]}`},
		{"withdrawal", strings.Replace(visible, `"hidden":false`, `"hidden":true`, 1), `{"platform":"shopee","hidden":true}`},
		{"wrong marketplace", strings.Replace(visible, "shopee", "tokopedia", 1), ""},
		{"missing count", strings.Replace(visible, `"physical_returned_quantity":0,`, "", 1), ""},
		{"too many returned", strings.Replace(visible, `"physical_returned_quantity":0`, `"physical_returned_quantity":3`, 1), ""},
		{"too many fulfilled", strings.Replace(visible, `"fulfilled_quantity":2`, `"fulfilled_quantity":3`, 1), ""},
		{"duplicate line", strings.Replace(visible, item, item+","+item, 1), ""},
		{"cutoff after source update", strings.Replace(visible, "2026-01-07", "2026-01-09", 1), ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Query().Get("account") != "seller-ledger" || r.URL.Query().Get("streams") != "reconciliation" ||
					r.Header.Get("Authorization") != "Bearer fixture" {
					t.Error("unexpected reconciliation feed request")
				}
				fmt.Fprintf(w, `{"account":"seller-ledger","records":[{"stream":"reconciliation","source_id":"order-1","source_updated_at":"2026-01-08T00:00:00Z","payload":%s}],"next_checkpoint":"next"}`, tc.payload)
			}))
			defer server.Close()
			base, _ := url.Parse(server.URL)
			feed, err := makeFeed(profileConfig{Adapter: "order_reconciliation", Platform: "shopee", Account: "seller-ledger",
				OrderProfile: "orders", Streams: []string{"reconciliation"}}, base, "fixture")
			if err != nil {
				t.Fatal(err)
			}
			page, err := feed.Fetch(context.Background(), "", "")
			if tc.want == "" {
				failure, ok := err.(*feedError)
				if !ok || failure.code != "INVALID_PROVIDER_RESPONSE" || page.NextCheckpoint != "" || len(page.Records) != 0 {
					t.Fatalf("invalid ledger report advanced: %+v (%v)", page, err)
				}
			} else if err != nil || page.NextCheckpoint != "next" || len(page.Records) != 1 || string(page.Records[0].Payload) != tc.want {
				t.Fatalf("unexpected normalized report: %+v (%v)", page, err)
			}
		})
	}
}

func TestReconciliationRegistryBindsToOneNativeOrderProfile(t *testing.T) {
	const workspace = "00000000-0000-4000-8000-000000000001"
	order := fmt.Sprintf(`{"workspace_id":%q,"id":"orders","adapter":"shopee","platform":"shopee","account":"42","partner_id":"1","signing_key_env":"SIGNING_KEY","token_env":"TOKEN","streams":["orders"]}`, workspace)
	ledger := fmt.Sprintf(`{"workspace_id":%q,"id":"ledger","adapter":"order_reconciliation","platform":"shopee","account":"seller-ledger","endpoint":"https://ledger.example.test","order_profile":"orders","token_env":"TOKEN","streams":["reconciliation"]}`, workspace)
	load := func(orderConfig string) (Profile, Profile) {
		t.Helper()
		registry, err := LoadRegistry("[" + ledger + "," + orderConfig + "]")
		if err != nil {
			t.Fatal(err)
		}
		for id := range registry.profiles {
			first, _ := registry.Lookup(id, "orders")
			second, _ := registry.Lookup(id, "ledger")
			return first, second
		}
		t.Fatal("no registered workspace")
		return Profile{}, Profile{}
	}
	first, linked := load(order)
	_, moved := load(strings.Replace(order, `"account":"42"`, `"account":"43"`, 1))
	if first.CommerceAccount == "" || linked.CommerceAccount != first.CommerceAccount || linked.Binding == moved.Binding {
		t.Fatalf("ledger binding did not follow native order source: %+v", linked)
	}
	for _, raw := range []string{
		"[" + ledger + "]",
		"[" + ledger + "," + strings.Replace(order, workspace, "00000000-0000-4000-8000-000000000002", 1) + "]",
		"[" + ledger + "," + strings.Replace(ledger, `"id":"ledger"`, `"id":"duplicate"`, 1) + "," + order + "]",
	} {
		if _, err := LoadRegistry(raw); err == nil {
			t.Fatalf("accepted an invalid ledger binding: %s", raw)
		}
	}
}
