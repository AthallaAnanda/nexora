package analysis

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
)

const ClassificationQueue = "analysis_classification"

const EvidenceVisible = `coalesce((a.inputs->>'evidence_count')::bigint,0) = (
	SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)`
const ClassificationCandidates = `e.kind IN ('mention','review') AND e.happened_on BETWEEN a.from_date AND a.through_date`
const ClassificationEligible = `btrim(e.body,E' \t\n\r') <> '' AND char_length(e.body) <=`

type ClassificationArgs struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	RunID       pgtype.UUID `json:"run_id"`
	Execution   int         `json:"execution"`
}

func (ClassificationArgs) Kind() string { return ClassificationQueue }
func (ClassificationArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: ClassificationQueue, MaxAttempts: 3}
}

type ClassificationWorker struct {
	river.WorkerDefaults[ClassificationArgs]
	Pool       *pgxpool.Pool
	Classifier *Classifier
}

func (w *ClassificationWorker) Timeout(*river.Job[ClassificationArgs]) time.Duration {
	return 75 * time.Second
}

const activeClassification = ` FROM analysis_classification_jobs j
	JOIN analysis_runs a ON a.workspace_id=j.workspace_id AND a.id=j.run_id
	WHERE j.workspace_id=$1 AND j.run_id=$2 AND j.execution=$3
	  AND j.status IN ('queued','running') AND a.status='completed'`

const classificationAllowed = EvidenceVisible + ` AND EXISTS (
	SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=j.workspace_id AND m.user_id=j.actor_id
	  AND m.revoked_at IS NULL AND m.role='owner')`

func (w *ClassificationWorker) Work(ctx context.Context, job *river.Job[ClassificationArgs]) error {
	args := job.Args
	scoped := func(ctx context.Context, action func(pgx.Tx) error) error {
		tx, err := w.Pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead})
		if err != nil {
			return err
		}
		defer tx.Rollback(ctx)
		if err := SetScope(ctx, tx, args.WorkspaceID); err != nil {
			return err
		}
		if err := action(tx); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	var cursor, remaining int64
	var failure string
	var ids []int64
	var inputs []ClassificationInput
	err := scoped(ctx, func(tx pgx.Tx) error {
		var allowed bool
		var model, prompt, taxonomy string
		err := tx.QueryRow(ctx, `SELECT j.cursor_id,j.eligible-j.processed,j.model,j.prompt_version,j.taxonomy_version,
			`+classificationAllowed+activeClassification+` FOR UPDATE OF j`, args.WorkspaceID, args.RunID, args.Execution).
			Scan(&cursor, &remaining, &model, &prompt, &taxonomy, &allowed)
		if err != nil {
			return err
		}
		switch {
		case !allowed:
			failure = "inputs_unavailable"
			return nil
		case model != w.Classifier.Model() || prompt != ClassificationPromptVersion || taxonomy != ClassificationTaxonomyVersion:
			failure = "configuration_unavailable"
			return nil
		}
		_, err = tx.Exec(ctx, `UPDATE analysis_classification_jobs SET status='running'
			WHERE workspace_id=$1 AND run_id=$2 AND execution=$3 AND status='queued'`, args.WorkspaceID, args.RunID, args.Execution)
		if err != nil || remaining == 0 {
			return err
		}
		rows, err := tx.Query(ctx, `SELECT e.id,e.kind,e.body FROM analysis_runs a JOIN analysis_evidence e
			ON e.workspace_id=a.workspace_id AND e.run_id=a.id
			WHERE a.workspace_id=$1 AND a.id=$2 AND e.id>$3 AND `+ClassificationCandidates+`
			  AND `+ClassificationEligible+` $4 ORDER BY e.id LIMIT $5`,
			args.WorkspaceID, args.RunID, cursor, ClassificationMaxChars, ClassificationBatchSize)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var id int64
			var input ClassificationInput
			if err := rows.Scan(&id, &input.Kind, &input.Text); err != nil {
				return err
			}
			ids = append(ids, id)
			inputs = append(inputs, input)
		}
		if err := rows.Err(); err != nil {
			return err
		}
		if int64(len(ids)) != min(remaining, ClassificationBatchSize) {
			failure = "inputs_unavailable"
		}
		return nil
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	var labels []ClassificationLabels
	errorCode := "processing_failed"
	if err == nil && failure == "" && len(inputs) > 0 {
		labels, err = w.Classifier.Classify(ctx, inputs)
		if err != nil {
			errorCode = "provider_unavailable"
		}
	}
	finished := false
	if err == nil && failure == "" {
		err = scoped(ctx, func(tx pgx.Tx) error {
			var allowed bool
			var currentCursor int64
			err := tx.QueryRow(ctx, `SELECT j.cursor_id,`+classificationAllowed+activeClassification+` FOR UPDATE OF j`,
				args.WorkspaceID, args.RunID, args.Execution).Scan(&currentCursor, &allowed)
			if err != nil {
				return err
			}
			if !allowed {
				failure = "inputs_unavailable"
				return nil
			}
			if currentCursor != cursor {
				return nil
			}
			for index, label := range labels {
				_, err := tx.Exec(ctx, `INSERT INTO analysis_classification_labels
					(workspace_id,run_id,evidence_id,sentiment,topics,aspects,needs) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
					args.WorkspaceID, args.RunID, ids[index], label.Sentiment, label.Topics, label.Aspects, label.Needs)
				if err != nil {
					return err
				}
				currentCursor = ids[index]
			}
			finished = int64(len(labels)) == remaining
			_, err = tx.Exec(ctx, `UPDATE analysis_classification_jobs SET cursor_id=$4,processed=processed+$5,
				status=CASE WHEN $6 THEN 'completed' ELSE status END,finished_at=CASE WHEN $6 THEN now() END
				WHERE workspace_id=$1 AND run_id=$2 AND execution=$3`,
				args.WorkspaceID, args.RunID, args.Execution, currentCursor, len(labels), finished)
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
		statusErr := scoped(finalizeCtx, func(tx pgx.Tx) error {
			_, err := tx.Exec(finalizeCtx, `UPDATE analysis_classification_jobs SET status='failed',failure_code=$4,finished_at=now()
				WHERE workspace_id=$1 AND run_id=$2 AND execution=$3 AND status IN ('queued','running')`,
				args.WorkspaceID, args.RunID, args.Execution, failure)
			return err
		})
		if statusErr != nil {
			return fmt.Errorf("recording classification failure: %w", statusErr)
		}
		return err
	}
	if err != nil || finished {
		return err
	}
	return river.JobSnooze(time.Second)
}
