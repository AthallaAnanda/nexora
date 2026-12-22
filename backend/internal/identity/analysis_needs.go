package identity

import (
	"encoding/json"
	"net/http"
	"slices"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func (h *Handler) getAnalysisNeeds(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		query := r.URL.Query()
		filter, valid := parseTrendEvidenceFilter(query)
		if !valid || (filter != nil && filter.Topic != "") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		product, platform, reviewPlatform := query.Get("product"), query.Get("platform"), query.Get("review_platform")
		if product != "" {
			id, ok := parseCatalogID(product)
			if !ok {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			product = id.String()
		}
		if (platform != "" && !slices.Contains(trendPlatforms, platform)) ||
			(reviewPlatform != "" && !slices.Contains([]string{"shopee", "tiktok_shop", "tokopedia"}, reviewPlatform)) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var rule, excludeThread, excludePlatform string
		if filter != nil {
			rule, excludeThread, excludePlatform = filter.Rule, filter.ExcludeThread, filter.ExcludePlatform
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), analysis.NeedsSQL, workspaceID, run, product, platform, rule, excludeThread, excludePlatform, reviewPlatform).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
