package identity

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func (h *Handler) getAnalysisClassification(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT jsonb_build_object(
			'enabled',$3::boolean,
			'job',CASE WHEN j.run_id IS NOT NULL THEN to_jsonb(j)-'workspace_id'-'run_id'-'actor_id'-'cursor_id' END,
			'counts',CASE WHEN j.status='completed' THEN coalesce((
				SELECT jsonb_agg(to_jsonb(t) ORDER BY t.dimension,t.records DESC,t.label) FROM (
					SELECT v.dimension,v.label,count(*) AS records
					FROM analysis_classification_labels l
					CROSS JOIN LATERAL (
						SELECT 'sentiment' AS dimension,l.sentiment AS label
						UNION ALL SELECT 'topic',unnest(l.topics)
						UNION ALL SELECT 'aspect',unnest(l.aspects)
						UNION ALL SELECT 'need',unnest(l.needs)
					) v WHERE l.workspace_id=j.workspace_id AND l.run_id=j.run_id
					GROUP BY v.dimension,v.label
				) t),'[]') ELSE '[]' END)
			FROM analysis_runs a LEFT JOIN analysis_classification_jobs j ON j.workspace_id=a.workspace_id AND j.run_id=a.id
			WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND `+analysisVisibility,
			workspace, run, h.classifier.Model() != "" && h.jobs != nil).Scan(&payload)
		analysisReply(w, err, payload)
	})
}

func (h *Handler) startAnalysisClassification(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Acknowledge bool `json:"acknowledge"`
			Execution   int  `json:"execution"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if !body.Acknowledge || body.Execution < 0 || body.Execution > 2147483646 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		model := h.classifier.Model()
		if h.jobs == nil || model == "" {
			fail(w, http.StatusServiceUnavailable, "CLASSIFICATION_UNAVAILABLE")
			return
		}
		ctx := r.Context()
		var execution int
		var status, existingModel, existingPrompt, existingTaxonomy string
		err := tx.QueryRow(ctx, `SELECT coalesce(j.execution,0),coalesce(j.status,''),coalesce(j.model,''),
			coalesce(j.prompt_version,''),coalesce(j.taxonomy_version,'')
			FROM analysis_runs a LEFT JOIN analysis_classification_jobs j ON j.workspace_id=a.workspace_id AND j.run_id=a.id
			WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND `+analysisVisibility, workspace, run).
			Scan(&execution, &status, &existingModel, &existingPrompt, &existingTaxonomy)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}

		switch {
		case execution == body.Execution+1:
			writeAnalysisExecutionAccepted(w, execution)
			return
		case execution != body.Execution:
			fail(w, http.StatusConflict, "CLASSIFICATION_CONCURRENT_UPDATE")
			return
		case execution == 0:
			err = tx.QueryRow(ctx, `INSERT INTO analysis_classification_jobs
				(workspace_id,run_id,actor_id,model,prompt_version,taxonomy_version,configuration,candidates,eligible)
				SELECT a.workspace_id,a.id,current_setting('nexora.user_id')::uuid,$3,$4,$5,$6,counts.candidates,counts.eligible
				FROM analysis_runs a CROSS JOIN LATERAL (
					SELECT count(*) AS candidates,count(*) FILTER (WHERE `+analysis.ClassificationEligible+` $7) AS eligible
					FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id AND `+analysis.ClassificationCandidates+`
				) counts WHERE a.workspace_id=$1 AND a.id=$2
				ON CONFLICT DO NOTHING RETURNING execution`, workspace, run, model, analysis.ClassificationPromptVersion,
				analysis.ClassificationTaxonomyVersion, analysis.ClassificationConfiguration(), analysis.ClassificationMaxChars).Scan(&execution)
		case status == "failed" && existingModel == model && existingPrompt == analysis.ClassificationPromptVersion &&
			existingTaxonomy == analysis.ClassificationTaxonomyVersion:
			err = tx.QueryRow(ctx, `UPDATE analysis_classification_jobs
				SET status='queued',execution=execution+1,actor_id=current_setting('nexora.user_id')::uuid,
					failure_code=NULL,finished_at=NULL
				WHERE workspace_id=$1 AND run_id=$2 AND execution=$3 AND status='failed'
				RETURNING execution`, workspace, run, execution).Scan(&execution)
		default:
			fail(w, http.StatusConflict, "CLASSIFICATION_RETRY_UNAVAILABLE")
			return
		}
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusConflict, "CLASSIFICATION_CONCURRENT_UPDATE")
			return
		}
		if err == nil {
			_, err = tx.Exec(ctx, "SET LOCAL ROLE NONE")
		}
		if err == nil {
			_, err = h.jobs.InsertTx(ctx, tx, analysis.ClassificationArgs{WorkspaceID: workspace, RunID: run, Execution: execution}, nil)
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
		writeAnalysisExecutionAccepted(w, execution)
	})
}

func writeAnalysisExecutionAccepted(w http.ResponseWriter, execution int) {
	w.Header().Set("Cache-Control", "no-store")
	writeCatalogJSON(w, http.StatusAccepted, map[string]int{"execution": execution})
}
