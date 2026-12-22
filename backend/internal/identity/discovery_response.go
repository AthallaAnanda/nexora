package identity

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"nexora/internal/analysis"
)

func (h *Handler) recordDiscoveryResponse(w http.ResponseWriter, r *http.Request) {
	workspace, workspaceValid := parseCatalogID(chi.URLParam(r, "workspaceId"))
	task, taskValid := parseCatalogID(chi.URLParam(r, "taskId"))
	if !workspaceValid || !taskValid {
		fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
		return
	}
	h.withSalesInbox(w, r, workspace, func(tx pgx.Tx, actor pgtype.UUID) {
		var body struct {
			Revision   int64      `json:"revision"`
			AnsweredAt *time.Time `json:"answered_at"`
			Reference  string     `json:"reference"`
			Human      bool       `json:"human"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		body.Reference = strings.TrimSpace(body.Reference)
		if !body.Human || body.Revision < 1 || body.Reference == "" || utf8.RuneCountInString(body.Reference) > 300 ||
			strings.ContainsFunc(body.Reference, unicode.IsControl) {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		if body.AnsweredAt != nil {
			normalized := body.AnsweredAt.UTC().Truncate(time.Microsecond)
			body.AnsweredAt = &normalized
		}
		ctx := r.Context()
		if err := analysis.SetScope(ctx, tx, workspace); err != nil {
			analysisReply(w, err, nil)
			return
		}
		var questionAt pgtype.Timestamptz
		var serverNow time.Time
		var platform, source, status string
		var generation, revision int64
		var replay bool
		var existing json.RawMessage
		err := tx.QueryRow(ctx, `SELECT e.published_at,clock_timestamp(),t.source_platform,t.source_key,t.source_generation,
			CASE WHEN provider.reply IS NOT NULL THEN 'closed' ELSE t.status END,t.revision,coalesce(v.actor_id=$2 AND v.reference=$4 AND v.answered_at IS NOT DISTINCT FROM $5::timestamptz,false),
			discovery_response_summary(v)`+assignedTaskJoins+`
			LEFT JOIN discovery_first_responses v ON v.workspace_id=t.workspace_id AND v.task_id=t.id
			WHERE `+assignedTaskAccess+` AND t.id=$3 AND e.id IS NOT NULL
			FOR SHARE OF m,g`, workspace, actor, task, body.Reference, body.AnsweredAt).
			Scan(&questionAt, &serverNow, &platform, &source, &generation, &status, &revision, &replay, &existing)
		if err != nil {
			replyResponseError(w, err)
			return
		}
		if replay {
			analysisReply(w, nil, existing)
			return
		}
		if status != "assigned" || revision != body.Revision {
			fail(w, http.StatusConflict, "DISCOVERY_RESPONSE_CONFLICT")
			return
		}
		if body.AnsweredAt != nil && (body.AnsweredAt.After(serverNow) ||
			(questionAt.Valid && body.AnsweredAt.Before(questionAt.Time))) {
			fail(w, http.StatusBadRequest, "INVALID_RESPONSE_TIME")
			return
		}
		if _, err = tx.Exec(ctx, "SET LOCAL ROLE nexora_sales_task_reader"); err == nil {
			err = tx.QueryRow(ctx, `UPDATE conversation_tasks SET status='closed' WHERE workspace_id=$1
				AND id=$2 AND assignee_id=$3 AND status='assigned' AND revision=$4 RETURNING revision`,
				workspace, task, actor, revision).Scan(&revision)
			if errors.Is(err, pgx.ErrNoRows) {
				fail(w, http.StatusConflict, "DISCOVERY_RESPONSE_CONFLICT")
				return
			}
		}
		if err == nil {
			err = analysis.SetScope(ctx, tx, workspace)
		}
		var response json.RawMessage
		if err == nil {
			err = tx.QueryRow(ctx, `INSERT INTO discovery_first_responses
				(workspace_id,task_id,actor_id,source_platform,source_key,source_generation,reference,question_at,answered_at)
				VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING discovery_response_summary(discovery_first_responses)`,
				workspace, task, actor, platform, source, generation, body.Reference, questionAt, body.AnsweredAt).Scan(&response)
		}
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			replyResponseError(w, err)
			return
		}
		analysisReply(w, nil, response)
	})
}

func (h *Handler) verifyDiscoveryResponse(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisAccess, func(tx pgx.Tx, workspace pgtype.UUID) {
		task, valid := parseCatalogID(chi.URLParam(r, "taskId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var body struct {
			Confirm bool `json:"confirm"`
		}
		if !decodeWorkspaceRequest(w, r, &body) {
			return
		}
		if !body.Confirm {
			fail(w, http.StatusBadRequest, "INVALID_INPUT")
			return
		}
		ctx := r.Context()
		var verified, verifiable bool
		var response json.RawMessage
		err := tx.QueryRow(ctx, `SELECT v.verified_at IS NOT NULL,v.question_at IS NOT NULL AND v.answered_at IS NOT NULL,
			discovery_response_summary(v)
			FROM discovery_first_responses v JOIN conversation_tasks t ON t.workspace_id=v.workspace_id AND t.id=v.task_id
			JOIN analysis_evidence e ON e.workspace_id=t.workspace_id AND e.run_id=t.run_id AND e.id=t.evidence_id
			WHERE v.workspace_id=$1 AND v.task_id=$2 AND t.status='closed'`, workspace, task).
			Scan(&verified, &verifiable, &response)
		if err != nil {
			analysisReply(w, err, nil)
			return
		}
		if verified {
			analysisReply(w, nil, response)
			return
		}
		if !verifiable {
			fail(w, http.StatusConflict, "DISCOVERY_RESPONSE_TIME_UNAVAILABLE")
			return
		}
		err = tx.QueryRow(ctx, `UPDATE discovery_first_responses v
			SET verified_at=clock_timestamp(),verified_by=current_setting('nexora.user_id')::uuid
			WHERE v.workspace_id=$1 AND v.task_id=$2 AND v.verified_at IS NULL RETURNING discovery_response_summary(v)`,
			workspace, task).Scan(&response)
		if err == nil {
			err = tx.Commit(ctx)
		}
		if err != nil {
			replyResponseError(w, err)
			return
		}
		analysisReply(w, nil, response)
	})
}

func replyResponseError(w http.ResponseWriter, err error) {
	var postgres *pgconn.PgError
	if errors.As(err, &postgres) && postgres.Code == "23505" {
		fail(w, http.StatusConflict, "DISCOVERY_RESPONSE_DUPLICATE")
		return
	}
	if !analysisWriteError(w, err) {
		analysisReply(w, err, nil)
	}
}

// The denominator describes linked tasks in the run, including tasks awaiting reassignment.
func (h *Handler) discoveryResponseMetrics(w http.ResponseWriter, r *http.Request) {
	h.withWorkspaceScope(w, r, analysisRead, func(tx pgx.Tx, workspace pgtype.UUID) {
		run, valid := parseCatalogID(chi.URLParam(r, "runId"))
		if !valid {
			fail(w, http.StatusNotFound, "RESOURCE_NOT_FOUND")
			return
		}
		var payload json.RawMessage
		err := tx.QueryRow(r.Context(), `WITH allowed AS MATERIALIZED (
			SELECT a.workspace_id,a.id,a.from_date,a.through_date
			FROM analysis_runs a WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed'
			  AND a.scope IN ('market','combined') AND `+analysisVisibility+`
		), sample AS (
			SELECT DISTINCT ON (t.id) t.id,coalesce((effective.response->>'question_at')::timestamptz,e.published_at) AS question_at,
				(effective.response->>'answered_at')::timestamptz AS answered_at,
				effective.response->>'origin' AS origin
			FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
			JOIN conversation_tasks t ON t.workspace_id=e.workspace_id AND t.source_platform=e.platform
			  AND t.source_key=(CASE WHEN e.source_stream IS NULL THEN 'csv:' ELSE 'connector:' END)||e.source_key
			  AND t.source_generation=e.source_generation AND t.source_reference=e.reference
			JOIN analysis_evidence assigned_evidence ON assigned_evidence.workspace_id=t.workspace_id
			  AND assigned_evidence.run_id=t.run_id AND assigned_evidence.id=t.evidence_id
			LEFT JOIN discovery_first_responses v ON v.workspace_id=t.workspace_id AND v.task_id=t.id
			CROSS JOIN LATERAL (SELECT discovery_effective_response(v,discovery_provider_first_response(t)) AS response) effective
			WHERE e.kind='mention' AND e.happened_on BETWEEN a.from_date AND a.through_date
			ORDER BY t.id,e.id DESC
		), metrics AS (
			SELECT count(*) AS linked_tasks, count(*) FILTER (WHERE origin IN ('provider_verified','manual_verified')) AS verified_responses,
				count(*) FILTER (WHERE origin='provider_verified') AS provider_verified_responses,
				count(*) FILTER (WHERE origin='manual_verified') AS manual_verified_responses,
				count(*) FILTER (WHERE origin='manual_unverified') AS unverified_responses,
				count(*) FILTER (WHERE question_at IS NULL) AS unknown_question_time,
				percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM answered_at-question_at)/60)
					FILTER (WHERE origin IN ('provider_verified','manual_verified')) AS median_verified_minutes,
				count(*) FILTER (WHERE question_at<=now()-interval '24 hours') AS due_24h,
				count(*) FILTER (WHERE question_at<=now()-interval '24 hours'
					AND (origin IS NULL OR origin='manual_unverified' OR answered_at>question_at+interval '24 hours')) AS unanswered_24h
			FROM sample
		)
		SELECT to_jsonb(metrics) FROM allowed CROSS JOIN metrics`, workspace, run).Scan(&payload)
		analysisReply(w, err, payload)
	})
}
