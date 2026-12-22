package tenantjobs

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/platform/platformdb"
)

const ProbeQueue = "workspace_diagnostics"

type ProbeArgs struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	ActorID     pgtype.UUID `json:"actor_id"`
}

func (ProbeArgs) Kind() string { return "workspace_probe" }

func (ProbeArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: ProbeQueue}
}

type ProbeWorker struct {
	river.WorkerDefaults[ProbeArgs]
	Pool *pgxpool.Pool
}

func (w *ProbeWorker) Work(ctx context.Context, job *river.Job[ProbeArgs]) error {
	args := job.Args
	if !args.WorkspaceID.Valid || !args.ActorID.Valid {
		return river.JobCancel(errors.New("workspace job has no valid scope"))
	}
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_workspace_worker"); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "SELECT set_config('nexora.worker_workspace_id', $1, true), set_config('nexora.user_id', $2, true)",
		args.WorkspaceID.String(), args.ActorID.String()); err != nil {
		return err
	}
	allowed, err := platformdb.New(tx).RecordWorkspaceProbe(ctx, platformdb.RecordWorkspaceProbeParams{
		ScopeWorkspaceID: args.WorkspaceID, ScopeActorID: args.ActorID, ReceiptJobID: job.ID,
	})
	if err != nil {
		return err
	}
	if !allowed {
		return river.JobCancel(errors.New("workspace membership does not authorize this job"))
	}
	return tx.Commit(ctx)
}
