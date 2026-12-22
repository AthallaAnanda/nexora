package identity

import (
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func (h *Handler) listAnalysisListingChecks(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		runID, ok := parseCatalogID(chi.URLParam(r, "runId"))
		if !ok {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		query := r.URL.Query()
		var product pgtype.UUID
		if value := query.Get("product"); value != "" {
			product, ok = parseCatalogID(value)
			if !ok {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		var after int64
		if value := query.Get("after"); value != "" {
			cursor, err := strconv.ParseInt(value, 10, 64)
			if err != nil || cursor < 1 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			after = cursor
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), analysis.ListingChecksSQL, workspaceID, runID, product, after).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
