package identity

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"

	"nexora/internal/connectors"
	"nexora/internal/platform/platformdb"
)

func TestSourceConnectionCycles(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires migrated PostgreSQL")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	q := platformdb.New(pool)
	id := func(query string, args ...any) pgtype.UUID {
		t.Helper()
		var result pgtype.UUID
		if err := pool.QueryRow(ctx, query, args...).Scan(&result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	user := func() (pgtype.UUID, string) {
		t.Helper()
		actor := id("INSERT INTO identity_users (issuer, subject, email, display_name) VALUES ('connector-test', gen_random_uuid()::text, '', '') RETURNING id")
		t.Cleanup(func() {
			if _, err := pool.Exec(context.Background(), "DELETE FROM identity_users WHERE id = $1", actor); err != nil {
				t.Error(err)
			}
		})
		token := randomToken()
		if err := q.CreateSession(ctx, platformdb.CreateSessionParams{
			UserID: actor, TokenHash: digest(token), ExpiresAt: expiresIn(time.Hour),
		}); err != nil {
			t.Fatal(err)
		}
		return actor, token
	}
	owner, ownerToken := user()
	viewer, viewerToken := user()
	_, otherToken := user()
	workspace := id("INSERT INTO workspaces (name, dataset_mode) VALUES ('Connector cycle test', 'simulated') RETURNING id")
	t.Cleanup(func() {
		if _, err := pool.Exec(context.Background(), "DELETE FROM workspaces WHERE id = $1", workspace); err != nil {
			t.Error(err)
		}
	})
	exec("INSERT INTO workspace_memberships (workspace_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'viewer')", workspace, owner, viewer)

	var mode atomic.Int32
	started, release := make(chan struct{}, 1), make(chan struct{})
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		if r.Header.Get("Authorization") != "Bearer test-token" || query.Get("account") != "test-channel" || query.Get("streams") != "comments,posts,profiles" {
			http.Error(w, "invalid fixture request", 400)
			return
		}
		write := func(cursor, checkpoint string, records ...connectors.Record) {
			_ = json.NewEncoder(w).Encode(connectors.Page{Account: "test-channel", Records: records, NextCursor: cursor, NextCheckpoint: checkpoint})
		}
		record := func(stream, key string, day int, content string) connectors.Record {
			return connectors.Record{Stream: stream, SourceID: key, SourceUpdatedAt: time.Date(2026, 1, day, 0, 0, 0, 0, time.UTC),
				Payload: json.RawMessage(fmt.Sprintf(`{"message":%q}`, content))}
		}
		switch {
		case mode.Load() == 1:
			http.Error(w, "expired", http.StatusUnauthorized)
		case mode.Load() == 2:
			select {
			case started <- struct{}{}:
			default:
			}
			select {
			case <-release:
			case <-r.Context().Done():
				return
			}
			write("", "after-revocation", record("posts", "late", 4, "discard"))
		case mode.Load() == 3:
			w.Header().Set("Retry-After", "7")
			http.Error(w, "quota", http.StatusTooManyRequests)
		case query.Get("checkpoint") == "" && query.Get("cursor") == "":
			write("next", "", record("posts", "post-1", 1, "original"), record("posts", "post-1", 1, "original"))
		case query.Get("checkpoint") == "" && query.Get("cursor") == "next":
			write("", "first", record("comments", "post-1", 1, "different stream"))
		case query.Get("checkpoint") == "first" && query.Get("cursor") == "":
			write("", "second", record("posts", "post-1", 2, "corrected"), record("posts", "post-1", 1, "original"))
		default:
			http.Error(w, "unexpected checkpoint", 400)
		}
	}))
	defer provider.Close()
	var once sync.Once
	unblock := func() { once.Do(func() { close(release) }) }
	defer unblock()
	t.Setenv("NEXORA_CONNECTOR_TEST_TOKEN", "test-token")
	registry, err := connectors.LoadRegistry(fmt.Sprintf(`[{"workspace_id":%q,"id":"fixture","platform":"youtube","account":"test-channel","endpoint":%q,"token_env":"NEXORA_CONNECTOR_TEST_TOKEN","interval_minutes":1,"streams":["posts","comments","profiles"]}]`,
		workspace.String(), provider.URL))
	if err != nil {
		t.Fatal(err)
	}
	driver := riverpgxv5.New(pool)
	jobs, err := river.NewClient(driver, &river.Config{})
	if err != nil {
		t.Fatal(err)
	}
	workers := river.NewWorkers()
	river.AddWorker(workers, &connectors.Worker{Pool: pool, Registry: registry})
	runner, err := river.NewClient(driver, &river.Config{
		Workers: workers, Queues: map[string]river.QueueConfig{connectors.Queue: {MaxWorkers: 1}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := runner.Start(ctx); err != nil {
		t.Fatal(err)
	}
	defer func() {
		stopCtx, stop := context.WithTimeout(context.Background(), 3*time.Second)
		defer stop()
		if err := runner.StopAndCancel(stopCtx); err != nil {
			t.Error(err)
		}
	}()
	const origin = "http://127.0.0.1:5173"
	router := (&Handler{pool: pool, queries: q, origin: origin, jobs: jobs, sources: registry}).WorkspaceRoutes()
	request := func(method, path, token string, code int) string {
		t.Helper()
		r := httptest.NewRequest(method, "/"+workspace.String()+"/source-connections"+path, nil).WithContext(ctx)
		r.Header.Set("Origin", origin)
		r.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, r)
		if rec.Code != code {
			t.Fatalf("%s %s: got HTTP %d, want %d (%s)", method, path, rec.Code, code, rec.Body)
		}
		return rec.Body.String()
	}
	readCycle := func() platformdb.SourceConnection {
		t.Helper()
		row, err := q.GetSourceConnection(ctx, platformdb.GetSourceConnectionParams{WorkspaceID: workspace, Profile: "fixture"})
		if err != nil {
			t.Fatal(err)
		}
		return row
	}
	wait := func(status, checkpoint, errorCode string) {
		t.Helper()
		ticker := time.NewTicker(20 * time.Millisecond)
		defer ticker.Stop()
		for {
			row := readCycle()
			if row.Status == status && row.Checkpoint == checkpoint && row.ErrorCode.String == errorCode {
				return
			}
			select {
			case <-ctx.Done():
				t.Fatalf("waiting for %s/%s/%s; got %s/%s/%s", status, checkpoint, errorCode, row.Status, row.Checkpoint, row.ErrorCode.String)
			case <-ticker.C:
			}
		}
	}

	social := func(method, path, token, body string, expected int) string {
		t.Helper()
		r := httptest.NewRequest(method, "/"+workspace.String()+path, strings.NewReader(body)).WithContext(ctx)
		r.Header.Set("Origin", origin)
		r.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, r)
		if rec.Code != expected {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, rec.Code, expected, rec.Body)
		}
		return rec.Body.String()
	}
	const source = "/social-csv-source"
	const imports = "/social-imports?platform=x&account=fixture"
	const csv = "account,source_id,content_type,published_at,text,source_url,parent_id\nfixture,100,post,2026-01-01T00:00:00Z,Hello,https://x.com/fixture/status/100,\n"
	social("POST", imports, ownerToken, csv, 404)
	social("PUT", source, viewerToken, `{"platform":"x","account":"fixture","active":true}`, 403)
	social("PUT", source, ownerToken, `{"platform":"x","account":"fixture","active":true}`, 204)
	social("POST", imports, ownerToken, strings.Replace(csv, "fixture,100", "other,100", 1), 400)
	result := social("POST", imports, ownerToken, csv, 200)
	var imported struct{ ID string }
	if err := json.Unmarshal([]byte(result), &imported); err != nil || imported.ID == "" {
		t.Fatalf("unexpected social import: %s", result)
	}
	if again := social("POST", imports, ownerToken, csv, 200); !strings.Contains(again, imported.ID) {
		t.Fatalf("retry did not return the original social import: %s", again)
	}
	confirm := "/social-imports/" + imported.ID + "/confirm"
	social("POST", confirm, ownerToken, "", 204)
	social("POST", confirm, ownerToken, "", 204)
	var importedRows int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM social_csv_records WHERE workspace_id=$1", workspace).Scan(&importedRows); err != nil || importedRows != 1 {
		t.Fatalf("social import was not deduplicated: %d %v", importedRows, err)
	}
	social("PUT", source, ownerToken, `{"platform":"x","account":"fixture","active":false}`, 204)
	social("POST", confirm, ownerToken, "", 404)

	request("GET", "", otherToken, 404)
	request("PUT", "/fixture", viewerToken, 403)
	request("PUT", "/fixture", ownerToken, 204)
	request("POST", "/fixture/sync", viewerToken, 403)
	request("POST", "/fixture/sync", ownerToken, 202)
	wait("ready", "first", "")
	exec("UPDATE source_connections SET last_started_at = now() - interval '2 minutes' WHERE workspace_id = $1", workspace)
	scheduler := &connectors.Scheduler{Pool: pool, Registry: registry, Jobs: jobs}
	if err := scheduler.Work(ctx, nil); err != nil {
		t.Fatal(err)
	}
	wait("ready", "second", "")
	if api := request("GET", "", viewerToken, 200); !strings.Contains(api, `"status":"ready"`) ||
		!strings.Contains(api, `"stream":"comments","record_count":1`) || !strings.Contains(api, `"stream":"posts","record_count":1`) ||
		!strings.Contains(api, `"stream":"profiles","record_count":0,"oldest_source_update":null,"latest_source_update":null`) ||
		!strings.Contains(api, `"latest_source_update":"2026-01-02T00:00:00Z"`) || strings.Contains(api, "test-token") {
		t.Fatalf("unexpected source status: %s", api)
	}
	var count, revisions int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM source_records WHERE workspace_id = $1", workspace).Scan(&count); err != nil || count != 2 {
		t.Fatalf("expected two source records, got %d: %v", count, err)
	}
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM source_record_revisions WHERE workspace_id = $1", workspace).Scan(&revisions); err != nil || revisions != 3 {
		t.Fatalf("expected original, separate stream, and corrected revision; got %d: %v", revisions, err)
	}

	mode.Store(1)
	request("POST", "/fixture/sync", ownerToken, 202)
	wait("failed", "second", "AUTHORIZATION_REQUIRED")
	mode.Store(3)
	request("POST", "/fixture/sync", ownerToken, 202)
	wait("queued", "second", "RATE_LIMITED")

	// Reconnect opens a new generation while the throttled job still exists.
	request("DELETE", "/fixture", ownerToken, 204)
	request("PUT", "/fixture", ownerToken, 204)
	mode.Store(2)
	request("POST", "/fixture/sync", ownerToken, 202)
	select {
	case <-started:
	case <-ctx.Done():
		t.Fatal("provider call did not start")
	}
	cycle := readCycle().CycleID
	request("DELETE", "/fixture", ownerToken, 204)
	wait("disconnected", "", "")
	if api := request("GET", "", viewerToken, 200); strings.Contains(api, `"coverage"`) {
		t.Fatalf("revoked source still exposes coverage: %s", api)
	}
	unblock()
	for {
		var state string
		if err := pool.QueryRow(ctx, "SELECT state::text FROM river_job WHERE kind = 'source_connector_sync' AND args ->> 'cycle_id' = $1", cycle.String()).Scan(&state); err != nil {
			t.Fatal(err)
		}
		if state == "completed" {
			break
		}
		select {
		case <-ctx.Done():
			t.Fatalf("late provider job did not finish: %s", state)
		case <-time.After(20 * time.Millisecond):
		}
	}
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM source_records WHERE workspace_id = $1 AND source_id = 'late'", workspace).Scan(&count); err != nil || count != 0 {
		t.Fatalf("late provider result was retained: %d %v", count, err)
	}
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if err := connectors.SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if err := tx.QueryRow(ctx, "SELECT count(*) FROM source_record_revisions WHERE workspace_id = $1", workspace).Scan(&count); err != nil || count != 0 {
		t.Fatalf("revoked source returned %d revisions: %v", count, err)
	}
}
