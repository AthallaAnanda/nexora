package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/monitoring"
)

type monitorConfiguration struct {
	Name         string   `json:"name"`
	Product      string   `json:"product_id"`
	Metric       string   `json:"metric"`
	ThresholdBPS int      `json:"threshold_bps"`
	Platform     string   `json:"platform,omitempty"`
	Days         int      `json:"window_days"`
	Timezone     string   `json:"timezone"`
	LocalTime    string   `json:"local_time"`
	Weekday      *int     `json:"weekday,omitempty"`
	RecipientIDs []string `json:"recipients"`
	EmailEnabled bool     `json:"email_enabled,omitempty"`
}

const monitorPayload = `to_jsonb(s)-'workspace_id'-'threshold_active'-'sync_active'-'local_minute'-'last_checked_at'-'email_revision'-'initial_email_enabled' ||
	jsonb_build_object('local_time',lpad((s.local_minute/60)::text,2,'0')||':'||lpad((s.local_minute%60)::text,2,'0'),
	    'product_name',(SELECT p.name FROM catalog_products p WHERE p.workspace_id=s.workspace_id AND p.id=s.product_id))`

func (c *monitorConfiguration) validate(ctx context.Context, tx pgx.Tx, workspace pgtype.UUID) (pgtype.UUID, []pgtype.UUID, int, bool, error) {
	product, valid := parseCatalogID(c.Product)
	local, clockErr := time.Parse("15:04", c.LocalTime)
	_, zoneErr := time.LoadLocation(c.Timezone)
	c.Name = strings.TrimSpace(c.Name)
	if !valid || !decisionText(c.Name, 100) || clockErr != nil || len(c.LocalTime) != 5 || zoneErr != nil || c.Timezone == "" ||
		c.Timezone == "Local" || (c.Weekday != nil && (*c.Weekday < 1 || *c.Weekday > 7)) ||
		(c.Platform != "" && !slices.Contains(trendPlatforms, c.Platform)) ||
		(c.Metric != "mini_demand_share" && c.Metric != "packaging_leak_share") ||
		c.ThresholdBPS < 1 || c.ThresholdBPS > 10000 || (c.Days != 7 && c.Days != 28) ||
		len(c.RecipientIDs) < 1 || len(c.RecipientIDs) > 20 {
		return product, nil, 0, false, nil
	}
	var recipients []pgtype.UUID
	for _, raw := range c.RecipientIDs {
		id, ok := parseCatalogID(raw)
		if !ok || slices.Contains(recipients, id) {
			return product, nil, 0, false, nil
		}
		recipients = append(recipients, id)
	}
	slices.SortFunc(recipients, func(a, b pgtype.UUID) int { return strings.Compare(a.String(), b.String()) })
	var allows bool
	err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM catalog_products p
		WHERE p.workspace_id=$1 AND p.id=$2 AND p.archived_at IS NULL) AND
		cardinality($3::uuid[])=(SELECT count(*) FROM workspace_memberships m WHERE m.workspace_id=$1
			AND m.user_id=ANY($3) AND `+monitoring.EligibleMember+`)
		AND EXISTS (SELECT 1 FROM pg_timezone_names WHERE name=$4)`, workspace, product, recipients, c.Timezone).Scan(&allows)
	return product, recipients, local.Hour()*60 + local.Minute(), allows, err
}

func (h *Handler) listMonitors(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT jsonb_build_object(
			'items',coalesce((SELECT jsonb_agg(`+monitorPayload+` ORDER BY s.created_at DESC,s.id)
				FROM workspace_monitors s WHERE s.workspace_id=w.id),'[]'),
			'products',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) ORDER BY p.name,p.id)
				FROM catalog_products p WHERE p.workspace_id=w.id AND p.archived_at IS NULL),'[]'),
			'recipients',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.user_id,'name',u.display_name)
				ORDER BY u.display_name,m.user_id) FROM workspace_memberships m JOIN identity_users u ON u.id=m.user_id
				WHERE m.workspace_id=w.id AND `+monitoring.EligibleMember+`),'[]'),'timezone',w.timezone,'email_available',$2::boolean)
			FROM workspaces w WHERE w.id=$1`, workspace, h.monitorEmailEnabled).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) monitorPreview(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		var body monitorConfiguration
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		ctx := r.Context()
		_, _, minute, valid, err := body.validate(ctx, tx, workspace)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if !valid || (body.EmailEnabled && !h.monitorEmailEnabled) {
			fail(w, http.StatusBadRequest, "INVALID_MONITOR_CONFIGURATION")
			return
		}
		var next []time.Time
		err = tx.QueryRow(ctx, monitoring.SlotsSQL, time.Now(), body.Timezone, minute, body.Weekday, 3).Scan(&next)
		raw, _ := json.Marshal(map[string][]time.Time{"next": next})
		analysisReply(w, err, raw)
	})
}

