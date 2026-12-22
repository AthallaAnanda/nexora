package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/rivertype"

	"nexora/internal/analysis"
	"nexora/internal/reporting"
)

func reportExportAllowed(ctx context.Context, tx pgx.Tx, workspace pgtype.UUID) (bool, error) {
	var allowed bool
	err := tx.QueryRow(ctx, "SELECT "+reporting.ExportPermission("NULL::timestamptz"), workspace).Scan(&allowed)
	return allowed, err
}

func (h *Handler) reportExportPermissions(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT jsonb_build_object('allowed',`+reporting.ExportPermission("NULL::timestamptz")+`,
		'editors',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.user_id,'name',u.display_name,'allowed',g.user_id IS NOT NULL)
			ORDER BY u.display_name,m.user_id)
			FROM workspace_memberships m JOIN identity_users u ON u.id=m.user_id
			LEFT JOIN workspace_report_export_grants g ON g.workspace_id=m.workspace_id AND g.user_id=m.user_id
			WHERE m.workspace_id=$1 AND m.role='editor' AND m.revoked_at IS NULL AND EXISTS (
				SELECT 1 FROM workspace_memberships o WHERE o.workspace_id=m.workspace_id AND o.role='owner'
				AND o.revoked_at IS NULL AND o.user_id=current_setting('nexora.user_id')::uuid)),'[]'))`, workspace).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) updateReportGrant(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		editor, valid := parseCatalogID(chi.URLParam(r, "userId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Allowed *bool `json:"allowed"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if body.Allowed == nil {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var activeEditor bool
		err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2
			AND role='editor' AND revoked_at IS NULL)`, workspace, editor).Scan(&activeEditor)
		if err != nil {
			reportReply(w, err, nil)
			return
		}
		if *body.Allowed && !activeEditor {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if *body.Allowed {
			_, err = tx.Exec(ctx, `INSERT INTO workspace_report_export_grants(workspace_id,user_id,granted_by)
				VALUES ($1,$2,current_setting('nexora.user_id')::uuid) ON CONFLICT DO NOTHING`, workspace, editor)
		} else {
			_, err = tx.Exec(ctx, `DELETE FROM workspace_report_export_grants WHERE workspace_id=$1 AND user_id=$2`, workspace, editor)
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

func (h *Handler) createReportExport(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		ctx := r.Context()
		allowed, err := reportExportAllowed(ctx, tx, workspace)
		if err != nil {
			reportReply(w, err, nil)
			return
		}
		if !allowed {
			fail(w, http.StatusForbidden, "ACCESS_DENIED")
			return
		}
		var body struct {
			reportFilterInput
			ID string `json:"id"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		id, validID := parseCatalogID(body.ID)
		filter, valid := body.parse()
		if !validID || !valid {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		if h.jobs == nil {
			fail(w, http.StatusServiceUnavailable, "REPORT_EXPORT_UNAVAILABLE")
			return
		}
		if _, err := reporting.Comparison(ctx, tx, workspace, filter); err != nil {
			reportReply(w, err, nil)
			return
		}

		var actor pgtype.UUID
		var jobID int64
		err = tx.QueryRow(ctx, `INSERT INTO workspace_report_exports(workspace_id,id,actor_id,run_id,product_id,store_id)
			VALUES ($1,$2,current_setting('nexora.user_id')::uuid,$3,$4,$5)
			ON CONFLICT DO NOTHING RETURNING actor_id`, workspace, id, filter.Run, filter.Product, filter.Store).Scan(&actor)
		if errors.Is(err, pgx.ErrNoRows) {
			var same bool
			err = tx.QueryRow(ctx, `SELECT job_id,(run_id,product_id,store_id) IS NOT DISTINCT FROM ($3::uuid,$4::uuid,$5::uuid)
				FROM workspace_report_exports WHERE workspace_id=$1 AND id=$2`, workspace, id, filter.Run, filter.Product, filter.Store).Scan(&jobID, &same)
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && !same) {
				fail(w, http.StatusConflict, "REPORT_ID_CONFLICT")
				return
			}
		} else if err == nil {
			_, err = tx.Exec(ctx, "SET LOCAL ROLE NONE")
			if err == nil {
				var job *rivertype.JobInsertResult
				job, err = h.jobs.InsertTx(ctx, tx, reporting.ExportArgs{WorkspaceID: workspace, ActorID: actor, ExportID: id}, nil)
				if err == nil {
					jobID = job.Job.ID
					err = analysis.SetScope(ctx, tx, workspace)
				}
			}
			if err == nil {
				_, err = tx.Exec(ctx, `UPDATE workspace_report_exports SET job_id=$3 WHERE workspace_id=$1 AND id=$2`, workspace, id, jobID)
			}
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			reportReply(w, err, nil)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusAccepted, map[string]any{"id": id.String(), "job_id": jobID})
	})
}

func (h *Handler) reportExport(w http.ResponseWriter, r *http.Request, download bool) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "exportId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		var allowed, accessible bool
		var status string
		var jobID int64
		var content []byte
		var filter reporting.Filter
		err := tx.QueryRow(ctx, `SELECT e.job_id,e.status,permission.allowed,visibility.accessible,
			CASE WHEN $2 AND permission.allowed AND visibility.accessible THEN e.content END,e.run_id,e.product_id,e.store_id
			FROM workspace_report_exports e JOIN analysis_runs a ON a.workspace_id=e.workspace_id AND a.id=e.run_id
			CROSS JOIN LATERAL (SELECT `+reporting.ExportPermission("e.created_at")+` AS allowed) permission
			CROSS JOIN LATERAL (SELECT a.status='completed' AND `+analysisVisibility+` AS accessible) visibility
			WHERE e.workspace_id=$1 AND e.id=$3`, workspace, download, id).
			Scan(&jobID, &status, &allowed, &accessible, &content, &filter.Run, &filter.Product, &filter.Store)
		if err != nil {
			reportReply(w, err, nil)
			return
		}
		if !allowed {
			fail(w, http.StatusForbidden, "ACCESS_DENIED")
			return
		}
		if download {
			if !accessible || status != "completed" {
				fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Type", "text/csv; charset=utf-8")
			w.Header().Set("Content-Disposition", `attachment; filename="nexora-store-comparison.csv"`)
			_, _ = w.Write(content)
			return
		}
		if !accessible {
			status = "unavailable"
		} else if status == "queued" && h.jobs != nil {
			if _, err := tx.Exec(ctx, "SET LOCAL ROLE NONE"); err != nil {
				reportReply(w, err, nil)
				return
			}
			job, err := h.jobs.JobGetTx(ctx, tx, jobID)
			switch {
			case errors.Is(err, river.ErrNotFound):
				status = "failed"
			case err != nil:
				reportReply(w, err, nil)
				return
			case job.State == rivertype.JobStateCancelled || job.State == rivertype.JobStateDiscarded:
				status = "failed"
			}
		}
		result := map[string]any{"id": id.String(), "status": status}
		if accessible {
			result["run_id"], result["product_id"], result["store_id"] = filter.Run, filter.Product, filter.Store
		}
		raw, _ := json.Marshal(result)
		reportReply(w, nil, raw)
	})
}
