package monitoring

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/rivertype"

	"nexora/internal/analysis"
)

// The scheduled snapshot uses workspace-wide Market scope. Check all sources it
// will capture before reserving quota. File imports are tied to the active grant
// and current dataset mode. Connector status must include a successful sync.
const snapshotInputsSQL = `WITH target AS (
	SELECT w.id,w.dataset_mode,w.timezone,($2::timestamptz AT TIME ZONE w.timezone)::date AS day
	FROM workspaces w WHERE w.id=$1
), file_sources AS (
	SELECT t.day,t.timezone,max(i.confirmed_at) AS last_import
	FROM target t JOIN social_csv_sources c ON c.workspace_id=t.id AND c.active
	JOIN social_csv_imports i ON i.workspace_id=c.workspace_id AND i.platform=c.platform
		AND i.account=c.account AND i.generation=c.generation AND i.mode=t.dataset_mode AND i.confirmed_at IS NOT NULL
	GROUP BY t.day,t.timezone,c.platform,c.account
), inputs AS (
	SELECT last_import >= (day::timestamp AT TIME ZONE timezone) AS fresh FROM file_sources
	UNION ALL
	SELECT c.status='ready' AND NOT c.authorization_blocked AND coalesce(c.synced_at >= (t.day::timestamp AT TIME ZONE t.timezone),false)
	FROM target t JOIN source_connections c ON c.workspace_id=t.id AND c.active
	JOIN jsonb_to_recordset($3::jsonb) cfg(id text,binding text,streams jsonb) ON cfg.id=c.profile AND cfg.binding=c.binding
	WHERE cfg.streams ?| ARRAY['posts','comments','replies','hashtags','search']
)
SELECT coalesce(bool_and(fresh),false) FROM inputs`

