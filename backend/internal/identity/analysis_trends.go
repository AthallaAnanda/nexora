package identity

import (
	"encoding/json"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

var trendPlatforms = []string{"x", "tiktok", "instagram", "youtube"}

func parseTrendEvidenceFilter(query url.Values) (*analysis.TrendEvidenceFilter, bool) {
	filter := analysis.TrendEvidenceFilter{Rule: query.Get("rule"), Topic: strings.TrimSpace(query.Get("topic")),
		ExcludeThread: query.Get("exclude_thread"), ExcludePlatform: query.Get("exclude_thread_platform")}
	if filter == (analysis.TrendEvidenceFilter{}) {
		return nil, true
	}
	if filter.Rule != "" {
		id, ok := parseCatalogID(filter.Rule)
		if !ok {
			return nil, false
		}
		filter.Rule = id.String()
	}
	if utf8.RuneCountInString(filter.Topic) > 200 || !utf8.ValidString(filter.Topic) || strings.ContainsAny(filter.Topic, "\x00\r\n") ||
		(filter.ExcludeThread == "" && filter.ExcludePlatform != "") ||
		(filter.ExcludeThread != "" && (utf8.RuneCountInString(filter.ExcludeThread) > 300 ||
			!utf8.ValidString(filter.ExcludeThread) || strings.ContainsAny(filter.ExcludeThread, "\x00\r\n") ||
			!slices.Contains(trendPlatforms, filter.ExcludePlatform))) {
		return nil, false
	}
	return &filter, true
}

func (h *Handler) getAnalysisTrends(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		runID, ok := parseCatalogID(chi.URLParam(r, "runId"))
		if !ok {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		query := r.URL.Query()
		filter, valid := parseTrendEvidenceFilter(query)
		if !valid || (filter != nil && filter.ExcludeThread != "") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var rule, topic string
		if filter != nil {
			rule, topic = filter.Rule, filter.Topic
		}
		product, platform := query.Get("product"), query.Get("platform")
		if product != "" {
			productID, valid := parseCatalogID(product)
			if !valid {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			product = productID.String()
		}
		if platform != "" && !slices.Contains(trendPlatforms, platform) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), analysis.TrendsSQL, workspaceID, runID, product, platform, topic, rule).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
