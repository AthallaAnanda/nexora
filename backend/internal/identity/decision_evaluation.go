package identity

import (
	"context"
	_ "embed"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

//go:embed decision_evaluation.sql
var decisionEvaluationSQL string

type decisionEvaluation struct {
	Status string          `json:"status"`
	Issues []string        `json:"issues,omitempty"`
	Metric *decisionMetric `json:"metric,omitempty"`
}

type decisionEvaluationRequest struct {
	ID       string `json:"id"`
	Revision int    `json:"revision"`
	Run      string `json:"run_id"`
}

func (h *Handler) getDecisionEvaluations(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		decision, valid := parseCatalogID(chi.URLParam(r, "decisionId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var result json.RawMessage
		err := tx.QueryRow(r.Context(), `WITH selected AS (
			SELECT d.workspace_id,d.id,d.revision,d.execution `+decisionVisible+`
		), candidates AS (
			SELECT a.id,a.from_date,a.through_date,a.timezone,a.scope,a.dataset_mode
			FROM selected d JOIN analysis_runs a ON a.workspace_id=d.workspace_id
			WHERE a.status='completed' AND a.through_date>=(d.execution->>'first_full_date')::date AND `+analysisVisibility+`
		), latest AS (
			SELECT v.run_id,v.decision_revision,v.created_at,v.metric
			FROM selected d JOIN workspace_decision_evaluations v ON v.workspace_id=d.workspace_id AND v.decision_id=d.id
			ORDER BY v.created_at DESC,v.id DESC LIMIT 1
		)
		SELECT jsonb_build_object(
			'runs',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.from_date,c.through_date,c.id) FROM candidates c),'[]'),
			'latest',(SELECT CASE
				WHEN v.decision_revision<>d.revision THEN jsonb_build_object('status','stale')
				WHEN c.id IS NULL THEN jsonb_build_object('status','unavailable')
				ELSE jsonb_build_object('status','ready','run',to_jsonb(c),'metric',v.metric,'created_at',v.created_at)
				END FROM latest v LEFT JOIN candidates c ON c.id=v.run_id)
		) FROM selected d`, workspace, decision).Scan(&result)
		analysisReply(w, err, result)
	})
}

func (h *Handler) saveDecisionEvaluation(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		decision, valid := parseCatalogID(chi.URLParam(r, "decisionId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body decisionEvaluationRequest
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		followUp, valid := parseCatalogID(body.Run)
		id, validID := parseCatalogID(body.ID)
		if !valid || !validID || body.Revision < 1 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var current decisionState
		err := tx.QueryRow(ctx, `SELECT d.revision,d.baseline,d.execution `+decisionVisible+` FOR UPDATE OF d`,
			workspace, decision).Scan(&current.Revision, &current.Base, &current.Execution)
		if err != nil {
			if !analysisWriteError(w, err) {
				analysisReply(w, err, nil)
			}
			return
		}
		if current.Revision != body.Revision || current.Execution == nil {
			fail(w, http.StatusConflict, "DECISION_REVISION_CONFLICT")
			return
		}
		result, err := evaluateDecision(ctx, tx, workspace, followUp, current.Base, *current.Execution)
		if err == nil && result.Status == "ready" {
			tag, writeErr := tx.Exec(ctx, `INSERT INTO workspace_decision_evaluations
				(workspace_id,decision_id,id,decision_revision,run_id,reviewer_id,metric)
				VALUES ($1,$2,$3,$4,$5,current_setting('nexora.user_id')::uuid,$6) ON CONFLICT DO NOTHING`,
				workspace, decision, id, current.Revision, followUp, result.Metric)
			err = writeErr
			if err == nil && tag.RowsAffected() == 0 {
				var match bool
				err = tx.QueryRow(ctx, `SELECT decision_revision=$4 AND run_id=$5 AND
					reviewer_id=current_setting('nexora.user_id')::uuid FROM workspace_decision_evaluations
					WHERE workspace_id=$1 AND decision_id=$2 AND id=$3`, workspace, decision, id, current.Revision, followUp).Scan(&match)
				if err == nil && !match {
					fail(w, http.StatusConflict, "DECISION_REVISION_CONFLICT")
					return
				}
			}
			if err == nil {
				err = tx.Commit(ctx)
			}
		}
		if !analysisWriteError(w, err) {
			payload, _ := json.Marshal(result)
			analysisReply(w, err, payload)
		}
	})
}

func evaluateDecision(ctx context.Context, tx pgx.Tx, workspace, followUp pgtype.UUID, baseline decisionBaseline, execution decisionExecution) (decisionEvaluation, error) {
	result := decisionEvaluation{Status: "blocked"}
	sample, aspect, valid := decisionEvaluationProof(baseline.Metric)
	run, _ := parseCatalogID(baseline.Run.ID)
	var rule string
	if valid {
		rule = sample.Rule
	}
	err := tx.QueryRow(ctx, `SELECT array_remove(ARRAY[
		CASE WHEN a.from_date<$4::date OR a.through_date>=(now() AT TIME ZONE a.timezone)::date THEN 'period' END,
		CASE WHEN a.through_date-a.from_date<>b.through_date-b.from_date THEN 'duration' END,
		CASE WHEN a.scope<>b.scope THEN 'scope' END,
		CASE WHEN a.timezone<>b.timezone THEN 'timezone' END,
		CASE WHEN a.dataset_mode<>b.dataset_mode THEN 'dataset' END,
		CASE WHEN a.model_version IS DISTINCT FROM b.model_version OR
		    a.inputs->'voice_version' IS DISTINCT FROM b.inputs->'voice_version' OR
		    a.inputs->'intelligence_version' IS DISTINCT FROM b.inputs->'intelligence_version' THEN 'method' END,
		CASE WHEN $6='mention' AND (CASE WHEN $5='' THEN a.inputs->'rules' IS DISTINCT FROM b.inputs->'rules'
		    ELSE a.inputs->'rules'->$5::text IS DISTINCT FROM b.inputs->'rules'->$5::text END) THEN 'rules' END
	],NULL)
	FROM analysis_runs a JOIN analysis_runs b ON b.workspace_id=a.workspace_id AND b.id=$2
	WHERE a.workspace_id=$1 AND a.id=$3 AND a.status='completed' AND `+analysisVisibility,
		workspace, run, followUp, execution.FirstFullDate, rule, sample.Kind).Scan(&result.Issues)
	if err != nil || len(result.Issues) > 0 {
		return result, err
	}
	if !valid {
		result.Issues = []string{"definition"}
		return result, nil
	}

	var before, beforeTotal, after, afterTotal int
	var coverageChanged bool
	err = tx.QueryRow(ctx, decisionEvaluationSQL, workspace, run, followUp, sample, aspect).
		Scan(&before, &beforeTotal, &after, &afterTotal, &coverageChanged)
	if err != nil {
		return result, err
	}
	original := baseline.Metric
	switch {
	case before != original.Numerator || (original.Denominator != nil && beforeTotal != *original.Denominator):
		result.Issues = []string{"definition"}
	case afterTotal == 0:
		result.Issues = []string{"sample"}
	case coverageChanged:
		result.Issues = []string{"coverage"}
	default:
		metric := decisionMetric{Label: original.Label, Numerator: after}
		if original.Denominator != nil {
			metric.Denominator, metric.SampleEvidence = &afterTotal, &sample
		}
		if after > 0 {
			proof := sample
			proof.Aspect = aspect
			metric.Evidence = &proof
		}
		result.Status, result.Metric = "ready", &metric
	}
	return result, nil
}

// Decisions from migration 060 may have frozen a valid zero count with only the sample reference.
func decisionEvaluationProof(metric decisionMetric) (decisionProof, string, bool) {
	if metric.Evidence == nil && metric.SampleEvidence == nil {
		return decisionProof{}, "", false
	}
	var sample decisionProof
	if metric.SampleEvidence != nil {
		sample = *metric.SampleEvidence
	} else {
		sample = *metric.Evidence
		sample.Aspect = ""
	}
	if metric.Evidence != nil {
		return sample, metric.Evidence.Aspect, true
	}
	switch metric.Label {
	case "Keluhan kemasan bocor":
		return sample, "packaging-leak", true
	case "Keluhan ukuran":
		return sample, "size-negative", true
	case "Kepuasan aspek ukuran":
		return sample, "size-positive", true
	default:
		return sample, "", false
	}
}
