package monitoring

import (
	"context"
	_ "embed"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/analysis"
	"nexora/internal/connectors"
)

//go:embed check.sql
var checkSQL string

type CheckArgs struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	MonitorID   pgtype.UUID `json:"monitor_id"`
	CheckID     pgtype.UUID `json:"check_id"`
}

func (CheckArgs) Kind() string { return "workspace_monitor_check" }
func (CheckArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: Queue, MaxAttempts: 3}
}

type CheckWorker struct {
	river.WorkerDefaults[CheckArgs]
	Pool         *pgxpool.Pool
	Jobs         *river.Client[pgx.Tx]
	Sources      *connectors.Registry
	EmailEnabled bool
}

const EligibleMember = `m.revoked_at IS NULL AND NOT m.task_only`
const CreatorAllowed = `EXISTS(SELECT 1 FROM workspace_memberships m
	WHERE m.workspace_id=s.workspace_id AND m.user_id=s.creator_id AND m.role='owner' AND ` + EligibleMember + `)`

func (w *CheckWorker) Work(ctx context.Context, job *river.Job[CheckArgs]) error {
	args := job.Args
	tx, err := w.Pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := analysis.SetScope(ctx, tx, args.WorkspaceID); err != nil {
		return err
	}
	var product, creator pgtype.UUID
	var lastChecked *time.Time
	var active, syncActive, allowed bool
	var currentRevision, threshold, window int
	var platform, metric, monitorStatus string
	err = tx.QueryRow(ctx, `SELECT s.status,s.revision,s.threshold_active,s.sync_active,s.product_id,coalesce(s.platform,''),
		s.metric,s.threshold_bps,s.window_days,s.last_checked_at,s.creator_id,`+CreatorAllowed+` AND EXISTS (
			SELECT 1 FROM catalog_products p WHERE p.workspace_id=s.workspace_id AND p.id=s.product_id AND p.archived_at IS NULL)
		FROM workspace_monitors s WHERE s.workspace_id=$1 AND s.id=$2 FOR UPDATE OF s`, args.WorkspaceID, args.MonitorID).
		Scan(&monitorStatus, &currentRevision, &active, &syncActive, &product, &platform, &metric, &threshold, &window, &lastChecked, &creator, &allowed)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	var scheduled time.Time
	var revision int
	var generated pgtype.UUID
	var generatedJob *int64
	err = tx.QueryRow(ctx, `SELECT scheduled_at,monitor_revision,generated_run_id,generated_job_id FROM workspace_monitor_checks
		WHERE workspace_id=$1 AND monitor_id=$2 AND id=$3 AND status='queued' FOR UPDATE`,
		args.WorkspaceID, args.MonitorID, args.CheckID).Scan(&scheduled, &revision, &generated, &generatedJob)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	var run pgtype.UUID
	var top, total *int
	status, reason := "cancelled", "cancelled"
	send := false
	eligible := monitorStatus == "active" && currentRevision == revision && (lastChecked == nil || scheduled.After(*lastChecked))
	if (!eligible || !allowed) && generated.Valid {
		if err := CancelGeneratedSnapshots(ctx, tx, args.WorkspaceID, args.MonitorID, args.CheckID); err != nil {
			return err
		}
	}
	switch {
	case !eligible:
	case !allowed:
		status, reason = "unavailable", "permission_changed"
		if _, err := tx.Exec(ctx, `UPDATE workspace_monitors SET status='paused',next_at=NULL,revision=revision+1
			WHERE workspace_id=$1 AND id=$2`, args.WorkspaceID, args.MonitorID); err != nil {
			return err
		}
	default:
		if generated.Valid {
			state, err := w.snapshotState(ctx, tx, args.WorkspaceID, generated, *generatedJob)
			if err != nil {
				return err
			}
			if state == "queued" || state == "running" {
				return river.JobSnooze(5 * time.Second)
			}
			if state == "cancelled" {
				break
			}
		}
		var numerator, denominator int
		err = tx.QueryRow(ctx, checkSQL, args.WorkspaceID, scheduled, window, product, platform, metric, generated).
			Scan(&run, &numerator, &denominator, &reason)
		if err != nil {
			return err
		}
		if !generated.Valid && w.Jobs != nil && (reason == "snapshot_missing" || reason == "snapshot_unavailable" || reason == "source_delayed") {
			result, err := w.prepareSnapshot(ctx, tx, args, creator, scheduled, window)
			if err != nil {
				return err
			}
			if result == "" {
				if err := tx.Commit(ctx); err != nil {
					return err
				}
				return river.JobSnooze(5 * time.Second)
			}
			reason = result
		}
		status = "sync_status"
		if reason == "data_valid" {
			top, total = &numerator, &denominator
			met := int64(numerator)*10000 >= int64(denominator)*int64(threshold)
			send = met && !active
			active, syncActive = met, false
			status = "no_alert"
			if send {
				status, reason = "alert", "condition_met"
			}
		} else {
			run = pgtype.UUID{}
			send, syncActive = !syncActive, true
		}
		_, err = tx.Exec(ctx, `UPDATE workspace_monitors SET threshold_active=$3,sync_active=$4,last_checked_at=$5
			WHERE workspace_id=$1 AND id=$2`, args.WorkspaceID, args.MonitorID, active, syncActive, scheduled)
		if err != nil {
			return err
		}
	}
	_, err = tx.Exec(ctx, `UPDATE workspace_monitor_checks SET status=$3,reason=$4,run_id=$5,numerator=$6,denominator=$7,finished_at=clock_timestamp()
		WHERE workspace_id=$1 AND id=$2`, args.WorkspaceID, args.CheckID, status, reason, run, top, total)
	if err != nil {
		return err
	}
	if send {
		delivered, err := tx.Exec(ctx, `INSERT INTO workspace_monitor_notifications(workspace_id,check_id,recipient_id)
			SELECT s.workspace_id,$3,m.user_id FROM workspace_monitors s JOIN workspace_memberships m ON m.workspace_id=s.workspace_id
			WHERE s.workspace_id=$1 AND s.id=$2 AND m.user_id=ANY(s.recipients) AND `+EligibleMember+`
			ON CONFLICT DO NOTHING`, args.WorkspaceID, args.MonitorID, args.CheckID)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `UPDATE workspace_monitor_checks SET delivered_count=$3 WHERE workspace_id=$1 AND id=$2`,
			args.WorkspaceID, args.CheckID, delivered.RowsAffected()); err != nil {
			return err
		}
		if err := enqueueEmails(ctx, tx, args, w.Jobs, w.EmailEnabled && w.Jobs != nil); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