func (w *CheckWorker) prepareSnapshot(ctx context.Context, tx pgx.Tx, args CheckArgs, creator pgtype.UUID, scheduled time.Time, window int) (string, error) {
	profiles := analysis.SnapshotProfiles{}
	if w.Sources != nil {
		configured := w.Sources.List(args.WorkspaceID)
		profiles.Social = analysis.SocialProfiles(configured)
		for _, profile := range configured {
			for _, stream := range profile.Streams {
				if stream == "catalog" && profile.CatalogStoreID != "" {
					profiles.Opportunity = append(profiles.Opportunity, analysis.OpportunityCatalogProfile{
						Profile: profile.ID, Binding: profile.Binding, StoreID: profile.CatalogStoreID,
					})
					break
				}
			}
		}
	}
	if profiles.Social == nil {
		profiles.Social = []analysis.SocialProfile{}
	}
	var fresh, recipient, targeted bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (
		SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=s.workspace_id AND m.user_id=ANY(s.recipients) AND `+EligibleMember+`
	), EXISTS (SELECT 1 FROM monitoring_rules r WHERE r.workspace_id=s.workspace_id AND r.product_id=s.product_id
		AND r.active AND r.archived_at IS NULL AND (s.platform IS NULL OR r.platform=s.platform))
	FROM workspace_monitors s WHERE s.workspace_id=$1 AND s.id=$2`, args.WorkspaceID, args.MonitorID).Scan(&recipient, &targeted); err != nil {
		return "", err
	}
	if !recipient {
		return "permission_changed", nil
	}
	if err := tx.QueryRow(ctx, snapshotInputsSQL, args.WorkspaceID, scheduled, profiles.Social).Scan(&fresh); err != nil {
		return "", err
	}
	if !fresh {
		return "source_delayed", nil
	}
	if !targeted {
		return "sample_missing", nil
	}
	savepoint, err := tx.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer savepoint.Rollback(ctx)
	var run pgtype.UUID
	err = savepoint.QueryRow(ctx, `INSERT INTO analysis_runs (workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,quota_month)
		SELECT id,gen_random_uuid(),$2,dataset_mode,'market',($3::timestamptz AT TIME ZONE timezone)::date-$4::int,
		    ($3::timestamptz AT TIME ZONE timezone)::date-1,timezone,date_trunc('month',now() AT TIME ZONE timezone)::date
		FROM workspaces WHERE id=$1 RETURNING id`, args.WorkspaceID, creator, scheduled, window).Scan(&run)
	if err == nil {
		err = analysis.PrepareSnapshot(ctx, savepoint, args.WorkspaceID, run, "market", profiles)
	}
	var dbErr *pgconn.PgError
	switch {
	case errors.As(err, &dbErr) && dbErr.Code == "NX001":
		return "quota_exceeded", savepoint.Rollback(ctx)
	case errors.Is(err, analysis.ErrSnapshotRange):
		return "snapshot_range_too_large", savepoint.Rollback(ctx)
	case err != nil:
		return "", err
	}
	if _, err := savepoint.Exec(ctx, "SET LOCAL ROLE NONE"); err != nil {
		return "", err
	}
	job, err := w.Jobs.InsertTx(ctx, savepoint, analysis.Args{WorkspaceID: args.WorkspaceID, RunID: run}, nil)
	if err != nil {
		return "", err
	}
	if err := analysis.SetScope(ctx, savepoint, args.WorkspaceID); err != nil {
		return "", err
	}
	if _, err := savepoint.Exec(ctx, `UPDATE workspace_monitor_checks SET generated_run_id=$3,generated_job_id=$4
		WHERE workspace_id=$1 AND id=$2`, args.WorkspaceID, args.CheckID, run, job.Job.ID); err != nil {
		return "", err
	}
	return "", savepoint.Commit(ctx)
}

func (w *CheckWorker) snapshotState(ctx context.Context, tx pgx.Tx, workspace, run pgtype.UUID, jobID int64) (string, error) {
	var status string
	err := tx.QueryRow(ctx, `SELECT status FROM analysis_runs WHERE workspace_id=$1 AND id=$2`, workspace, run).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "failed", nil
	}
	if err != nil || (status != "queued" && status != "running") {
		return status, err
	}
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE NONE"); err != nil {
		return "", err
	}
	job, jobErr := w.Jobs.JobGetTx(ctx, tx, jobID)
	if err := analysis.SetScope(ctx, tx, workspace); err != nil {
		return "", err
	}
	if jobErr != nil && !errors.Is(jobErr, river.ErrNotFound) {
		return "", jobErr
	}
	if jobErr == nil && job.State != rivertype.JobStateDiscarded && job.State != rivertype.JobStateCancelled && job.State != rivertype.JobStateCompleted {
		return status, nil
	}
	// A terminal job with an active run can occur if the worker failed before it
	// reached its final status transition. Release the reservation defensively.
	_, err = tx.Exec(ctx, `UPDATE analysis_runs SET status='failed',completed_at=now(),failure_code='aggregation_failed'
		WHERE workspace_id=$1 AND id=$2 AND status IN ('queued','running')`, workspace, run)
	return "failed", err
}

// CancelGeneratedSnapshots releases reservations for queued checks in the caller's
// cancellation transaction. A completed snapshot remains available in Analysis Library.
func CancelGeneratedSnapshots(ctx context.Context, tx pgx.Tx, workspace pgtype.UUID, monitorID, checkID pgtype.UUID) error {
	if !monitorID.Valid && !checkID.Valid {
		return errors.New("monitor or check scope required to cancel a snapshot")
	}
	_, err := tx.Exec(ctx, `UPDATE analysis_runs a SET status='cancelled',completed_at=now(),failure_code='monitor_cancelled'
		FROM workspace_monitor_checks c WHERE c.workspace_id=$1 AND c.status='queued'
		  AND ($2::uuid IS NULL OR c.monitor_id=$2) AND ($3::uuid IS NULL OR c.id=$3)
		  AND a.workspace_id=c.workspace_id AND a.id=c.generated_run_id AND a.status IN ('queued','running')`,
		workspace, monitorID, checkID)
	return err
}
