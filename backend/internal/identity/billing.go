package identity

import (
	"encoding/json"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

type billingUsage struct {
	Unit     string      `json:"unit"`
	Used     int64       `json:"used"`
	Reserved int64       `json:"reserved"`
	Capacity pgtype.Int8 `json:"capacity"`
}

func (h *Handler) getWorkspaceBilling(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		ctx := r.Context()
		if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_store_catalog"); err != nil {
			analysisReply(w, err, nil)
			return
		}
		if _, err := tx.Exec(ctx, "SELECT set_config('nexora.catalog_workspace_id',$1,true)", workspace.String()); err != nil {
			analysisReply(w, err, nil)
			return
		}
		catalog, err := h.queries.WithTx(tx).ListCatalogUsage(ctx, workspace)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		usage := make([]billingUsage, 0, len(catalog)+2)
		for _, row := range catalog {
			usage = append(usage, billingUsage{Unit: row.UsageUnit, Used: row.UsageUsed, Capacity: row.Capacity})
		}
		if err := analysis.SetScope(ctx, tx, workspace); err != nil {
			analysisReply(w, err, nil)
			return
		}

		members := billingUsage{Unit: "members"}
		runs := billingUsage{Unit: "analysis_runs"}
		var month string
		err = tx.QueryRow(ctx, `SELECT q.month::text,workspace_analysis_capacity(w.id),coalesce(u.used,0),coalesce(u.reserved,0),
			workspace_plan_capacity(w.id,'members'),
			(SELECT count(*) FROM workspace_memberships m WHERE m.workspace_id=w.id AND m.revoked_at IS NULL)
			FROM workspaces w CROSS JOIN LATERAL (SELECT date_trunc('month',now() AT TIME ZONE w.timezone)::date AS month) q
			LEFT JOIN workspace_analysis_usage u ON u.workspace_id=w.id AND u.month=q.month WHERE w.id=$1`, workspace).
			Scan(&month, &runs.Capacity, &runs.Used, &runs.Reserved, &members.Capacity, &members.Used)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		var catalogState struct {
			Current           json.RawMessage `json:"current"`
			Offers            json.RawMessage `json:"offers"`
			Periods           json.RawMessage `json:"periods"`
			Invoices          json.RawMessage `json:"invoices"`
			CheckoutAvailable bool            `json:"checkout_available"`
		}
		var raw json.RawMessage
		err = tx.QueryRow(ctx, `WITH offers AS MATERIALIZED (
			SELECT o.id,o.reference,o.plan_id,p.name AS plan_name,o.kind,o.starts_at,o.ends_at,o.approved_price_idr,o.limits
			FROM workspace_billing_offers o JOIN billing_plan_catalog p ON p.id=o.plan_id WHERE o.workspace_id=$1
		), periods AS MATERIALIZED (
			SELECT o.id AS offer_id,o.reference,o.plan_name,g.kind,g.starts_at,g.ends_at,g.granted_at,
			    CASE WHEN g.starts_at>now() THEN 'scheduled' WHEN g.ends_at<=now() THEN 'expired' ELSE 'active' END AS status
			FROM workspace_billing_periods g JOIN offers o ON o.id=g.offer_id WHERE g.workspace_id=$1
		), invoices AS (
			SELECT i.id,i.offer_id,i.code,i.amount_idr,i.status,i.starts_at,i.ends_at,i.verified_at,i.review_reason,
			       a.status AS checkout_status,a.expires_at,a.checked_at,i.created_at,
			       CASE WHEN $2 AND w.dataset_mode='simulated' AND i.status='open' AND a.status='ready' AND a.expires_at>now()
			            THEN a.checkout_url END AS checkout_url
			FROM workspace_billing_invoices i JOIN workspaces w ON w.id=i.workspace_id
			LEFT JOIN LATERAL (SELECT status,expires_at,checked_at,checkout_url FROM workspace_doku_attempts a
			    WHERE a.workspace_id=i.workspace_id AND a.invoice_id=i.id ORDER BY a.created_at DESC,a.id DESC LIMIT 1) a ON true
			WHERE i.workspace_id=$1 ORDER BY i.created_at DESC,i.id DESC LIMIT 30
		)
		SELECT jsonb_build_object(
			'current',(SELECT to_jsonb(p) FROM periods p WHERE p.status='active'),
			'offers',coalesce((SELECT jsonb_agg(to_jsonb(o) ORDER BY starts_at DESC,id) FROM offers o),'[]'),
			'periods',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY starts_at DESC,offer_id) FROM periods p),'[]'),
			'invoices',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY created_at DESC,id) FROM invoices i),'[]'),
			'checkout_available',$2::boolean AND EXISTS (SELECT 1 FROM workspaces w WHERE w.id=$1 AND w.dataset_mode='simulated')
		)`, workspace, h.dokuEnabled).Scan(&raw)
		if err == nil {
			err = json.Unmarshal(raw, &catalogState)
		}
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		payload, _ := json.Marshal(struct {
			Current           json.RawMessage `json:"current"`
			Offers            json.RawMessage `json:"offers"`
			Periods           json.RawMessage `json:"periods"`
			Month             string          `json:"month"`
			Usage             []billingUsage  `json:"usage"`
			Invoices          json.RawMessage `json:"invoices"`
			CheckoutAvailable bool            `json:"checkout_available"`
		}{catalogState.Current, catalogState.Offers, catalogState.Periods, month, append(usage, members, runs), catalogState.Invoices, catalogState.CheckoutAvailable})
		analysisReply(w, nil, payload)
	})
}
