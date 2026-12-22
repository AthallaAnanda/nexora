package doku

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestSandboxCheckoutAndSignedStatus(t *testing.T) {
	const clientID = "fixture-client"
	const secret = "fixture-secret"
	const checkoutID = "checkout-request"
	const checkID = "check-request"
	const providerRef = "NXPROVIDER"
	const checkoutURL = "https://sandbox.doku.com/checkout-link-v2/fixture"
	const providerTime = "2027-01-01T01:23:45Z"
	const checkPath = "/orders/v1/status/" + providerRef
	expiry := time.Now().UTC().Truncate(time.Second).Add(time.Hour)
	expiryWIB := expiry.Add(7 * time.Hour).Format("20060102150405")
	sign := func(id, timestampHeader, timestamp, path string, body []byte) string {
		message := fmt.Sprintf("Client-Id:%s\nRequest-Id:%s\n%s:%s\nRequest-Target:%s", clientID, id, timestampHeader, timestamp, path)
		if body != nil {
			digest := sha256.Sum256(body)
			message += "\nDigest:" + base64.StdEncoding.EncodeToString(digest[:])
		}
		mac := hmac.New(sha256.New, []byte(secret))
		_, _ = io.WriteString(mac, message)
		return "HMACSHA256=" + base64.StdEncoding.EncodeToString(mac.Sum(nil))
	}

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body []byte
		if r.Method == http.MethodPost {
			var err error
			body, err = io.ReadAll(r.Body)
			if err != nil {
				t.Error(err)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
		}
		id := r.Header.Get("Request-Id")
		if r.Header.Get("Client-Id") != clientID || r.Header.Get("Signature") != sign(id, "Request-Timestamp", r.Header.Get("Request-Timestamp"), r.URL.Path, body) {
			t.Error("request headers do not match the DOKU signing contract")
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/checkout/v1/payment" && id == checkoutID:
			var payload struct {
				Order struct {
					Reference string `json:"invoice_number"`
					Amount    int64  `json:"amount"`
					Currency  string `json:"currency"`
					Callback  string `json:"callback_url"`
					Redirect  bool   `json:"auto_redirect"`
				}
				Payment struct {
					Minutes int `json:"payment_due_date"`
				}
			}
			if err := json.Unmarshal(body, &payload); err != nil || payload.Order.Reference != providerRef ||
				payload.Order.Amount != 720000 || payload.Order.Currency != "IDR" || !payload.Order.Redirect ||
				payload.Order.Callback != "https://billing.example/settings?invoice=NXINVOICE&tab=billing&workspace=workspace" ||
				payload.Payment.Minutes != 60 {
				t.Errorf("unexpected checkout request %s", body)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			_, _ = fmt.Fprintf(w, `{"response":{"order":{"invoice_number":%q,"amount":"720000","currency":"IDR"},"payment":{"url":%q,"expired_date":%q}}}`,
				providerRef, checkoutURL, expiryWIB)
		case r.Method == http.MethodGet && r.URL.Path == checkPath:
			w.Header().Set("Client-Id", clientID)
			w.Header().Set("Request-Id", id)
			w.Header().Set("Response-Timestamp", providerTime)
			signature := sign(id, "Response-Timestamp", providerTime, r.URL.Path, nil)
			switch id {
			case checkID:
				w.Header().Set("Signature", signature)
			case "bad-signature":
				w.Header().Set("Signature", strings.Replace(signature, "HMACSHA256", "invalid", 1))
			}
			_, _ = fmt.Fprintf(w, `{"order":{"invoice_number":%q,"amount":720000},"transaction":{"status":"SUCCESS","type":"PAYMENT","date":%q,"original_request_id":%q}}`,
				providerRef, providerTime, checkoutID)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()

	client, err := NewSandbox(clientID, secret, "https://billing.example")
	if err != nil {
		t.Fatal(err)
	}
	client.baseURL = server.URL
	ctx := context.Background()
	checkout, err := client.Checkout(ctx, "workspace", "NXINVOICE", providerRef, checkoutID, 720000)
	if err != nil || checkout.URL != checkoutURL || !checkout.ExpiresAt.Equal(expiry) {
		t.Fatalf("checkout = %+v, %v", checkout, err)
	}
	result, err := client.Check(ctx, providerRef, checkID)
	if err != nil || result.Reference != providerRef || result.RequestID != checkoutID || result.Status != "SUCCESS" ||
		result.Type != "PAYMENT" || result.Amount != 720000 || result.OccurredAt.Format(time.RFC3339) != providerTime {
		t.Fatalf("check = %+v, %v", result, err)
	}
	for _, id := range []string{"bad-signature", "unsigned"} {
		if _, err := client.Check(ctx, providerRef, id); err != ErrUnavailable {
			t.Errorf("%s check error = %v, want %v", id, err, ErrUnavailable)
		}
	}
}
