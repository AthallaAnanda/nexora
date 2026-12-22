package connectors

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"nexora/internal/platform/platformdb"
)

const Queue = "source_sync"
const maxPagesPerCycle = 2000

type SyncArgs struct {
	WorkspaceID pgtype.UUID `json:"workspace_id"`
	Profile     string      `json:"profile"`
	Generation  int64       `json:"generation"`
	CycleID     pgtype.UUID `json:"cycle_id"`
}

func (SyncArgs) Kind() string { return "source_connector_sync" }
func (SyncArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{Queue: Queue, MaxAttempts: 6}
}

func SetScope(ctx context.Context, tx pgx.Tx, workspaceID pgtype.UUID) error {
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_source_connector"); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, "SELECT set_config('nexora.connector_workspace_id', $1, true)", workspaceID.String())
	return err
}

func Enqueue(ctx context.Context, tx pgx.Tx, jobs *river.Client[pgx.Tx], workspaceID pgtype.UUID, profile Profile, dueBefore pgtype.Timestamptz) error {
	row, err := platformdb.New(tx).QueueSourceConnection(ctx, platformdb.QueueSourceConnectionParams{
		WorkspaceID: workspaceID, Profile: profile.ID, Binding: profile.Binding, DueBefore: dueBefore,
	})
	if err != nil {
		return err
	}
	if err := platformdb.New(tx).ClearConnectorStaging(ctx, platformdb.ClearConnectorStagingParams{
		WorkspaceID: workspaceID, Profile: profile.ID,
	}); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE NONE"); err != nil {
		return err
	}
	_, err = jobs.InsertTx(ctx, tx, SyncArgs{
		WorkspaceID: workspaceID, Profile: profile.ID, Generation: row.Generation, CycleID: row.CycleID,
	}, nil)
	return err
}

type Worker struct {
	river.WorkerDefaults[SyncArgs]
	Pool     *pgxpool.Pool
	Registry *Registry
}

func (w *Worker) Timeout(job *river.Job[SyncArgs]) time.Duration {
	profile, ok := w.Registry.Lookup(job.Args.WorkspaceID, job.Args.Profile)
	if ok && profile.ReverseTracking {
		// A page may require one list request and ten reverse tracking requests.
		return 4 * time.Minute
	}
	if ok && profile.Platform == "shopee" && slices.Equal(profile.Streams, []string{"catalog"}) {
		// A page may require one listing request, one batch and ten model requests.
		return 4 * time.Minute
	}
	return w.WorkerDefaults.Timeout(job)
}

func (w *Worker) Work(ctx context.Context, job *river.Job[SyncArgs]) error {
	args := job.Args
	if !args.WorkspaceID.Valid || !args.CycleID.Valid || !profileName.MatchString(args.Profile) || args.Generation < 1 {
		return river.JobCancel(errors.New("source cycle has invalid scope"))
	}
	profile, configured := w.Registry.Lookup(args.WorkspaceID, args.Profile)
	for range 4 {
		row, err := w.readState(ctx, args)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && !ownsCycle(row, args)) {
			return nil
		}
		if err != nil {
			return err
		}
		if !configured || !profile.Ready() || row.Binding != profile.Binding {
			return w.fail(ctx, args, row, "CONFIGURATION_REQUIRED")
		}
		if row.CyclePages >= maxPagesPerCycle {
			return w.fail(ctx, args, row, "PAGE_LIMIT_EXCEEDED")
		}

		page, err := profile.feed.Fetch(ctx, row.Checkpoint, row.Cursor)
		if err != nil {
			failure := providerFailure(err)
			if failure.code == "EXPORT_PENDING" {
				return river.JobSnooze(30 * time.Second)
			}
			if failure.code == "RATE_LIMITED" {
				return w.throttle(ctx, args, row, failure.retryAfter)
			}
			if failure.retryable && job.Attempt < job.MaxAttempts {
				return failure
			}
			return w.fail(ctx, args, row, failure.code)
		}
		advanced, err := w.savePage(ctx, args, row, profile, page)
		if err != nil {
			var pgError *pgconn.PgError
			if errors.As(err, &pgError) && strings.HasPrefix(pgError.Code, "22") {
				return w.fail(ctx, args, row, "INVALID_PROVIDER_RESPONSE")
			}
			if job.Attempt >= job.MaxAttempts {
				return w.fail(ctx, args, row, "SYNC_PERSISTENCE_FAILED")
			}
			return err
		}
		if !advanced || page.NextCursor == "" {
			return nil
		}
		if page.Pause > 0 {
			return river.JobSnooze(page.Pause)
		}
	}
	return river.JobSnooze(time.Second)
}

func ownsCycle(row platformdb.SourceConnection, args SyncArgs) bool {
	return row.Active && row.Status == "queued" && row.Generation == args.Generation && row.CycleID == args.CycleID
}

