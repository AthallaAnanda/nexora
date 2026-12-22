package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func (h *Handler) withSalesInbox(w http.ResponseWriter, r *http.Request, workspace pgtype.UUID, action func(pgx.Tx, pgtype.UUID)) {
	actor, ok := h.workspaceActor(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	options := pgx.TxOptions{IsoLevel: pgx.RepeatableRead}
	if r.Method == http.MethodGet {
		options.AccessMode = pgx.ReadOnly
	}
	tx, err := h.pool.BeginTx(ctx, options)
	if err != nil {
		analysisReply(w, err, nil)
		return
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "SET LOCAL ROLE nexora_sales_task_reader"); err == nil {
		err = setWorkspaceActor(ctx, tx, actor.ID)
	}
	if err == nil {
		scope := ""
		if workspace.Valid {
			scope = workspace.String()
		}
		_, err = tx.Exec(ctx, "SELECT set_config('nexora.sales_workspace_id',$1,true)", scope)
	}
	if err != nil {
		analysisReply(w, err, nil)
		return
	}
	if workspace.Valid {
		var allowed bool
		err = tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2)",
			workspace, actor.ID).Scan(&allowed)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if !allowed {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
	}
	action(tx, actor.ID)
}

func (h *Handler) listSalesInboxWorkspaces(w http.ResponseWriter, r *http.Request) {
	h.withSalesInbox(w, r, pgtype.UUID{}, func(tx pgx.Tx, _ pgtype.UUID) {
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT coalesce(jsonb_agg(to_jsonb(w) ORDER BY name,id),'[]')
			FROM (SELECT id,name,timezone,dataset_mode FROM workspaces) w`).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

const salesInboxTaskDetail = `
	SELECT ` + salesInboxSummary + `,
		e.published_at,e.body,e.source_url,
		discovery_effective_response((SELECT v FROM discovery_first_responses v
			WHERE v.workspace_id=t.workspace_id AND v.task_id=t.id),provider.reply) AS first_response,
		coalesce((
			SELECT jsonb_agg(to_jsonb(skus) ORDER BY skus.sku,skus.variant_name)
			FROM (
				SELECT DISTINCT l.sku,l.variant_name FROM analysis_opportunity_listings l
				JOIN analysis_opportunity_stores snapshot ON snapshot.workspace_id=l.workspace_id
				  AND snapshot.run_id=l.run_id AND snapshot.store_id=l.store_id
				CROSS JOIN LATERAL (SELECT analysis_opportunity_store_status(snapshot) AS status) visible
				WHERE l.workspace_id=t.workspace_id AND l.run_id=t.run_id AND l.store_id=t.store_id AND l.product_id=e.product_id
				  AND visible.status IN ('manual','ready') AND analysis_opportunity_verified(l,snapshot,visible.status)
				ORDER BY l.sku,l.variant_name LIMIT 5
			) skus
		),'[]') AS candidates` + salesInboxTaskScope

const salesInboxSummary = `t.id,t.store_id,s.name AS store_name,
	CASE WHEN provider.reply IS NOT NULL THEN 'closed' ELSE t.status END AS status,
	t.revision,t.updated_at,e.platform,e.happened_on,e.product_name`

const salesInboxTaskScope = assignedTaskJoins + " WHERE " + assignedTaskAccess

const assignedTaskJoins = `
	FROM conversation_tasks t JOIN sales_admin_store_grants g
	  ON g.workspace_id=t.workspace_id AND g.store_id=t.store_id AND g.user_id=t.assignee_id
	JOIN workspace_memberships m ON m.workspace_id=g.workspace_id AND m.user_id=g.user_id
	JOIN store_connections s ON s.workspace_id=g.workspace_id AND s.id=g.store_id
	LEFT JOIN analysis_evidence e ON e.workspace_id=t.workspace_id AND e.run_id=t.run_id AND e.id=t.evidence_id AND e.kind='mention'
	LEFT JOIN LATERAL (SELECT discovery_provider_first_response(t) AS reply) provider ON true`

const assignedTaskAccess = `t.workspace_id=$1 AND t.assignee_id=$2 AND t.status IN ('assigned','closed')
	  AND (t.run_id IS NULL OR e.id IS NOT NULL)
	  AND g.revoked_at IS NULL AND m.role='viewer' AND m.task_only AND m.revoked_at IS NULL AND s.status<>'archived'`

func (h *Handler) listAssignedSalesTasks(w http.ResponseWriter, r *http.Request) {
	workspace, valid := parseCatalogID(chi.URLParam(r, "workspaceId"))
	if !valid {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	page := 1
	if r.URL.Query().Has("page") {
		var err error
		page, err = strconv.Atoi(r.URL.Query().Get("page"))
		if err != nil || page < 1 || page > 500 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
	}
	h.withSalesInbox(w, r, workspace, func(tx pgx.Tx, actor pgtype.UUID) {
		ctx := r.Context()
		if err := analysis.SetScope(ctx, tx, workspace); err != nil {
			analysisReply(w, err, nil)
			return
		}
		var raw json.RawMessage
		err := tx.QueryRow(ctx, `WITH visible AS MATERIALIZED (SELECT `+salesInboxSummary+salesInboxTaskScope+`)
			SELECT jsonb_build_object('total',(SELECT count(*) FROM visible),'items',coalesce((
				SELECT jsonb_agg(to_jsonb(page) ORDER BY page.status,page.updated_at DESC,page.id)
				FROM (SELECT id,store_id,store_name,status,revision,updated_at,platform,happened_on,product_name
					FROM visible ORDER BY status,updated_at DESC,id LIMIT 20 OFFSET $3) page),'[]'))`,
			workspace, actor, (page-1)*20).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) readAssignedSalesTask(w http.ResponseWriter, r *http.Request) {
	workspace, workspaceValid := parseCatalogID(chi.URLParam(r, "workspaceId"))
	task, taskValid := parseCatalogID(chi.URLParam(r, "taskId"))
	if !workspaceValid || !taskValid {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	h.withSalesInbox(w, r, workspace, func(tx pgx.Tx, actor pgtype.UUID) {
		ctx := r.Context()
		var present bool
		err := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM conversation_tasks WHERE workspace_id=$1 AND id=$2)",
			workspace, task).Scan(&present)
		if err == nil && !present {
			err = pgx.ErrNoRows
		}
		if err == nil {
			err = analysis.SetScope(ctx, tx, workspace)
		}
		var raw json.RawMessage
		if err == nil {
			err = tx.QueryRow(ctx, `SELECT to_jsonb(visible) FROM (`+salesInboxTaskDetail+` AND t.id=$3) visible`,
				workspace, actor, task).Scan(&raw)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		analysisReply(w, err, raw)
	})
}
