package connectors

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestPurchaseIdentityNormalizesAuthorizedReferenceAndWithdrawal(t *testing.T) {
	for _, tc := range []struct {
		name, payload string
		valid, hidden bool
	}{
		{"pseudonymous", `{"platform":"shopee","hidden":false,"customer_ref":"cust_abcdefghijklmnop","email":"discard@example.test"}`, true, false},
		{"withdrawn", `{"platform":"shopee","hidden":true,"customer_ref":"cust_abcdefghijklmnop"}`, true, true},
		{"raw email", `{"platform":"shopee","hidden":false,"customer_ref":"buyer@example.test"}`, false, false},
		{"other marketplace", `{"platform":"tokopedia","hidden":false,"customer_ref":"cust_abcdefghijklmnop"}`, false, false},
		{"missing visibility", `{"platform":"shopee","customer_ref":"cust_abcdefghijklmnop"}`, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			record := Record{Stream: "purchase_identity", SourceID: "order-1", Payload: json.RawMessage(tc.payload)}
			err := normalizePurchaseIdentity(&record, "shopee")
			if (err == nil) != tc.valid {
				t.Fatalf("normalize purchase identity: %v", err)
			}
			if tc.valid && (strings.Contains(string(record.Payload), "email") ||
				strings.Contains(string(record.Payload), "customer_ref") == tc.hidden) {
				t.Fatalf("unexpected normalized record: %s", record.Payload)
			}
		})
	}
}
