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

func (h *Handler) withReminderScope(w http.ResponseWriter, r *http.Request, sales bool, action func(pgx.Tx, pgtype.UUID)) {
	if !sales {
		h.withWorkspaceScope(w, r, analysisInbox, action)
		return
	}
	workspace, valid := parseCatalogID(chi.URLParam(r, "workspaceId"))
	if !valid {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	h.withSalesInbox(w, r, workspace, func(tx pgx.Tx, _ pgtype.UUID) {
		if err := analysis.SetScope(r.Context(), tx, workspace); err != nil {
			analysisReply(w, err, nil)
			return
		}
		action(tx, workspace)
	})
}

func (h *Handler) listReminders(sales bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		h.withReminderScope(w, r, sales, func(tx pgx.Tx, workspace pgtype.UUID) {
			var before int64
			if value := r.URL.Query().Get("before"); value != "" {
				parsed, err := strconv.ParseInt(value, 10, 64)
				if err != nil || parsed < 1 {
					fail(w, http.StatusBadRequest, "INVALID_INPUT")
					return
				}
				before = parsed
			}
			var raw json.RawMessage
			err := tx.QueryRow(r.Context(), `WITH eligible AS MATERIALIZED (
				SELECT * FROM eligible_workspace_reminders($1,current_setting('nexora.user_id')::uuid,$2)
			), entries AS MATERIALIZED (
				SELECT n.id,n.kind,n.subject_id,n.position,n.created_at,n.read_at,d.due_at,d.details
				FROM workspace_reminders n JOIN eligible d ON d.recipient_id=n.recipient_id AND d.kind=n.kind
					AND d.subject_id=n.subject_id AND d.occurrence=n.occurrence
				WHERE n.workspace_id=$1 AND ($3::bigint=0 OR n.position<$3)
				ORDER BY n.position DESC LIMIT 31
			), page AS (
				SELECT * FROM entries ORDER BY position DESC LIMIT 30
			)
			SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(p)-'position' ORDER BY position DESC) FROM page p),'[]'),
				'next',CASE WHEN (SELECT count(*) FROM entries)>30 THEN (SELECT min(position)::text FROM page) END)`,
				workspace, sales, before).Scan(&raw)
			analysisReply(w, err, raw)
		})
	}
}

func (h *Handler) markReminderRead(sales bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		h.withReminderScope(w, r, sales, func(tx pgx.Tx, workspace pgtype.UUID) {
			id, valid := parseCatalogID(chi.URLParam(r, "reminderId"))
			if !valid {
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
				return
			}
			ctx := r.Context()
			tag, err := tx.Exec(ctx, `UPDATE workspace_reminders n SET read_at=coalesce(n.read_at,clock_timestamp())
				WHERE n.workspace_id=$1 AND n.id=$2 AND EXISTS (
					SELECT 1 FROM eligible_workspace_reminders($1,current_setting('nexora.user_id')::uuid,$3) d
					WHERE d.recipient_id=n.recipient_id AND d.kind=n.kind AND d.subject_id=n.subject_id AND d.occurrence=n.occurrence
				)`, workspace, id, sales)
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
}
