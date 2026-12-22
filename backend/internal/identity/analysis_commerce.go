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

func (h *Handler) getAnalysisCommerce(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspaceID pgtype.UUID) {
		runID, ok := parseCatalogID(chi.URLParam(r, "runId"))
		if !ok {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		query := r.URL.Query()
		view := query.Get("view")
		if view == "" {
			view = "orders"
		}
		var after int64
		var err error
		if raw := query.Get("after"); raw != "" {
			after, err = strconv.ParseInt(raw, 10, 64)
		}
		if err != nil || after < 0 || (view != "orders" && view != "cancelled" && view != "cases" && view != "delivered") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var product, store pgtype.UUID
		for _, filter := range []struct {
			name string
			dest *pgtype.UUID
		}{{"product", &product}, {"store", &store}} {
			if raw := query.Get(filter.name); raw != "" {
				id, ok := parseCatalogID(raw)
				if !ok {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				*filter.dest = id
			}
		}
		var payload json.RawMessage
		err = tx.QueryRow(r.Context(), analysis.CommerceSQL, workspaceID, runID, view, after, product, store).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
