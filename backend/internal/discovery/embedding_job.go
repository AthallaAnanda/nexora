package discovery

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/analysis"
)

const EmbeddingQueue = "discovery_embedding"
const EmbeddingCandidates = `e.kind='mention' AND e.happened_on BETWEEN a.from_date AND a.through_date`
const EmbeddingEligible = `btrim(e.body,E' \t\n\r')<>'' AND char_length(e.body)<=`

type EmbeddingArgs struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	RunID       pgtype.UUID `json:"run_id"`
	Execution   int         `json:"execution"`
}

func (EmbeddingArgs) Kind() string { return EmbeddingQueue }
func (EmbeddingArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: EmbeddingQueue, MaxAttempts: 3}
}

type EmbeddingWorker struct {
	river.WorkerDefaults[EmbeddingArgs]
	Pool     *pgxpool.Pool
	Embedder *Embedder
}

const embeddingJob = ` FROM discovery_embedding_jobs j
	JOIN analysis_runs a ON a.workspace_id=j.workspace_id AND a.id=j.run_id
	WHERE j.workspace_id=$1 AND j.run_id=$2 AND j.execution=$3 AND j.status IN ('queued','running') AND a.status='completed'`

const embeddingAccess = analysis.EvidenceVisible + ` AND EXISTS (
	SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=j.workspace_id AND m.user_id=j.actor_id
	  AND m.revoked_at IS NULL AND m.role='owner')`

func (w *EmbeddingWorker) Work(ctx context.Context, job *river.Job[EmbeddingArgs]) error {
	args := job.Args
	scoped := func(ctx context.Context, fn func(pgx.Tx) error) error {
		tx, err := w.Pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead})
		if err != nil {
			return err
		}
		defer tx.Rollback(ctx)
		if err := analysis.SetScope(ctx, tx, args.WorkspaceID); err != nil {
			return err
		}
		if err := fn(tx); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	var ids []int64
	var inputs []string
	var cursor, remaining int64
	var failure string
	err := scoped(ctx, func(tx pgx.Tx) error {
		var allowed, extension bool
		var model, version string
		err := tx.QueryRow(ctx, `SELECT j.cursor_id,j.eligible-j.processed,j.model,j.version,
			discovery_pgvector_available(),`+embeddingAccess+embeddingJob, args.WorkspaceID, args.RunID, args.Execution).
			Scan(&cursor, &remaining, &model, &version, &extension, &allowed)
		if err != nil {
			return err
		}
		switch {
		case !allowed:
			failure = "inputs_unavailable"
		case !extension || model != w.Embedder.Model() || version != EmbeddingVersion:
			failure = "configuration_unavailable"
		}
		if failure != "" || remaining == 0 {
			return nil
		}
		rows, err := tx.Query(ctx, `SELECT e.id,e.body FROM analysis_runs a JOIN analysis_evidence e
			ON e.workspace_id=a.workspace_id AND e.run_id=a.id WHERE a.workspace_id=$1 AND a.id=$2
			  AND e.id>$3 AND `+EmbeddingCandidates+` AND `+EmbeddingEligible+` $4
			ORDER BY e.id LIMIT $5`, args.WorkspaceID, args.RunID, cursor, EmbeddingMaxChars, EmbeddingBatchSize)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var id int64
			var body string
			if err := rows.Scan(&id, &body); err != nil {
				return err
			}
			ids, inputs = append(ids, id), append(inputs, body)
		}
		if err := rows.Err(); err != nil {
			return err
		}
		if int64(len(ids)) != min(remaining, EmbeddingBatchSize) {
			failure = "inputs_unavailable"
		}
		return nil
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	var vectors [][]float32
	errorCode := "processing_failed"
	if err == nil && failure == "" && len(inputs) > 0 {
		vectors, err = w.Embedder.Embed(ctx, inputs)
		if err != nil {
			errorCode = "provider_unavailable"
		}
	}
	finished := false
	if err == nil && failure == "" {
		err = scoped(ctx, func(tx pgx.Tx) error {
			var allowed bool
			var current int64
			err := tx.QueryRow(ctx, `SELECT j.cursor_id,`+embeddingAccess+embeddingJob+` FOR UPDATE OF j`,
				args.WorkspaceID, args.RunID, args.Execution).Scan(&current, &allowed)
			if err != nil {
				return err
			}
			if !allowed {
				failure = "inputs_unavailable"
				return nil
			}
			if current != cursor {
				return nil
			}
			for i, vector := range vectors {
				if _, err := tx.Exec(ctx, `INSERT INTO discovery_embeddings(workspace_id,run_id,evidence_id,embedding)
					VALUES ($1,$2,$3,$4)`, args.WorkspaceID, args.RunID, ids[i], vector); err != nil {
					return err
				}
				current = ids[i]
			}
			finished = int64(len(vectors)) == remaining
			_, err = tx.Exec(ctx, `UPDATE discovery_embedding_jobs
				SET cursor_id=$4,processed=processed+$5,status=CASE WHEN $6 THEN 'completed' ELSE 'running' END,
				    finished_at=CASE WHEN $6 THEN now() END
				WHERE workspace_id=$1 AND run_id=$2 AND execution=$3`,
				args.WorkspaceID, args.RunID, args.Execution, current, len(vectors), finished)
			return err
		})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
	}
	if err != nil && job.Attempt >= job.MaxAttempts {
		failure = errorCode
	}
	if failure != "" {
		finalizeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		if finalErr := scoped(finalizeCtx, func(tx pgx.Tx) error {
			_, err := tx.Exec(finalizeCtx, `UPDATE discovery_embedding_jobs SET status='failed',failure_code=$4,finished_at=now()
				WHERE workspace_id=$1 AND run_id=$2 AND execution=$3 AND status IN ('queued','running')`,
				args.WorkspaceID, args.RunID, args.Execution, failure)
			return err
		}); finalErr != nil {
			return fmt.Errorf("mark discovery embedding failed: %w", finalErr)
		}
		return err
	}
	if err != nil || finished {
		return err
	}
	return river.JobSnooze(time.Second)
}
