package reminders

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/analysis"
)

const Queue = "workspace_reminders"

type SweepArgs struct{}

func (SweepArgs) Kind() string { return "workspace_reminder_sweep" }
func (SweepArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: Queue, MaxAttempts: 3}
}

type Worker struct {
	river.WorkerDefaults[SweepArgs]
	Pool *pgxpool.Pool
}

func (w *Worker) Work(ctx context.Context, _ *river.Job[SweepArgs]) error {
	var cursor pgtype.UUID
	var failed error
	for {
		workspaces, err := w.workspaces(ctx, cursor)
		if err != nil {
			return errors.Join(failed, err)
		}
		if len(workspaces) == 0 {
			return failed
		}
		for _, workspace := range workspaces {
			if err := ctx.Err(); err != nil {
				return errors.Join(failed, err)
			}
			failed = errors.Join(failed, w.Deliver(ctx, workspace))
		}
		cursor = workspaces[len(workspaces)-1]
	}
}

func (w *Worker) workspaces(ctx context.Context, after pgtype.UUID) ([]pgtype.UUID, error) {
	tx, err := w.Pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_monitor_scheduler"); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `SELECT id FROM workspaces WHERE ($1::uuid IS NULL OR id>$1) ORDER BY id LIMIT 100`, after)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[pgtype.UUID])
}

func (w *Worker) Deliver(ctx context.Context, workspace pgtype.UUID) error {
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := analysis.SetScope(ctx, tx, workspace); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `INSERT INTO workspace_reminders(workspace_id,recipient_id,kind,subject_id,occurrence)
		SELECT $1,recipient_id,kind,subject_id,occurrence FROM eligible_workspace_reminders($1,NULL,NULL)
		ON CONFLICT DO NOTHING`, workspace); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
