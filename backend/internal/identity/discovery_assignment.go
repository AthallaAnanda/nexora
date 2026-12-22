package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const eligibleSalesGrant = `g.revoked_at IS NULL AND m.role='viewer' AND m.task_only AND m.revoked_at IS NULL
	AND s.status='active'`

func (h *Handler) discoveryAssignmentOptions(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.store_name,o.assignee_name,o.assignee_id),'[]')
			FROM (
				SELECT s.id AS store_id,s.name AS store_name,m.user_id AS assignee_id,u.display_name AS assignee_name
				FROM sales_admin_store_grants g JOIN workspace_memberships m ON m.workspace_id=g.workspace_id AND m.user_id=g.user_id
				JOIN store_connections s ON s.workspace_id=g.workspace_id AND s.id=g.store_id
				JOIN identity_users u ON u.id=m.user_id
				WHERE g.workspace_id=$1 AND `+eligibleSalesGrant+`
				  AND EXISTS (SELECT 1 FROM workspace_memberships actor WHERE actor.workspace_id=g.workspace_id
				    AND actor.user_id=current_setting('nexora.user_id')::uuid AND actor.revoked_at IS NULL AND actor.role IN ('owner','editor'))
			) o`, workspace).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) assignDiscoveryTask(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		evidence, parseErr := strconv.ParseInt(chi.URLParam(r, "evidenceId"), 10, 64)
		if !valid || parseErr != nil || evidence < 1 {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Revision *int64 `json:"revision"`
			Store    string `json:"store_id"`
			Assignee string `json:"assignee_id"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		store, storeValid := parseCatalogID(body.Store)
		assignee, assigneeValid := parseCatalogID(body.Assignee)
		if !storeValid || !assigneeValid || body.Revision == nil || *body.Revision < 0 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var platform, source, reference string
		var generation, revision int64
		var task, evidenceStore pgtype.UUID
		var status string
		err := tx.QueryRow(ctx, `SELECT e.platform,(CASE WHEN e.source_stream IS NULL THEN 'csv:' ELSE 'connector:' END)||e.source_key,
			  e.source_generation,e.reference,e.store_id,
			  t.id,coalesce(t.revision,0),CASE WHEN discovery_provider_first_response(t) IS NOT NULL THEN 'closed' ELSE coalesce(t.status,'') END
			FROM analysis_runs a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
			LEFT JOIN conversation_tasks t ON t.workspace_id=e.workspace_id AND t.source_platform=e.platform
			  AND t.source_key=(CASE WHEN e.source_stream IS NULL THEN 'csv:' ELSE 'connector:' END)||e.source_key
			  AND t.source_generation=e.source_generation AND t.source_reference=e.reference
			WHERE a.workspace_id=$1 AND a.id=$2 AND e.id=$3 AND a.status='completed' AND a.scope IN ('market','combined')
			  AND e.kind='mention' AND e.happened_on BETWEEN a.from_date AND a.through_date
			  AND e.body ~ '[^[:space:]]' AND `+analysisVisibility, workspace, run, evidence).
			Scan(&platform, &source, &generation, &reference, &evidenceStore, &task, &revision, &status)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if revision != *body.Revision || status == "closed" {
			fail(w, http.StatusConflict, "DISCOVERY_ASSIGNMENT_CONFLICT")
			return
		}
		if evidenceStore.Valid && evidenceStore != store {
			fail(w, http.StatusBadRequest, "INVALID_ASSIGNMENT_STORE")
			return
		}
		var recipient pgtype.UUID
		err = tx.QueryRow(ctx, `SELECT user_id FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2
			AND role='viewer' AND task_only AND revoked_at IS NULL FOR SHARE`, workspace, assignee).Scan(&recipient)
		if err == nil {
			err = tx.QueryRow(ctx, `SELECT g.user_id
				FROM sales_admin_store_grants g JOIN store_connections s ON s.workspace_id=g.workspace_id AND s.id=g.store_id
				WHERE g.workspace_id=$1 AND g.store_id=$2 AND g.user_id=$3 AND g.revoked_at IS NULL AND s.status='active' FOR SHARE OF g`,
				workspace, store, assignee).Scan(&recipient)
		}
		if err != nil {
			if !analysisWriteError(w, err) {
				analysisReply(w, err, nil)
			}
			return
		}

		if task.Valid {
			err = tx.QueryRow(ctx, `UPDATE conversation_tasks
				SET store_id=$3,assignee_id=$4,status='assigned',run_id=$5,evidence_id=$6
				WHERE workspace_id=$1 AND id=$2 AND revision=$7 AND status<>'closed'
				RETURNING revision`, workspace, task, store, assignee, run, evidence, revision).Scan(&revision)
		} else {
			err = tx.QueryRow(ctx, `INSERT INTO conversation_tasks
				(workspace_id,store_id,assignee_id,status,run_id,evidence_id,source_platform,source_key,source_generation,source_reference)
				VALUES ($1,$2,$3,'assigned',$4,$5,$6,$7,$8,$9)
				ON CONFLICT ON CONSTRAINT conversation_task_unique_source DO NOTHING RETURNING id,revision`,
				workspace, store, assignee, run, evidence, platform, source, generation, reference).Scan(&task, &revision)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusConflict, "DISCOVERY_ASSIGNMENT_CONFLICT")
			return
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			if !analysisWriteError(w, err) {
				analysisReply(w, err, nil)
			}
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, map[string]any{"id": task, "revision": revision})
	})
}
