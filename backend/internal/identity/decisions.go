package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

type decisionBaseline struct {
	Run         analysis.InsightRun     `json:"run"`
	Product     analysis.InsightProduct `json:"product"`
	Version     string                  `json:"version"`
	Observation string                  `json:"observation"`
	Suggestion  string                  `json:"suggestion"`
	StoreID     string                  `json:"store_id,omitempty"`
	Metric      decisionMetric          `json:"metric"`
}

type decisionListing struct {
	ID       string `json:"id"`
	SKU      string `json:"sku"`
	Store    string `json:"store"`
	Revision int64  `json:"revision"`
}

type decisionExecution struct {
	Listing       decisionListing `json:"listing"`
	EffectiveAt   time.Time       `json:"effective_at"`
	FirstFullDate string          `json:"first_full_date"`
	Reference     string          `json:"reference"`
}

const decisionVisible = `FROM workspace_decisions d JOIN analysis_runs a ON a.workspace_id=d.workspace_id AND a.id=d.run_id
	WHERE d.workspace_id=$1 AND d.id=$2 AND a.status='completed' AND ` + analysisVisibility

const decisionListings = `SELECT l.id,l.sku,s.name AS store,l.revision
	FROM catalog_listings l JOIN store_connections s ON s.workspace_id=l.workspace_id AND s.id=l.store_id
	WHERE l.workspace_id=d.workspace_id AND l.product_id=d.product_id AND l.archived_at IS NULL
	  AND s.status='active' AND (NOT d.baseline ? 'store_id' OR l.store_id::text=d.baseline->>'store_id')`

func readDecision(ctx context.Context, tx pgx.Tx, workspace, decision pgtype.UUID) (json.RawMessage, error) {
	var result json.RawMessage
	err := tx.QueryRow(ctx, `SELECT to_jsonb(d)-'workspace_id'-'sequence' || jsonb_build_object(
		'assignee_name',(SELECT display_name FROM identity_users u WHERE u.id=d.assignee_id),
		'assignee_active',EXISTS (SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=d.workspace_id AND m.user_id=d.assignee_id
		   AND m.revoked_at IS NULL AND m.role IN ('owner','editor')),
		'listings',coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.store,l.sku,l.id)
			FROM(`+decisionListings+`) l),'[]'),
		'history',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.revision DESC) FROM (
			SELECT v.revision,v.action,v.details,v.created_at,u.display_name AS actor
			FROM workspace_decision_events v JOIN identity_users u ON u.id=v.actor_id
			WHERE v.workspace_id=d.workspace_id AND v.decision_id=d.id
		) h),'[]')) `+decisionVisible, workspace, decision).Scan(&result)
	return result, err
}

func (h *Handler) getDecision(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		decision, valid := parseCatalogID(chi.URLParam(r, "decisionId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		raw, err := readDecision(r.Context(), tx, workspace, decision)
		analysisReply(w, err, raw)
	})
}

type decisionProposal struct {
	ID       string `json:"id"`
	Kind     string `json:"source_kind"`
	Source   string `json:"source_id"`
	Run      string `json:"run_id,omitempty"`
	Metric   *int   `json:"metric_index"`
	Title    string `json:"title"`
	Assignee string `json:"assignee_id"`
	ReviewOn string `json:"review_on"`
}

