package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

var analysisPeriods = map[string]int{"7d": 7, "28d": 28, "90d": 90}

type analysisPeriod struct {
	Preset   string `json:"period,omitempty"`
	From     string `json:"from_date"`
	Through  string `json:"through_date"`
	Timezone string `json:"timezone"`
}

func writeAnalysisAccepted(w http.ResponseWriter, id pgtype.UUID, period analysisPeriod) {
	w.Header().Set("Cache-Control", "no-store")
	writeCatalogJSON(w, http.StatusAccepted, struct {
		ID string `json:"id"`
		analysisPeriod
	}{ID: id.String(), analysisPeriod: period})
}

func resolveAnalysisPeriod(ctx context.Context, tx pgx.Tx, workspace pgtype.UUID, preset string) (analysisPeriod, error) {
	period := analysisPeriod{Preset: preset}
	err := tx.QueryRow(ctx, `SELECT to_char(local_today-$2::integer,'YYYY-MM-DD'),to_char(local_today-1,'YYYY-MM-DD'),timezone
		FROM (SELECT (now() AT TIME ZONE timezone)::date AS local_today,timezone FROM workspaces WHERE id=$1) w`,
		workspace, analysisPeriods[preset]).Scan(&period.From, &period.Through, &period.Timezone)
	return period, err
}

func (h *Handler) getAnalysisPeriod(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		preset := r.URL.Query().Get("period")
		if analysisPeriods[preset] == 0 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		period, err := resolveAnalysisPeriod(r.Context(), tx, workspace, preset)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, period)
	})
}

func analysisWriteError(w http.ResponseWriter, err error) bool {
	var postgres *pgconn.PgError
	if errors.As(err, &postgres) {
		switch postgres.Code {
		case "NX001":
			fail(w, http.StatusConflict, "ANALYSIS_QUOTA_EXCEEDED")
			return true
		case "40001", "40P01":
			fail(w, http.StatusConflict, "ANALYSIS_CONCURRENT_UPDATE")
			return true
		}
	}
	return false
}

func (h *Handler) retryAnalysisRun(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Execution int `json:"execution"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if body.Execution < 1 || body.Execution > 2147483646 {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		if h.jobs == nil {
			fail(w, http.StatusServiceUnavailable, "ANALYSIS_UNAVAILABLE")
			return
		}
		ctx := r.Context()
		var status string
		var execution int
		var visible, scheduled bool
		err := tx.QueryRow(ctx, `SELECT a.status,a.execution,`+analysisVisibility+`,EXISTS (
			SELECT 1 FROM workspace_monitor_checks c WHERE c.workspace_id=a.workspace_id AND c.generated_run_id=a.id
		) FROM analysis_runs a WHERE a.workspace_id=$1 AND a.id=$2`, workspace, run).Scan(&status, &execution, &visible, &scheduled)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if scheduled {
			fail(w, http.StatusConflict, "ANALYSIS_RETRY_UNAVAILABLE")
			return
		}
		if execution == body.Execution+1 {
			w.Header().Set("Cache-Control", "no-store")
			writeCatalogJSON(w, http.StatusAccepted, map[string]any{"id": run.String(), "execution": execution})
			return
		}
		if execution != body.Execution || status != "failed" {
			fail(w, http.StatusConflict, "ANALYSIS_RETRY_UNAVAILABLE")
			return
		}
		if !visible {
			fail(w, http.StatusConflict, "ANALYSIS_INPUTS_REVOKED")
			return
		}
		err = tx.QueryRow(ctx, `UPDATE analysis_runs a SET status='queued',execution=a.execution+1,failure_code=NULL,
			execution_actor_id=current_setting('nexora.user_id')::uuid,completed_at=NULL,
			quota_month=date_trunc('month',now() AT TIME ZONE w.timezone)::date
			FROM workspaces w WHERE w.id=a.workspace_id AND a.workspace_id=$1 AND a.id=$2
			  AND a.execution=$3 AND a.status='failed' RETURNING a.execution`, workspace, run, execution).Scan(&execution)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, http.StatusConflict, "ANALYSIS_RETRY_UNAVAILABLE")
			return
		}
		if err == nil {
			_, err = tx.Exec(ctx, "SET LOCAL ROLE NONE")
		}
		if err == nil {
			_, err = h.jobs.InsertTx(ctx, tx, analysis.Args{WorkspaceID: workspace, RunID: run, Execution: execution}, nil)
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
		writeCatalogJSON(w, http.StatusAccepted, map[string]any{"id": run.String(), "execution": execution})
	})
}

func (h *Handler) cancelAnalysisRun(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var expected int
		if input := r.URL.Query().Get("execution"); input != "" {
			value, err := strconv.ParseInt(input, 10, 32)
			if err != nil || value < 1 {
				fail(w, http.StatusBadRequest, "INVALID_INPUT")
				return
			}
			expected = int(value)
		}
		ctx := r.Context()
		var status string
		var execution int
		err := tx.QueryRow(ctx, `SELECT status,execution FROM analysis_runs WHERE workspace_id=$1 AND id=$2`, workspace, run).Scan(&status, &execution)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if expected != 0 && execution != expected {
			fail(w, http.StatusConflict, "ANALYSIS_CONCURRENT_UPDATE")
			return
		}
		if status == "queued" || status == "running" {
			err = tx.QueryRow(ctx, `UPDATE analysis_runs SET status='cancelled',completed_at=now()
				WHERE workspace_id=$1 AND id=$2 AND execution=$3 AND status IN ('queued','running') RETURNING status`,
				workspace, run, execution).Scan(&status)
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if !analysisWriteError(w, err) {
			payload, _ := json.Marshal(map[string]string{"status": status})
			analysisReply(w, err, payload)
		}
	})
}
