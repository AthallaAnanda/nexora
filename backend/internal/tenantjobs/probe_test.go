package tenantjobs

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"
	"github.com/riverqueue/river/rivertype"
)

func TestRiverWorkspaceScope(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires PostgreSQL and River migrations")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	var jobs []int64
	var workspaces, users []pgtype.UUID
	defer func() {
		cleanup, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		for query, args := range map[string]any{
			"DELETE FROM river_job WHERE id = ANY($1)":      jobs,
			"DELETE FROM workspaces WHERE id = ANY($1)":     workspaces,
			"DELETE FROM identity_users WHERE id = ANY($1)": users,
		} {
			if _, err := pool.Exec(cleanup, query, args); err != nil {
				t.Error(err)
			}
		}
	}()
	id := func(query string, dest *[]pgtype.UUID) pgtype.UUID {
		t.Helper()
		var id pgtype.UUID
		if err := pool.QueryRow(ctx, query).Scan(&id); err != nil {
			t.Fatal(err)
		}
		*dest = append(*dest, id)
		return id
	}
	const userSQL = "INSERT INTO identity_users (issuer, subject, email, display_name) VALUES ('worker-test', gen_random_uuid()::text, '', '') RETURNING id"
	const workspaceSQL = "INSERT INTO workspaces (name, dataset_mode) VALUES ('Worker test', 'simulated') RETURNING id"
	workspaceA, workspaceB := id(workspaceSQL, &workspaces), id(workspaceSQL, &workspaces)
	actorA, actorB, revoked := id(userSQL, &users), id(userSQL, &users), id(userSQL, &users)
	if _, err := pool.Exec(ctx, `INSERT INTO workspace_memberships (workspace_id, user_id, role)
		VALUES ($1, $2, 'owner'), ($3, $4, 'editor'), ($1, $5, 'editor'), ($1, $4, 'viewer')`,
		workspaceA, actorA, workspaceB, actorB, revoked); err != nil {
		t.Fatal(err)
	}

	queue := "workspace_test_" + strings.ReplaceAll(workspaceA.String(), "-", "")
	workers := river.NewWorkers()
	river.AddWorker(workers, &ProbeWorker{Pool: pool})
	client, err := river.NewClient(riverpgxv5.New(pool), &river.Config{
		Queues:        map[string]river.QueueConfig{queue: {MaxWorkers: 1}},
		Workers:       workers,
		FetchCooldown: 10 * time.Millisecond, FetchPollInterval: 100 * time.Millisecond,
	})
	if err != nil {
		t.Fatal(err)
	}

	insert := func(workspace, actor pgtype.UUID) int64 {
		t.Helper()
		result, err := client.Insert(ctx, ProbeArgs{WorkspaceID: workspace, ActorID: actor}, &river.InsertOpts{Queue: queue})
		if err != nil {
			t.Fatal(err)
		}
		jobs = append(jobs, result.Job.ID)
		return result.Job.ID
	}
	validA, validB := insert(workspaceA, actorA), insert(workspaceB, actorB)
	wrongTenant, viewer, revokedJob := insert(workspaceB, actorA), insert(workspaceA, actorB), insert(workspaceA, revoked)
	if _, err := pool.Exec(ctx, "UPDATE workspace_memberships SET revoked_at = now() WHERE workspace_id = $1 AND user_id = $2", workspaceA, revoked); err != nil {
		t.Fatal(err)
	}

	if err := client.Start(ctx); err != nil {
		t.Fatal(err)
	}
	defer func() {
		stopCtx, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		if err := client.StopAndCancel(stopCtx); err != nil {
			t.Error(err)
		}
	}()

	waitFor := func(jobID int64, state rivertype.JobState, minAttempt int) {
		t.Helper()
		tick := time.NewTicker(25 * time.Millisecond)
		defer tick.Stop()
		for {
			job, err := client.JobGet(ctx, jobID)
			if err != nil {
				t.Fatal(err)
			}
			if job.State == state && job.Attempt >= minAttempt {
				return
			}
			if job.State == rivertype.JobStateDiscarded || job.State == rivertype.JobStateRetryable {
				t.Fatalf("job %d unexpectedly ended in %s: %v", jobID, job.State, job.Errors)
			}
			select {
			case <-ctx.Done():
				t.Fatalf("job %d reached %s, want %s", jobID, job.State, state)
			case <-tick.C:
			}
		}
	}
	waitFor(validA, rivertype.JobStateCompleted, 1)
	waitFor(validB, rivertype.JobStateCompleted, 1)
	for _, job := range []int64{wrongTenant, viewer, revokedJob} {
		waitFor(job, rivertype.JobStateCancelled, 1)
	}
	if _, err := client.JobRetry(ctx, validA); err != nil {
		t.Fatal(err)
	}
	waitFor(validA, rivertype.JobStateCompleted, 2)

	var count int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM workspace_job_receipts WHERE workspace_id = ANY($1)", workspaces).Scan(&count); err != nil || count != 2 {
		t.Fatalf("expected exactly two receipts after replay, got %d: %v", count, err)
	}
	for workspace, job := range map[pgtype.UUID]int64{workspaceA: validA, workspaceB: validB} {
		var recorded bool
		if err := pool.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM workspace_job_receipts WHERE workspace_id = $1 AND job_id = $2)", workspace, job).Scan(&recorded); err != nil || !recorded {
			t.Fatalf("job %d is missing its scoped receipt: %v", job, err)
		}
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE nexora_workspace_worker"); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, "SELECT set_config('nexora.worker_workspace_id', $1, true), set_config('nexora.user_id', $2, true)", workspaceA.String(), actorA.String()); err != nil {
		t.Fatal(err)
	}
	_, err = tx.Exec(ctx, "INSERT INTO workspace_job_receipts (workspace_id, actor_id, job_id) VALUES ($1, $2, $3)", workspaceB, actorB, validA)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "42501" {
		t.Fatalf("expected RLS to reject cross-workspace write, got %v", err)
	}
}