func (h *Handler) createDecision(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		var body decisionProposal
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		decision, valid := parseCatalogID(body.ID)
		source, _ := parseCatalogID(body.Source)
		run, _ := parseCatalogID(body.Run)
		assignee, validAssignee := parseCatalogID(body.Assignee)
		date, validDate := discoveryDate(body.ReviewOn)
		body.Title = strings.TrimSpace(body.Title)
		if !valid || !validAssignee || !validDate || !date.Valid || !validDecisionSource(body.Kind, source, run) ||
			(body.Kind == "insight" && body.Run != "") || body.Metric == nil || *body.Metric < 0 || !decisionText(body.Title, 150) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		payload, _ := json.Marshal(body)
		if match, found, err := decisionEventMatches(ctx, tx, workspace, decision, 1, payload); err != nil {
			analysisReply(w, err, nil)
			return
		} else if found {
			if !match {
				fail(w, http.StatusConflict, "DECISION_REVISION_CONFLICT")
				return
			}
			raw, err := readDecision(ctx, tx, workspace, decision)
			analysisReply(w, err, raw)
			return
		}
		src, err := loadDecisionSource(ctx, tx, workspace, body.Kind, source, run)
		if err != nil {
			decisionSourceError(w, err)
			return
		}
		if *body.Metric >= len(src.Metrics) || body.ReviewOn <= src.Run.Through {
			fail(w, http.StatusBadRequest, "INVALID_DECISION_BASELINE")
			return
		}
		allowed, err := decisionMember(ctx, tx, workspace, assignee)
		if err != nil || !allowed {
			decisionAssigneeError(w, err)
			return
		}
		run, _ = parseCatalogID(src.Run.ID)
		product, _ := parseCatalogID(src.Product.ID)
		base := decisionBaseline{src.Run, src.Product, src.Version, src.Observation, src.Suggestion, src.StoreID, src.Metrics[*body.Metric]}
		tag, err := tx.Exec(ctx, `INSERT INTO workspace_decisions
			(workspace_id,id,run_id,creator_id,assignee_id,source_kind,source_id,product_id,title,review_on,baseline)
			VALUES ($1,$2,$3,current_setting('nexora.user_id')::uuid,$4,$5,$6,$7,$8,$9,$10)
			ON CONFLICT DO NOTHING`, workspace, decision, run, assignee, body.Kind, source, product, body.Title, date, base)
		if err == nil && tag.RowsAffected() == 0 {
			fail(w, http.StatusConflict, "DECISION_REVISION_CONFLICT")
			return
		}
		if err == nil {
			err = insertDecisionEvent(ctx, tx, workspace, decision, 1, "propose", payload,
				map[string]string{"assignee_id": assignee.String(), "review_on": body.ReviewOn})
		}
		finishDecisionWrite(w, r, tx, workspace, decision, err)
	})
}

func decisionMember(ctx context.Context, tx pgx.Tx, workspace, member pgtype.UUID) (bool, error) {
	var exists bool
	err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2
		AND revoked_at IS NULL AND role IN ('owner','editor'))`, workspace, member).Scan(&exists)
	return exists, err
}

func decisionAssigneeError(w http.ResponseWriter, err error) {
	if err == nil {
		fail(w, http.StatusBadRequest, "INVALID_DECISION_ASSIGNEE")
		return
	}
	analysisReply(w, err, nil)
}

func decisionText(s string, limit int) bool {
	return s != "" && utf8.RuneCountInString(s) <= limit && !strings.ContainsFunc(s, unicode.IsControl)
}

func decisionEventMatches(ctx context.Context, tx pgx.Tx, workspace, id pgtype.UUID, revision int, request json.RawMessage) (bool, bool, error) {
	var match bool
	err := tx.QueryRow(ctx, `SELECT actor_id=current_setting('nexora.user_id')::uuid AND request=$4::jsonb
		FROM workspace_decision_events WHERE workspace_id=$1 AND decision_id=$2 AND revision=$3`,
		workspace, id, revision, request).Scan(&match)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, false, nil
	}
	return match, err == nil, err
}

func insertDecisionEvent(ctx context.Context, tx pgx.Tx, workspace, id pgtype.UUID, revision int, action string, request json.RawMessage, details any) error {
	_, err := tx.Exec(ctx, `INSERT INTO workspace_decision_events(workspace_id,decision_id,revision,actor_id,action,request,details)
		VALUES ($1,$2,$3,current_setting('nexora.user_id')::uuid,$4,$5,$6)`, workspace, id, revision, action, request, details)
	return err
}

func finishDecisionWrite(w http.ResponseWriter, r *http.Request, tx pgx.Tx, workspace, decision pgtype.UUID, err error) {
	ctx := r.Context()
	var raw json.RawMessage
	if err == nil {
		raw, err = readDecision(ctx, tx, workspace, decision)
	}
	if err == nil {
		err = tx.Commit(ctx)
	}
	if !analysisWriteError(w, err) {
		analysisReply(w, err, raw)
	}
}
