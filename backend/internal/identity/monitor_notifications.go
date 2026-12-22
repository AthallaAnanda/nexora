package identity

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/monitoring"
)

const monitorEvidenceVisible = `(c.run_id IS NULL OR coalesce(a.status='completed' AND ` + analysisVisibility + `,false))`

func (h *Handler) monitorCheckHistory(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "monitorId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var before *time.Time
		if input := r.URL.Query().Get("before"); input != "" {
			date, err := time.Parse(time.RFC3339Nano, input)
			if err != nil {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			before = &date
		}
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `WITH items AS (
			SELECT c.id,c.scheduled_at,c.finished_at,c.delivered_count,
				(c.status='queued' AND c.generated_run_id IS NOT NULL) AS snapshot_pending,
				CASE WHEN `+monitorEvidenceVisible+` THEN c.status ELSE 'unavailable' END AS status,
				CASE WHEN `+monitorEvidenceVisible+` THEN c.reason END AS reason,
				(SELECT jsonb_object_agg(counts.status,counts.amount) FROM (
					SELECT e.status,count(*) AS amount FROM workspace_monitor_emails e
					WHERE e.workspace_id=c.workspace_id AND e.check_id=c.id GROUP BY e.status
				) counts) AS email_delivery
			FROM workspace_monitor_checks c LEFT JOIN analysis_runs a ON a.workspace_id=c.workspace_id AND a.id=c.run_id
			WHERE c.workspace_id=$1 AND c.monitor_id=$2 AND ($3::timestamptz IS NULL OR c.scheduled_at<$3)
			ORDER BY c.scheduled_at DESC LIMIT 31
		)
		SELECT jsonb_build_object(
			'items',coalesce((SELECT jsonb_agg(to_jsonb(entries) ORDER BY scheduled_at DESC)
				FROM (SELECT * FROM items ORDER BY scheduled_at DESC LIMIT 30) entries),'[]'),
			'next',CASE WHEN (SELECT count(*) FROM items)>30 THEN (SELECT scheduled_at FROM items ORDER BY scheduled_at DESC OFFSET 29 LIMIT 1) END
		) FROM workspace_monitors s WHERE s.workspace_id=$1 AND s.id=$2`, workspace, id, before).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) listMonitorNotifications(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		var before int64
		if raw := r.URL.Query().Get("before"); raw != "" {
			var err error
			before, err = strconv.ParseInt(raw, 10, 64)
			if err != nil || before < 1 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		var raw json.RawMessage
		var notification pgtype.UUID
		if value := r.URL.Query().Get("notification_id"); value != "" {
			var valid bool
			notification, valid = parseCatalogID(value)
			if !valid {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		err := tx.QueryRow(r.Context(), `WITH entries AS MATERIALIZED (
			SELECT n.check_id AS id,n.position,n.read_at,n.created_at,c.status,c.reason,c.numerator,c.denominator,
				s.name,s.metric,s.product_id,s.platform,s.threshold_bps,a.id AS run_id,a.timezone,
				(`+monitoring.CreatorAllowed+` AND `+monitorEvidenceVisible+`) AS accessible
			FROM workspace_monitor_notifications n
			JOIN workspace_monitor_checks c ON c.workspace_id=n.workspace_id AND c.id=n.check_id
			JOIN workspace_monitors s ON s.workspace_id=c.workspace_id AND s.id=c.monitor_id
			LEFT JOIN analysis_runs a ON a.workspace_id=c.workspace_id AND a.id=c.run_id
			WHERE n.workspace_id=$1 AND ($2::bigint=0 OR n.position<$2) AND ($3::uuid IS NULL OR n.check_id=$3)
			ORDER BY n.position DESC LIMIT 31
		), page AS (
			SELECT * FROM entries ORDER BY position DESC LIMIT 30
		)
		SELECT jsonb_build_object(
			'items',coalesce((SELECT jsonb_agg(CASE WHEN accessible THEN to_jsonb(p)-'position'-'accessible'
			    ELSE jsonb_build_object('id',id,'created_at',created_at,'read_at',read_at,'status','unavailable') END ORDER BY position DESC) FROM page p),'[]'),
			'next',CASE WHEN (SELECT count(*) FROM entries)>30 THEN (SELECT min(position)::text FROM page) END
		)`, workspace, before, notification).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) readMonitorNotification(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisInbox, func(tx pgx.Tx, workspace pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "notificationId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		tag, err := tx.Exec(ctx, `UPDATE workspace_monitor_notifications SET read_at=coalesce(read_at,clock_timestamp())
			WHERE workspace_id=$1 AND check_id=$2`, workspace, id)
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
