package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func (h *Handler) askAnalysisInsight(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Question      string                 `json:"question"`
		Configuration analysis.InsightConfig `json:"configuration"`
		Previous      *analysis.AskFocus     `json:"previous"`
	}
	var report analysis.InsightReport
	var run pgtype.UUID
	authorized := false
	ctx := r.Context()
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		var valid bool
		run, valid = parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		body.Question = strings.TrimSpace(body.Question)
		if body.Question == "" || utf8.RuneCountInString(body.Question) > 700 || strings.ContainsRune(body.Question, 0) ||
			(body.Previous != nil && !body.Previous.Valid()) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		var raw json.RawMessage
		if err := tx.QueryRow(ctx, analysis.InsightContextSQL, workspace, run).Scan(&raw); err != nil {
			analysisReply(w, err, nil)
			return
		}
		var scope analysis.InsightContext
		if err := json.Unmarshal(raw, &scope); err != nil {
			analysisReply(w, err, nil)
			return
		}
		var err error
		report, err = buildWorkspaceInsight(ctx, tx, workspace, run, scope, body.Configuration)
		if errors.Is(err, errInvalidInsightScope) {
			fail(w, http.StatusBadRequest, "INVALID_INSIGHT_SCOPE")
			return
		}
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		authorized = true
	})
	if !authorized {
		return
	}
	answer := h.askRouter.Answer(ctx, report, body.Question, body.Previous)
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		var permitted bool
		err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM analysis_runs a
			WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND `+analysisVisibility+`)`,
			workspace, run).Scan(&permitted)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if !permitted {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		writeCatalogJSON(w, http.StatusOK, answer)
	})
}
