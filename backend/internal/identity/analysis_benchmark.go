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

func (h *Handler) getAnalysisBenchmark(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		runID, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		query := r.URL.Query()
		product, valid := parseCatalogID(query.Get("product"))
		if !valid {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var competitor pgtype.UUID
		if value := query.Get("competitor_product"); value != "" {
			competitor, valid = parseCatalogID(value)
			if !valid {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		platform := query.Get("platform")
		if platform != "" && !slices.Contains(trendPlatforms, platform) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), analysis.BenchmarkSQL, workspaceID, runID, product, competitor, platform).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
