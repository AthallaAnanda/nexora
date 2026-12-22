package monitoring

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

const Queue = "workspace_monitors"

const SlotsSQL = `SELECT ARRAY(
	SELECT candidate FROM generate_series(0,21) n
	CROSS JOIN LATERAL (SELECT (($1::timestamptz AT TIME ZONE $2)::date+n) AS day) d
	CROSS JOIN LATERAL (SELECT (d.day+make_interval(mins=>$3)) AT TIME ZONE $2 AS candidate) t
	WHERE candidate>$1 AND ($4::int IS NULL OR extract(isodow FROM d.day)=$4)
	ORDER BY candidate LIMIT $5
)`

type SweepArgs struct{}

func (SweepArgs) Kind() string { return "workspace_monitor_tick" }
func (SweepArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: Queue, MaxAttempts: 3}
}

type SweepWorker struct {
	river.WorkerDefaults[SweepArgs]
	Pool *pgxpool.Pool
	Jobs *river.Client[pgx.Tx]
}

func (w *SweepWorker) Work(ctx context.Context, _ *river.Job[SweepArgs]) error {
	type entry struct{ workspace, monitor pgtype.UUID }
	var due []entry
	tx, err := w.Pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "SET LOCAL ROLE nexora_monitor_scheduler"); err != nil {
		return err
	}
	rows, err := tx.Query(ctx, `SELECT workspace_id,id FROM workspace_monitors
		WHERE status='active' AND next_at<=now() ORDER BY next_at,workspace_id,id LIMIT 100`)
	if err != nil {
		return err
	}
	for rows.Next() {
		var item entry
		if err := rows.Scan(&item.workspace, &item.monitor); err != nil {
			rows.Close()
			return err
		}
		due = append(due, item)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	var failures error
	for _, item := range due {
		failures = errors.Join(failures, w.Enqueue(ctx, item.workspace, item.monitor, time.Now()))
	}
	return failures
}

func (w *SweepWorker) Enqueue(ctx context.Context, workspace, monitor pgtype.UUID, now time.Time) error {
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := analysis.SetScope(ctx, tx, workspace); err != nil {
		return err
	}
	var timezone string
	var minute, revision int
	var weekday *int
	var scheduled time.Time
	err = tx.QueryRow(ctx, `SELECT timezone,local_minute,weekday,revision,next_at FROM workspace_monitors
		WHERE workspace_id=$1 AND id=$2 AND status='active' AND next_at<=$3 FOR UPDATE`, workspace, monitor, now).
		Scan(&timezone, &minute, &weekday, &revision, &scheduled)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}

	// Collapse missed ticks to the most recent local occurrence.
	err = tx.QueryRow(ctx, `SELECT max(candidate) FROM (
		SELECT (day+make_interval(mins=>$3)) AT TIME ZONE $2 AS candidate
		FROM generate_series(0,7) n
		CROSS JOIN LATERAL (SELECT (($1::timestamptz AT TIME ZONE $2)::date-n) AS day) d
		WHERE $4::int IS NULL OR extract(isodow FROM d.day)=$4
	) t WHERE candidate<=$1 AND candidate>=$5`, now, timezone, minute, weekday, scheduled).Scan(&scheduled)
	if err != nil {
		return err
	}
	var slots []time.Time
	if err := tx.QueryRow(ctx, SlotsSQL, now, timezone, minute, weekday, 1).Scan(&slots); err != nil {
		return err
	}
	var check pgtype.UUID
	if err := tx.QueryRow(ctx, `INSERT INTO workspace_monitor_checks(workspace_id,monitor_id,scheduled_at,monitor_revision)
		VALUES ($1,$2,$3,$4) RETURNING id`, workspace, monitor, scheduled, revision).Scan(&check); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE workspace_monitors SET next_at=$3 WHERE workspace_id=$1 AND id=$2`, workspace, monitor, slots[0]); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE NONE"); err != nil {
		return err
	}
	if _, err := w.Jobs.InsertTx(ctx, tx, CheckArgs{WorkspaceID: workspace, MonitorID: monitor, CheckID: check}, nil); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
