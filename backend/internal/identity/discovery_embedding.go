package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/discovery"
)

type discoveryQueryEmbedder interface {
	Model() string
	EmbedQuery(context.Context, string, string) ([]float32, error)
}

func (h *Handler) discoveryEmbeddingModel() string {
	if h.embedder == nil {
		return ""
	}
	return h.embedder.Model()
}

const discoveryEmbeddingRun = `FROM analysis_runs a
	LEFT JOIN discovery_embedding_jobs j ON j.workspace_id=a.workspace_id AND j.run_id=a.id
	WHERE a.workspace_id=$1 AND a.id=$2 AND a.scope IN ('market','combined') AND a.status='completed' AND ` + analysisVisibility

func (h *Handler) getDiscoveryIndex(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), `SELECT jsonb_build_object(
			'configured',$3::boolean,'pgvector',discovery_pgvector_available(),
			'compatible',coalesce(j.model=$4 AND j.version=$5,false),
			'job',CASE WHEN j.run_id IS NOT NULL THEN to_jsonb(j)-'workspace_id'-'run_id'-'actor_id'-'cursor_id' END)
			`+discoveryEmbeddingRun, workspace, run, h.discoveryEmbeddingModel() != "" && h.jobs != nil,
			h.discoveryEmbeddingModel(), discovery.EmbeddingVersion).Scan(&payload)
		analysisReply(w, err, payload)
	})
}

func (h *Handler) startDiscoveryIndex(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisOwner, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Acknowledge bool `json:"acknowledge"`
			Execution   *int `json:"execution"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if !body.Acknowledge || body.Execution == nil || *body.Execution < 0 || *body.Execution > 2147483646 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		model := h.discoveryEmbeddingModel()
		if model == "" || h.jobs == nil {
			fail(w, http.StatusServiceUnavailable, "DISCOVERY_INDEX_UNAVAILABLE")
			return
		}
		ctx := r.Context()
		var execution int
		var vectorAvailable bool
		var status, originalModel, originalVersion string
		err := tx.QueryRow(ctx, `SELECT coalesce(j.execution,0),coalesce(j.status,''),
			coalesce(j.model,''),coalesce(j.version,''),discovery_pgvector_available() `+discoveryEmbeddingRun,
			workspace, run).Scan(&execution, &status, &originalModel, &originalVersion, &vectorAvailable)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if !vectorAvailable {
			fail(w, http.StatusServiceUnavailable, "DISCOVERY_INDEX_UNAVAILABLE")
			return
		}
		switch {
		case execution == *body.Execution+1:
			writeAnalysisExecutionAccepted(w, execution)
			return
		case execution != *body.Execution:
			fail(w, http.StatusConflict, "DISCOVERY_INDEX_CONFLICT")
			return
		case execution == 0:
			err = tx.QueryRow(ctx, `INSERT INTO discovery_embedding_jobs
				(workspace_id,run_id,actor_id,model,version,dimensions,candidates,eligible)
				SELECT a.workspace_id,a.id,current_setting('nexora.user_id')::uuid,$3,$4,$5,counts.total,counts.eligible
				FROM analysis_runs a CROSS JOIN LATERAL (
					SELECT count(*) AS total,count(*) FILTER (WHERE `+discovery.EmbeddingEligible+` $6) AS eligible
					FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id AND `+discovery.EmbeddingCandidates+`
				) counts WHERE a.workspace_id=$1 AND a.id=$2
				ON CONFLICT DO NOTHING RETURNING execution`,
				workspace, run, model, discovery.EmbeddingVersion, discovery.EmbeddingDimensions, discovery.EmbeddingMaxChars).Scan(&execution)
		case status == "failed" && originalModel == model && originalVersion == discovery.EmbeddingVersion:
			err = tx.QueryRow(ctx, `UPDATE discovery_embedding_jobs SET status='queued',execution=execution+1,
					actor_id=current_setting('nexora.user_id')::uuid,failure_code=NULL,finished_at=NULL
				WHERE workspace_id=$1 AND run_id=$2 AND execution=$3 AND status='failed' RETURNING execution`,
				workspace, run, execution).Scan(&execution)
		default:
			fail(w, http.StatusConflict, "DISCOVERY_INDEX_CONFLICT")
			return
		}
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusConflict, "DISCOVERY_INDEX_CONFLICT")
			return
		}
		if err == nil {
			_, err = tx.Exec(ctx, "SET LOCAL ROLE NONE")
		}
		if err == nil {
			_, err = h.jobs.InsertTx(ctx, tx, discovery.EmbeddingArgs{WorkspaceID: workspace, RunID: run, Execution: execution}, nil)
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

func discoveryQueryIndexReady(ctx context.Context, tx pgx.Tx, workspace, run pgtype.UUID, model string) (bool, error) {
	var ready bool
	err := tx.QueryRow(ctx, `SELECT coalesce(j.status='completed' AND j.eligible>0 AND j.model=$3 AND j.version=$4
		AND discovery_pgvector_available(),false) `+discoveryEmbeddingRun,
		workspace, run, model, discovery.EmbeddingVersion).Scan(&ready)
	return ready, err
}
