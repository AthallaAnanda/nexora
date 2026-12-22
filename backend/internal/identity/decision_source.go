package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

type decisionProof struct {
	analysis.InsightEvidence
	analysis.TrendEvidenceFilter
}

type decisionMetric struct {
	Label          string         `json:"label"`
	Numerator      int            `json:"numerator"`
	Denominator    *int           `json:"denominator"`
	Evidence       *decisionProof `json:"evidence"`
	SampleEvidence *decisionProof `json:"sample_evidence"`
}

type decisionSource struct {
	Kind        string                  `json:"kind"`
	ID          string                  `json:"id"`
	Run         analysis.InsightRun     `json:"run"`
	Product     analysis.InsightProduct `json:"product"`
	Version     string                  `json:"version"`
	Observation string                  `json:"observation"`
	Suggestion  string                  `json:"suggestion"`
	StoreID     string                  `json:"store_id,omitempty"`
	Metrics     []decisionMetric        `json:"metrics"`
}

var errDecisionSourceInsufficient = errors.New("decision source needs a measurable baseline")

func loadDecisionSource(ctx context.Context, tx pgx.Tx, workspace pgtype.UUID, kind string, sourceID, runID pgtype.UUID) (decisionSource, error) {
	src := decisionSource{Kind: kind, ID: sourceID.String(), Metrics: []decisionMetric{}}
	switch kind {
	case "insight":
		var raw []byte
		if err := tx.QueryRow(ctx, analysis.SavedInsightSQL, workspace, sourceID).Scan(&raw); err != nil {
			return src, err
		}
		var stored struct{ Report analysis.InsightReport }
		if err := json.Unmarshal(raw, &stored); err != nil {
			return src, err
		}
		report := stored.Report
		if report.Status != "ready" {
			return src, errDecisionSourceInsufficient
		}
		src.Run, src.Product, src.Version, src.StoreID = report.Run, report.Product, report.Version, report.Configuration.Store
		src.Observation, src.Suggestion = report.Observation, report.SuggestedTest
		for _, m := range report.Metrics {
			if m.SampleEvidence == nil && m.Evidence == nil {
				continue
			}
			metric := decisionMetric{Label: m.Label, Numerator: m.Numerator, Denominator: m.Denominator}
			if m.Evidence != nil {
				metric.Evidence = &decisionProof{InsightEvidence: *m.Evidence}
			}
			if m.SampleEvidence != nil {
				metric.SampleEvidence = &decisionProof{InsightEvidence: *m.SampleEvidence}
			}
			src.Metrics = append(src.Metrics, metric)
		}
	case "opportunity":
		var raw []byte
		if err := tx.QueryRow(ctx, analysis.OpportunityPrioritiesSQL, workspace, runID).Scan(&raw); err != nil {
			return src, err
		}
		var list struct {
			Items []struct {
				ID      string
				Product string `json:"product_id"`
				Name    string `json:"product_name"`
				Amount  string `json:"amount_ml"`
				Demand  int    `json:"demand_count"`
				Total   int    `json:"sample_count"`
				Filters struct {
					Platform              string
					Rule                  string
					ExcludeThread         string `json:"exclude_thread"`
					ExcludeThreadPlatform string `json:"exclude_thread_platform"`
				}
			}
		}
		if err := json.Unmarshal(raw, &list); err != nil {
			return src, err
		}
		for _, item := range list.Items {
			if item.ID != src.ID {
				continue
			}
			if item.Demand == 0 || item.Total == 0 {
				return src, errDecisionSourceInsufficient
			}
			src.Product = analysis.InsightProduct{ID: item.Product, Name: item.Name}
			src.Version = "sql-opportunity-priority-v1"
			src.Observation = "Permintaan ukuran mini dari percakapan yang cocok dengan cakupan peluang tersimpan."
			src.Suggestion = "Uji kebutuhan varian " + item.Amount + " ml untuk " + item.Name + "."
			err := tx.QueryRow(ctx, `SELECT to_jsonb(a) FROM (
				SELECT id,from_date,through_date,scope,timezone,dataset_mode,model_version,
					inputs->>'voice_version' AS voice_version,inputs->>'intelligence_version' AS intelligence_version
				FROM analysis_runs WHERE workspace_id=$1 AND id=$2
			) a`, workspace, runID).Scan(&raw)
			if err != nil {
				return src, err
			}
			if err := json.Unmarshal(raw, &src.Run); err != nil {
				return src, err
			}
			explore := analysis.TrendEvidenceFilter{Rule: item.Filters.Rule, ExcludeThread: item.Filters.ExcludeThread,
				ExcludePlatform: item.Filters.ExcludeThreadPlatform}
			sample := decisionProof{InsightEvidence: analysis.InsightEvidence{Kind: "mention", Product: item.Product, Platform: item.Filters.Platform},
				TrendEvidenceFilter: explore}
			proof := sample
			proof.Aspect = "demand-mini"
			src.Metrics = append(src.Metrics, decisionMetric{Label: "Permintaan eksplisit ukuran mini", Numerator: item.Demand, Denominator: &item.Total,
				Evidence: &proof, SampleEvidence: &sample})
			return src, nil
		}
		return src, pgx.ErrNoRows
	default:
		return src, pgx.ErrNoRows
	}
	if len(src.Metrics) == 0 {
		return src, errDecisionSourceInsufficient
	}
	return src, nil
}

