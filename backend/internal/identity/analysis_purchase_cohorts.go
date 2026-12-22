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

func (h *Handler) getPurchaseCohorts(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		query := r.URL.Query()
		var store pgtype.UUID
		profile, segment, cursor := query.Get("source"), query.Get("segment"), query.Get("after")
		var after int64
		if profile != "" || segment != "" || query.Get("store") != "" || cursor != "" {
			var err error
			store, valid = parseCatalogID(query.Get("store"))
			if cursor != "" {
				after, err = strconv.ParseInt(cursor, 10, 64)
			}
			if !valid || !analysisSourceProfile.MatchString(profile) || (segment != "single" && segment != "repeat") || err != nil || after < 0 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), analysis.PurchaseCohortsSQL, workspace, run, store, profile, segment, after).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