func (h *Handler) createMonitor(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		var body struct {
			monitorConfiguration
			ID string `json:"id"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		ctx := r.Context()
		id, validID := parseCatalogID(body.ID)
		product, recipients, minute, valid, err := body.validate(ctx, tx, workspace)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if !validID || !valid || (body.EmailEnabled && !h.monitorEmailEnabled) {
			fail(w, http.StatusBadRequest, "INVALID_MONITOR_CONFIGURATION")
			return
		}
		var next []time.Time
		if err := tx.QueryRow(ctx, monitoring.SlotsSQL, time.Now(), body.Timezone, minute, body.Weekday, 1).Scan(&next); err != nil {
			analysisReply(w, err, nil)
			return
		}
		args := []any{workspace, id, body.Name, product, body.Metric, body.ThresholdBPS, body.Platform,
			body.Days, body.Timezone, minute, body.Weekday, recipients, body.EmailEnabled}
		tag, err := tx.Exec(ctx, `INSERT INTO workspace_monitors(workspace_id,id,creator_id,name,product_id,metric,threshold_bps,platform,
			window_days,timezone,local_minute,weekday,recipients,email_enabled,initial_email_enabled,next_at)
			VALUES ($1,$2,current_setting('nexora.user_id')::uuid,$3,$4,$5,$6,nullif($7,''),$8,$9,$10,$11,$12,$13,$13,$14)
			ON CONFLICT DO NOTHING`, append(args, next[0])...)
		if err == nil && tag.RowsAffected() == 0 {
			var same bool
			err = tx.QueryRow(ctx, `SELECT creator_id=current_setting('nexora.user_id')::uuid AND
				(name,product_id,metric,threshold_bps,coalesce(platform,''),window_days,timezone,local_minute,weekday,recipients,initial_email_enabled)
				IS NOT DISTINCT FROM ($3::text,$4::uuid,$5::text,$6::int,$7::text,$8::int,$9::text,$10::int,$11::int,$12::uuid[],$13::boolean)
				FROM workspace_monitors WHERE workspace_id=$1 AND id=$2`, args...).Scan(&same)
			if err == nil && !same {
				fail(w, http.StatusConflict, "MONITOR_REVISION_CONFLICT")
				return
			}
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		raw, _ := json.Marshal(map[string]string{"id": id.String()})
		reportReply(w, err, raw)
	})
}

func (h *Handler) changeMonitorState(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		id, valid := parseCatalogID(chi.URLParam(r, "monitorId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Revision int    `json:"revision"`
			Action   string `json:"action"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if body.Revision < 1 || (body.Action != "pause" && body.Action != "resume") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var current, timezone string
		var allowed bool
		var revision, minute int
		var weekday *int
		err := tx.QueryRow(ctx, `SELECT s.status,s.revision,s.timezone,s.local_minute,s.weekday,`+monitoring.CreatorAllowed+`
			AND EXISTS (SELECT 1 FROM catalog_products p WHERE p.workspace_id=s.workspace_id AND p.id=s.product_id AND p.archived_at IS NULL)
			FROM workspace_monitors s WHERE s.workspace_id=$1 AND s.id=$2 FOR UPDATE OF s`, workspace, id).
			Scan(&current, &revision, &timezone, &minute, &weekday, &allowed)
		if err != nil {
			reportReply(w, err, nil)
			return
		}
		target := "paused"
		if body.Action == "resume" {
			target = "active"
		}
		if (revision != body.Revision && !(revision == body.Revision+1 && current == target)) || (target == "active" && !allowed) {
			fail(w, http.StatusConflict, "MONITOR_REVISION_CONFLICT")
			return
		}
		if current != target {
			var next *time.Time
			if target == "active" {
				var slots []time.Time
				if err := tx.QueryRow(ctx, monitoring.SlotsSQL, time.Now(), timezone, minute, weekday, 1).Scan(&slots); err != nil {
					reportReply(w, err, nil)
					return
				}
				next = &slots[0]
			}
			_, err = tx.Exec(ctx, `UPDATE workspace_monitors SET status=$3,revision=revision+1,next_at=$4 WHERE workspace_id=$1 AND id=$2`,
				workspace, id, target, next)
			if err == nil && target == "paused" {
				err = monitoring.CancelGeneratedSnapshots(ctx, tx, workspace, id, pgtype.UUID{})
			}
			if err == nil && target == "paused" {
				_, err = tx.Exec(ctx, `UPDATE workspace_monitor_checks SET status='cancelled',reason='cancelled',finished_at=clock_timestamp()
					WHERE workspace_id=$1 AND monitor_id=$2 AND status='queued'`, workspace, id)
			}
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

func (h *Handler) cancelMonitorCheck(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		check, valid := parseCatalogID(chi.URLParam(r, "checkId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		ctx := r.Context()
		var status string
		err := tx.QueryRow(ctx, `SELECT status FROM workspace_monitor_checks WHERE workspace_id=$1 AND id=$2 FOR UPDATE`, workspace, check).Scan(&status)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if err == nil && status != "queued" && status != "cancelled" {
			fail(w, http.StatusConflict, "MONITOR_CHECK_PUBLISHED")
			return
		}
		if err == nil && status == "queued" {
			err = monitoring.CancelGeneratedSnapshots(ctx, tx, workspace, pgtype.UUID{}, check)
		}
		if err == nil && status == "queued" {
			_, err = tx.Exec(ctx, `UPDATE workspace_monitor_checks SET status='cancelled',reason='cancelled',finished_at=clock_timestamp()
				WHERE workspace_id=$1 AND id=$2`, workspace, check)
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
