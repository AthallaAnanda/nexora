package reporting

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/analysis"
)

const ExportQueue = "report_exports"

type ExportArgs struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	ActorID     pgtype.UUID `json:"actor_id"`
	ExportID    pgtype.UUID `json:"export_id"`
}

func (ExportArgs) Kind() string { return "workspace_report_export" }
func (ExportArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: ExportQueue, MaxAttempts: 3}
}

type ExportWorker struct {
	river.WorkerDefaults[ExportArgs]
	Pool *pgxpool.Pool
}

func (w *ExportWorker) Work(ctx context.Context, job *river.Job[ExportArgs]) error {
	args := job.Args
	tx, err := w.Pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SELECT set_config('nexora.user_id',$1,true)", args.ActorID.String()); err != nil {
		return err
	}
	if err := analysis.SetScope(ctx, tx, args.WorkspaceID); err != nil {
		return err
	}
	var filter Filter
	var created time.Time
	err = tx.QueryRow(ctx, `SELECT run_id,product_id,store_id,created_at FROM workspace_report_exports
		WHERE workspace_id=$1 AND id=$2 AND job_id=$3 AND status='queued' FOR UPDATE`, args.WorkspaceID, args.ExportID, job.ID).
		Scan(&filter.Run, &filter.Product, &filter.Store, &created)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}

	var allowed bool
	if err := tx.QueryRow(ctx, "SELECT "+ExportPermission("$2::timestamptz"), args.WorkspaceID, created).Scan(&allowed); err != nil {
		return err
	}
	status := "unavailable"
	var content []byte
	if allowed {
		raw, err := Comparison(ctx, tx, args.WorkspaceID, filter)
		switch {
		case errors.Is(err, pgx.ErrNoRows), errors.Is(err, ErrInvalidFilters):
		case err != nil:
			return err
		default:
			content, err = exportCSV(raw, filter)
			if err != nil {
				return err
			}
			status = "completed"
		}
	}
	if _, err := tx.Exec(ctx, `UPDATE workspace_report_exports SET status=$3,content=$4,finished_at=clock_timestamp()
		WHERE workspace_id=$1 AND id=$2`, args.WorkspaceID, args.ExportID, status, content); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