func (h *Handler) decisionSource(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		query := r.URL.Query()
		source, _ := parseCatalogID(query.Get("source_id"))
		run, _ := parseCatalogID(query.Get("run_id"))
		kind := query.Get("source_kind")
		if !validDecisionSource(kind, source, run) || (kind == "insight" && query.Get("run_id") != "") {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		src, err := loadDecisionSource(r.Context(), tx, workspace, kind, source, run)
		if err != nil {
			decisionSourceError(w, err)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, src)
	})
}

func validDecisionSource(kind string, source, run pgtype.UUID) bool {
	return source.Valid && (kind == "insight" && !run.Valid || kind == "opportunity" && run.Valid)
}

func decisionSourceError(w http.ResponseWriter, err error) {
	if errors.Is(err, errDecisionSourceInsufficient) {
		fail(w, http.StatusConflict, "DECISION_BASELINE_UNAVAILABLE")
		return
	}
	analysisReply(w, err, nil)
}

func (h *Handler) listDecisions(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		var before int64
		if value := r.URL.Query().Get("before"); value != "" {
			var err error
			before, err = strconv.ParseInt(value, 10, 64)
			if err != nil || before < 1 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
		}
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `WITH entries AS MATERIALIZED (
			SELECT d.*,u.display_name AS assignee_name FROM workspace_decisions d
			JOIN identity_users u ON u.id=d.assignee_id WHERE d.workspace_id=$1 AND ($2::bigint=0 OR d.sequence<$2)
			ORDER BY d.sequence DESC LIMIT 21
		), allowed AS MATERIALIZED (
			SELECT a.id,a.status='completed' AND `+analysisVisibility+` AS accessible
			FROM analysis_runs a WHERE a.workspace_id=$1 AND a.id IN (SELECT run_id FROM entries)
		)
		SELECT jsonb_build_object(
		  'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',page.id,'status',page.status,
		    'review_on',page.review_on,'accessible',a.accessible,
		    'title',CASE WHEN a.accessible THEN page.title END,
		    'assignee_name',CASE WHEN a.accessible THEN page.assignee_name END) ORDER BY page.sequence DESC)
		    FROM (SELECT * FROM entries ORDER BY sequence DESC LIMIT 20) page JOIN allowed a ON a.id=page.run_id),'[]'),
		  'next',CASE WHEN (SELECT count(*) FROM entries)>20 THEN
		   (SELECT sequence::text FROM entries ORDER BY sequence DESC OFFSET 19 LIMIT 1) END)`, workspace, before).Scan(&raw)
		analysisReply(w, err, raw)
	})
}

func (h *Handler) listDecisionAssignees(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		var raw json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',u.display_name)
			ORDER BY u.display_name,m.user_id),'[]') FROM workspace_memberships m JOIN identity_users u ON u.id=m.user_id
			WHERE m.workspace_id=$1 AND m.revoked_at IS NULL AND m.role IN ('owner','editor')`, workspace).Scan(&raw)
		analysisReply(w, err, raw)
	})
}
