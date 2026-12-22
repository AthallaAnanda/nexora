package connectors

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
)

type ScheduleArgs struct{}

func (ScheduleArgs) Kind() string { return "source_connector_schedule" }

func (ScheduleArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: Queue, MaxAttempts: 3}
}

type Scheduler struct {
	river.WorkerDefaults[ScheduleArgs]
	Pool     *pgxpool.Pool
	Registry *Registry
	Jobs     *river.Client[pgx.Tx]
}

func (r *Registry) HasSchedule() bool {
	for _, profiles := range r.profiles {
		for _, profile := range profiles {
			if profile.Ready() && profile.Interval > 0 {
				return true
			}
		}
	}
	return false
}

func (w *Scheduler) Work(ctx context.Context, _ *river.Job[ScheduleArgs]) error {
	var runErr error
	now := time.Now()
	for workspaceID, profiles := range w.Registry.profiles {
		for _, profile := range profiles {
			if profile.Ready() && profile.Interval > 0 {
				err := w.enqueueDue(ctx, workspaceID, profile, now.Add(-profile.Interval))
				runErr = errors.Join(runErr, err)
			}
		}
	}
	return runErr
}

func (w *Scheduler) enqueueDue(ctx context.Context, workspaceID pgtype.UUID, profile Profile, due time.Time) error {
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := SetScope(ctx, tx, workspaceID); err != nil {
		return err
	}
	err = Enqueue(ctx, tx, w.Jobs, workspaceID, profile, pgtype.Timestamptz{Time: due, Valid: true})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}
