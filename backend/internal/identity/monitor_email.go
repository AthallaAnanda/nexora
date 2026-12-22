package identity

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (h *Handler) changeMonitorEmail(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "monitorId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Enabled *bool `json:"enabled"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if body.Enabled == nil || (*body.Enabled && !h.monitorEmailEnabled) {
			fail(w, http.StatusBadRequest, "INVALID_MONITOR_CONFIGURATION")
			return
		}
		ctx := r.Context()
		tag, err := tx.Exec(ctx, `UPDATE workspace_monitors SET email_enabled=$3,
			email_revision=email_revision+CASE WHEN email_enabled IS DISTINCT FROM $3 THEN 1 ELSE 0 END
			WHERE workspace_id=$1 AND id=$2`, workspace, id, *body.Enabled)
		if err == nil && tag.RowsAffected() == 0 {
			err = pgx.ErrNoRows
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			reportReply(w, err, nil)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