func (w *Worker) readState(ctx context.Context, args SyncArgs) (platformdb.SourceConnection, error) {
	tx, err := w.Pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		return platformdb.SourceConnection{}, err
	}
	defer tx.Rollback(ctx)
	if err := SetScope(ctx, tx, args.WorkspaceID); err != nil {
		return platformdb.SourceConnection{}, err
	}
	return platformdb.New(tx).GetSourceConnection(ctx, platformdb.GetSourceConnectionParams{
		WorkspaceID: args.WorkspaceID, Profile: args.Profile,
	})
}

func (w *Worker) savePage(ctx context.Context, args SyncArgs, prior platformdb.SourceConnection, profile Profile, page Page) (bool, error) {
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	if err := SetScope(ctx, tx, args.WorkspaceID); err != nil {
		return false, err
	}
	q := platformdb.New(tx)
	row, err := q.LockSourceConnection(ctx, platformdb.LockSourceConnectionParams{
		WorkspaceID: args.WorkspaceID, Profile: args.Profile,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if !ownsCycle(row, args) || row.Binding != prior.Binding || row.Cursor != prior.Cursor || row.CyclePages != prior.CyclePages {
		return false, nil
	}
	if len(page.Records) > 0 {
		type stagedRecord struct {
			Record
			ExistingOnly bool `json:"existing_only,omitempty"`
		}
		records := make([]stagedRecord, len(page.Records))
		for i, record := range page.Records {
			records[i] = stagedRecord{Record: record, ExistingOnly: record.existingOnly}
		}
		payload, err := json.Marshal(records)
		if err != nil {
			return false, err
		}
		if err := q.StageConnectorRecords(ctx, platformdb.StageConnectorRecordsParams{
			WorkspaceID: args.WorkspaceID, Profile: args.Profile, CycleID: args.CycleID, Records: payload,
		}); err != nil {
			return false, err
		}
	}
	if page.NextCursor == "" {
		if err := q.StoreConnectorRecords(ctx, platformdb.StoreConnectorRecordsParams{
			WorkspaceID: args.WorkspaceID, Profile: args.Profile, Generation: args.Generation, CycleID: args.CycleID,
		}); err != nil {
			return false, err
		}
		if profile.ReplyStoreID.Valid {
			_, err := tx.Exec(ctx, `INSERT INTO discovery_reply_bindings (workspace_id,profile,generation,binding,store_id,account_id)
				SELECT $1,$2,$3,$4,s.id,$6 FROM store_connections s WHERE s.workspace_id=$1 AND s.id=$5 AND s.status<>'archived'
				ON CONFLICT (workspace_id,profile) DO UPDATE SET generation=excluded.generation,binding=excluded.binding,
					store_id=excluded.store_id,account_id=excluded.account_id`,
				args.WorkspaceID, args.Profile, args.Generation, profile.Binding, profile.ReplyStoreID, profile.ReplyAccountID)
			if err != nil {
				return false, err
			}
		}
		if err := q.ClearConnectorStaging(ctx, platformdb.ClearConnectorStagingParams{
			WorkspaceID: args.WorkspaceID, Profile: args.Profile,
		}); err != nil {
			return false, err
		}
	}
	if err := q.UpdateSourcePage(ctx, platformdb.UpdateSourcePageParams{
		WorkspaceID: args.WorkspaceID, Profile: args.Profile, NextCheckpoint: page.NextCheckpoint,
		NextCursor: page.NextCursor, Complete: page.NextCursor == "",
	}); err != nil {
		return false, err
	}
	return true, tx.Commit(ctx)
}

func (w *Worker) throttle(ctx context.Context, args SyncArgs, row platformdb.SourceConnection, after time.Duration) error {
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := SetScope(ctx, tx, args.WorkspaceID); err != nil {
		return err
	}
	status, err := platformdb.New(tx).HoldSourceCycle(ctx, platformdb.HoldSourceCycleParams{
		WorkspaceID: args.WorkspaceID, Profile: args.Profile, Generation: args.Generation, CycleID: args.CycleID,
		Cursor: row.Cursor, CyclePages: row.CyclePages,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if status == "queued" {
		return river.JobSnooze(max(5*time.Second, after))
	}
	return nil
}

func (w *Worker) fail(ctx context.Context, args SyncArgs, row platformdb.SourceConnection, code string) error {
	tx, err := w.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := SetScope(ctx, tx, args.WorkspaceID); err != nil {
		return err
	}
	if err := platformdb.New(tx).FailSourceCycle(ctx, platformdb.FailSourceCycleParams{
		WorkspaceID: args.WorkspaceID, Profile: args.Profile, Generation: args.Generation, CycleID: args.CycleID,
		Cursor: row.Cursor, CyclePages: row.CyclePages, ErrorCode: pgtype.Text{String: code, Valid: true},
	}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
