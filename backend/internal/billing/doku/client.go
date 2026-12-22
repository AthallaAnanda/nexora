package doku

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	NotificationPath = "/api/webhooks/doku"
	checkoutPath     = "/checkout/v1/payment"
	maxResponseBytes = 1 << 20
)

var (
	ErrUnavailable   = errors.New("DOKU response unavailable or unverified")
	requestIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)
	referencePattern = regexp.MustCompile(`^[A-Z0-9]{1,30}$`)
)

type Client struct {
	clientID string
	secret   []byte
	baseURL  string
	origin   string
	http     *http.Client
}

func NewSandbox(clientID, secret, origin string) (*Client, error) {
	if clientID == "" && secret == "" {
		return nil, nil
	}
	u, err := url.Parse(origin)
	if !requestIDPattern.MatchString(clientID) || secret == "" || strings.ContainsAny(secret, "\r\n") ||
		err != nil || u.Hostname() == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" ||
		(u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1"))) {
		return nil, errors.New("DOKU sandbox client ID, secret, and public origin are required")
	}
	return &Client{clientID: clientID, secret: []byte(secret), origin: origin, baseURL: "https://api-sandbox.doku.com",
		http: &http.Client{Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}, nil
}

// Sign the documented Non-SNAP request or response components using Go's HMAC implementation.
func (c *Client) signature(requestID, timestampHeader, timestamp, target string, raw []byte) string {
	components := []string{"Client-Id:" + c.clientID, "Request-Id:" + requestID, timestampHeader + ":" + timestamp, "Request-Target:" + target}
	if raw != nil {
		digest := sha256.Sum256(raw)
		components = append(components, "Digest:"+base64.StdEncoding.EncodeToString(digest[:]))
	}
	mac := hmac.New(sha256.New, c.secret)
	_, _ = mac.Write([]byte(strings.Join(components, "\n")))
	return "HMACSHA256=" + base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

func header(h http.Header, name string) string {
	values := h.Values(name)
	if len(values) != 1 {
		return ""
	}
	return values[0]
}

func (c *Client) verify(h http.Header, timestampHeader, target, expectedRequest string, raw []byte) (string, bool) {
	requestID := header(h, "Request-Id")
	timestamp := header(h, timestampHeader)
	sig := header(h, "Signature")
	if header(h, "Client-Id") != c.clientID || !requestIDPattern.MatchString(requestID) ||
		(expectedRequest != "" && requestID != expectedRequest) {
		return "", false
	}
	if _, err := time.Parse(time.RFC3339, timestamp); err != nil {
		return "", false
	}
	return requestID, hmac.Equal([]byte(sig), []byte(c.signature(requestID, timestampHeader, timestamp, target, raw)))
}

type Payment struct {
	Reference  string
	RequestID  string
	Status     string
	Type       string
	Amount     int64
	Currency   string
	OccurredAt time.Time
}

func parsePayment(raw []byte) (Payment, error) {
	var data struct {
		Order struct {
			Reference string          `json:"invoice_number"`
			Amount    json.RawMessage `json:"amount"`
			Currency  string          `json:"currency"`
		}
		Transaction struct {
			Status    string
			Type      string
			Date      string
			RequestID string `json:"original_request_id"`
		}
	}
	if err := json.Unmarshal(raw, &data); err != nil {
		return Payment{}, err
	}
	amount := rupiah(data.Order.Amount)
	when, _ := time.Parse(time.RFC3339, data.Transaction.Date)
	if !referencePattern.MatchString(data.Order.Reference) || !requestIDPattern.MatchString(data.Transaction.RequestID) ||
		!requestIDPattern.MatchString(data.Transaction.Status) || len(data.Transaction.Status) > 40 {
		return Payment{}, ErrUnavailable
	}
	return Payment{Reference: data.Order.Reference, RequestID: data.Transaction.RequestID,
		Status: data.Transaction.Status, Type: data.Transaction.Type, Amount: amount,
		Currency: data.Order.Currency, OccurredAt: when}, nil
}

func rupiah(raw json.RawMessage) int64 {
	amountText := string(raw)
	if len(amountText) > 1 && amountText[0] == '"' {
		if err := json.Unmarshal(raw, &amountText); err != nil {
			return 0
		}
	}
	amount, err := strconv.ParseInt(amountText, 10, 64)
	if err != nil {
		return 0
	}
	return amount
}

func (c *Client) Notification(headers http.Header, raw []byte) (string, Payment, error) {
	id, valid := c.verify(headers, "Request-Timestamp", NotificationPath, "", raw)
	if !valid {
		return "", Payment{}, ErrUnavailable
	}
	result, err := parsePayment(raw)
	return id, result, err
}

type Checkout struct {
	URL       string
	ExpiresAt time.Time
}

func trustedCheckoutURL(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && u.Host == "sandbox.doku.com" && u.User == nil &&
		strings.HasPrefix(u.Path, "/checkout-link") && u.Fragment == ""
}

func (c *Client) Checkout(ctx context.Context, workspace, invoiceRef, providerRef, requestID string, amount int64) (Checkout, error) {
	if !referencePattern.MatchString(providerRef) || !requestIDPattern.MatchString(requestID) || amount < 1 || amount > 999999999999 {
		return Checkout{}, ErrUnavailable
	}
	callback := c.origin + "/settings?" + url.Values{"workspace": {workspace}, "tab": {"billing"}, "invoice": {invoiceRef}}.Encode()
	raw, err := json.Marshal(map[string]any{
		"order": map[string]any{"invoice_number": providerRef, "amount": amount, "currency": "IDR",
			"callback_url": callback, "auto_redirect": true},
		"payment": map[string]any{"payment_due_date": 60},
	})
	if err != nil {
		return Checkout{}, err
	}
	result, err := c.request(ctx, http.MethodPost, checkoutPath, requestID, raw)
	if err != nil {
		return Checkout{}, err
	}
	var reply struct {
		Response struct {
			Payment struct {
				URL       string
				ExpiresAt string `json:"expired_date"`
			}
			Order struct {
				Reference string `json:"invoice_number"`
				Amount    json.RawMessage
				Currency  string
			}
		}
	}
	if err := json.Unmarshal(result, &reply); err != nil || reply.Response.Order.Reference != providerRef ||
		rupiah(reply.Response.Order.Amount) != amount || reply.Response.Order.Currency != "IDR" || !trustedCheckoutURL(reply.Response.Payment.URL) {
		return Checkout{}, ErrUnavailable
	}
	expiry, err := time.ParseInLocation("20060102150405", reply.Response.Payment.ExpiresAt, time.FixedZone("WIB", 7*3600))
	if err != nil || !expiry.After(time.Now()) {
		return Checkout{}, ErrUnavailable
	}
	return Checkout{URL: reply.Response.Payment.URL, ExpiresAt: expiry.UTC()}, nil
}

func (c *Client) Check(ctx context.Context, ref, requestID string) (Payment, error) {
	if !referencePattern.MatchString(ref) || !requestIDPattern.MatchString(requestID) {
		return Payment{}, ErrUnavailable
	}
	raw, err := c.request(ctx, http.MethodGet, "/orders/v1/status/"+ref, requestID, nil)
	if err != nil {
		return Payment{}, err
	}
	return parsePayment(raw)
}

func (c *Client) request(ctx context.Context, method, target, requestID string, body []byte) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+target, bytes.NewReader(body))
	if err != nil {
		return nil, ErrUnavailable
	}
	now := time.Now().UTC().Format(time.RFC3339)
	req.Header.Set("Client-Id", c.clientID)
	req.Header.Set("Request-Id", requestID)
	req.Header.Set("Request-Timestamp", now)
	req.Header.Set("Signature", c.signature(requestID, "Request-Timestamp", now, target, body))
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	response, err := c.http.Do(req)
	if err != nil {
		return nil, ErrUnavailable
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return nil, ErrUnavailable
	}
	raw, err := io.ReadAll(io.LimitReader(response.Body, maxResponseBytes+1))
	if err != nil || len(raw) > maxResponseBytes {
		return nil, ErrUnavailable
	}
	var digest []byte
	if method == http.MethodPost {
		digest = raw
	}
	// Checkout also documents responses with metadata in the JSON body. The link
	// is authenticated by TLS and bound to the submitted order in that response.
	if method == http.MethodGet || len(response.Header.Values("Signature")) != 0 {
		if _, valid := c.verify(response.Header, "Response-Timestamp", target, requestID, digest); !valid {
			return nil, ErrUnavailable
		}
	}
	return raw, nil
}
