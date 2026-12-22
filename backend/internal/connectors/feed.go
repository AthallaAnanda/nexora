package connectors

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
)

const maxResponseBytes = 4 * 1024 * 1024
const maxPageRecords = 500

type Feed interface {
	Fetch(context.Context, string, string) (Page, error)
}

type HTTPFeed struct {
	endpoint                 *url.URL
	account                  string
	token                    string
	streams                  []string
	reviewMarketplace        string
	socialPlatform           string
	reconciliationPlatform   string
	purchaseIdentityPlatform string
}

type Page struct {
	Pause          time.Duration `json:"-"`
	Account        string        `json:"account"`
	Records        []Record      `json:"records"`
	NextCursor     string        `json:"next_cursor"`
	NextCheckpoint string        `json:"next_checkpoint"`
}

type Record struct {
	Stream          string          `json:"stream"`
	SourceID        string          `json:"source_id"`
	SourceUpdatedAt time.Time       `json:"source_updated_at"`
	Payload         json.RawMessage `json:"payload"`
	existingOnly    bool
}

type feedError struct {
	code       string
	retryable  bool
	retryAfter time.Duration
}

func (e *feedError) Error() string { return e.code }

var feedClient = &http.Client{
	Timeout: 15 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

func (f *HTTPFeed) Fetch(ctx context.Context, checkpoint, cursor string) (Page, error) {
	address := *f.endpoint
	query := address.Query()
	query.Set("account", f.account)
	query.Set("streams", strings.Join(f.streams, ","))
	if checkpoint != "" {
		query.Set("checkpoint", checkpoint)
	}
	if cursor != "" {
		query.Set("cursor", cursor)
	}
	address.RawQuery = query.Encode()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address.String(), nil)
	if err != nil {
		return Page{}, &feedError{code: "INVALID_CONFIGURATION"}
	}
	request.Header.Set("Authorization", "Bearer "+f.token)
	request.Header.Set("Accept", "application/json")
	response, err := feedClient.Do(request)
	if err != nil {
		return Page{}, &feedError{code: "PROVIDER_UNAVAILABLE", retryable: true}
	}
	defer response.Body.Close()
	switch {
	case response.StatusCode == http.StatusUnauthorized || response.StatusCode == http.StatusForbidden:
		return Page{}, &feedError{code: "AUTHORIZATION_REQUIRED"}
	case response.StatusCode == http.StatusTooManyRequests:
		return Page{}, &feedError{code: "RATE_LIMITED", retryable: true, retryAfter: parseRetryAfter(response.Header.Get("Retry-After"))}
	case response.StatusCode >= 500 || response.StatusCode == http.StatusRequestTimeout:
		return Page{}, &feedError{code: "PROVIDER_UNAVAILABLE", retryable: true}
	case response.StatusCode != http.StatusOK:
		return Page{}, &feedError{code: "PROVIDER_REJECTED"}
	}

	var page Page
	data, err := io.ReadAll(io.LimitReader(response.Body, maxResponseBytes+1))
	if err != nil {
		return Page{}, &feedError{code: "PROVIDER_UNAVAILABLE", retryable: true}
	}
	if len(data) > maxResponseBytes || json.Unmarshal(data, &page) != nil || page.Account != f.account {
		return invalidPage()
	}
	if f.reviewMarketplace != "" {
		for i := range page.Records {
			if err := normalizeMarketplaceReview(&page.Records[i], f.reviewMarketplace); err != nil {
				return invalidPage()
			}
		}
	}
	if f.socialPlatform != "" {
		for i := range page.Records {
			if err := normalizeLicensedMention(&page.Records[i], f.socialPlatform); err != nil {
				return invalidPage()
			}
		}
	}
	if f.reconciliationPlatform != "" {
		for i := range page.Records {
			if err := normalizeOrderReconciliation(&page.Records[i], f.reconciliationPlatform); err != nil {
				return invalidPage()
			}
		}
	}
	if f.purchaseIdentityPlatform != "" {
		for i := range page.Records {
			if err := normalizePurchaseIdentity(&page.Records[i], f.purchaseIdentityPlatform); err != nil {
				return invalidPage()
			}
		}
	}
	return validatePage(page, cursor, f.streams)
}

func validatePage(page Page, cursor string, streams []string) (Page, error) {
	if page.Records == nil || len(page.Records) > maxPageRecords || len(page.NextCursor) > 2048 ||
		len(page.NextCheckpoint) > 2048 || strings.ContainsRune(page.NextCursor, 0) || strings.ContainsRune(page.NextCheckpoint, 0) ||
		(page.NextCursor != "" && (page.NextCursor == cursor || page.NextCheckpoint != "")) ||
		(page.NextCursor == "" && page.NextCheckpoint == "") {
		return invalidPage()
	}
	type recordKey struct{ stream, id string }
	index := make(map[recordKey]int, len(page.Records))
	records := make([]Record, 0, len(page.Records))
	for _, record := range page.Records {
		if !slices.Contains(streams, record.Stream) || strings.TrimSpace(record.SourceID) == "" ||
			len(record.SourceID) > 300 || strings.ContainsRune(record.SourceID, 0) || record.SourceUpdatedAt.IsZero() || record.SourceUpdatedAt.Year() < 1 ||
			len(record.Payload) == 0 || record.Payload[0] != '{' {
			return Page{}, &feedError{code: "INVALID_PROVIDER_RESPONSE"}
		}
		key := recordKey{record.Stream, record.SourceID}
		if previous, ok := index[key]; ok {
			if record.SourceUpdatedAt.After(records[previous].SourceUpdatedAt) {
				records[previous] = record
			}
			continue
		}
		index[key] = len(records)
		records = append(records, record)
	}
	page.Records = records
	return page, nil
}

func validSourceIdentifier(id string) bool {
	return id != "" && len(id) <= 300 && strings.TrimSpace(id) == id && !strings.ContainsAny(id, "\x00\r\n\t")
}

func parseRetryAfter(value string) time.Duration {
	if seconds, err := strconv.Atoi(value); err == nil && seconds > 0 {
		return time.Duration(min(seconds, 86400)) * time.Second
	}
	if at, err := http.ParseTime(value); err == nil {
		return min(max(time.Until(at), 0), 24*time.Hour)
	}
	return 0
}

func providerFailure(err error) *feedError {
	var failure *feedError
	if errors.As(err, &failure) {
		return failure
	}
	return &feedError{code: "PROVIDER_UNAVAILABLE", retryable: true}
}
