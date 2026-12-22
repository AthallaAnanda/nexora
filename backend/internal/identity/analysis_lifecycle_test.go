package identity

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"
	"github.com/riverqueue/river/rivertype"

	"nexora/internal/analysis"
	"nexora/internal/platform/platformdb"
)

func TestAnalysisLifecycleReservesOnceAndRetriesFrozenRun(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires migrated PostgreSQL")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	id := func(sql string, args ...any) pgtype.UUID {
		t.Helper()
		var result pgtype.UUID
		if err := pool.QueryRow(ctx, sql, args...).Scan(&result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(context.Background(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	actor := id(`INSERT INTO identity_users (issuer,subject,email,display_name)
		VALUES ('analysis-lifecycle-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	defer exec("DELETE FROM identity_users WHERE id=$1", actor)
	workspace := id(`INSERT INTO workspaces (name,dataset_mode,timezone)
		VALUES ('Lifecycle fixture','simulated','America/Los_Angeles') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec("INSERT INTO workspace_memberships (workspace_id,user_id,role) VALUES ($1,$2,'owner')", workspace, actor)
	exec("INSERT INTO workspace_analysis_limits VALUES ($1,1)", workspace)
	q := platformdb.New(pool)
	token := randomToken()
	if err := q.CreateSession(ctx, platformdb.CreateSessionParams{UserID: actor, TokenHash: digest(token), ExpiresAt: expiresIn(time.Hour)}); err != nil {
		t.Fatal(err)
	}
	jobs, err := river.NewClient(riverpgxv5.New(pool), &river.Config{})
	if err != nil {
		t.Fatal(err)
	}
	const origin = "http://127.0.0.1:5173"
	router := (&Handler{pool: pool, queries: q, jobs: jobs, origin: origin}).WorkspaceRoutes()
	runPath := "/" + workspace.String() + "/analysis-runs"
	send := func(method, path, payload string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, runPath+path, strings.NewReader(payload)).WithContext(ctx)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		req.Header.Set("Origin", origin)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		return res
	}
	request := func(method, path, payload string, code int) string {
		t.Helper()
		res := send(method, path, payload)
		if res.Code != code {
			t.Fatalf("%s %s returned %d: %s", method, path, res.Code, res.Body)
		}
		return res.Body.String()
	}
	requireError := func(method, path, payload, want string, status int) {
		t.Helper()
		var reply struct{ Code string }
		if err := json.Unmarshal([]byte(request(method, path, payload, status)), &reply); err != nil || reply.Code != want {
			t.Fatalf("expected error %q, received %+v (%v)", want, reply, err)
		}
	}
	type quota struct{ Capacity, Used, Reserved int }
	type executionState struct {
		Execution   int
		Status      string
		FailureCode *string `json:"failure_code"`
	}
	readQuota := func(want quota) {
		t.Helper()
		var reply struct{ Quota quota }
		if err := json.Unmarshal([]byte(request("GET", "", "", 200)), &reply); err != nil || reply.Quota != want {
			t.Fatalf("quota %+v; want %+v (%v)", reply.Quota, want, err)
		}
	}
	readRun := func(run pgtype.UUID) executionState {
		t.Helper()
		var reply executionState
		if err := json.Unmarshal([]byte(request("GET", "/"+run.String(), "", 200)), &reply); err != nil {
			t.Fatal(err)
		}
		return reply
	}
	var dates analysisPeriod
	if err := json.Unmarshal([]byte(request("GET", "/period?period=7d", "", 200)), &dates); err != nil {
		t.Fatal(err)
	}
	local, err := time.LoadLocation("America/Los_Angeles")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().In(local)
	if dates.From != now.AddDate(0, 0, -7).Format(time.DateOnly) ||
		dates.Through != now.AddDate(0, 0, -1).Format(time.DateOnly) || dates.Timezone != local.String() {
		t.Fatalf("unexpected effective date preview: %+v", dates)
	}
	first := id("SELECT gen_random_uuid()")
	second := id("SELECT gen_random_uuid()")
	requireError("POST", "", fmt.Sprintf(`{"id":%q,"scope":"market","from_date":"2026-01-01"}`, first.String()), "INVALID_INPUT", 400)
	requireError("POST", "", fmt.Sprintf(`{"id":%q,"scope":"market","period":"7d","from_date":"2026-01-01","through_date":"2026-01-07"}`, first.String()), "ANALYSIS_PERIOD_CHANGED", 409)
	body := func(run pgtype.UUID) string {
		return fmt.Sprintf(`{"id":%q,"scope":"market","period":"7d","from_date":%q,"through_date":%q}`, run.String(), dates.From, dates.Through)
	}
	// Both requests contend for one workspace slot even if the usage row does not exist yet.
	type submission struct {
		run   pgtype.UUID
		reply *httptest.ResponseRecorder
	}
	queue := make(chan submission, 2)
	for _, run := range []pgtype.UUID{first, second} {
		go func() { queue <- submission{run, send("POST", "", body(run))} }()
	}
	var accepted, rejected submission
	for range 2 {
		result := <-queue
		if result.reply.Code == 202 {
			accepted = result
		} else {
			rejected = result
		}
	}
	if !accepted.run.Valid || rejected.reply == nil || rejected.reply.Code != 409 {
		t.Fatalf("concurrent admission should accept one and reject one: %+v, %+v", accepted, rejected)
	}
	var receipt analysisPeriod
	if err := json.Unmarshal(accepted.reply.Body.Bytes(), &receipt); err != nil || receipt != dates {
		t.Fatalf("receipt did not preserve the effective dates: %+v (%v)", receipt, err)
	}
	run := accepted.run
	runURL := "/" + run.String()
	request("POST", "", body(run), 202)
	requireError("POST", "", body(rejected.run), "ANALYSIS_QUOTA_EXCEEDED", 409)
	readQuota(quota{1, 0, 1})
	request("POST", runURL+"/cancel?execution=1", "", 200)
	readQuota(quota{1, 0, 0})
	worker := &analysis.Worker{Pool: pool}
	work := func(runID pgtype.UUID, execution int) {
		t.Helper()
		if err := worker.Work(ctx, &river.Job[analysis.Args]{
			Args:   analysis.Args{WorkspaceID: workspace, RunID: runID, Execution: execution},
			JobRow: &rivertype.JobRow{MaxAttempts: 3, Attempt: 1},
		}); err != nil {
			t.Fatal(err)
		}
	}
	work(run, 1)
	if state := readRun(run); state.Status != "cancelled" {
		t.Fatalf("late job changed cancellation: %+v", state)
	}
	run, runURL = rejected.run, "/"+rejected.run.String()
	request("POST", "", body(run), 202)
	exec(`UPDATE analysis_runs SET status='failed',failure_code='aggregation_failed',completed_at=now()
		WHERE workspace_id=$1 AND id=$2`, workspace, run)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Brand setelah capture') RETURNING id`, workspace)
	exec(`INSERT INTO catalog_products(workspace_id,brand_id,id,name,category)
		VALUES ($1,$2,gen_random_uuid(),'Produk setelah capture','Beauty')`, workspace, brand)
	readQuota(quota{1, 0, 0})
	request("POST", runURL+"/retry", `{"execution":1}`, 202)
	request("POST", runURL+"/retry", `{"execution":1}`, 202)
	readQuota(quota{1, 0, 1})
	requireError("POST", runURL+"/cancel?execution=1", "", "ANALYSIS_CONCURRENT_UPDATE", 409)
	work(run, 1)
	if state := readRun(run); state.Execution != 2 || state.Status != "queued" || state.FailureCode != nil {
		t.Fatalf("obsolete job changed the queued retry: %+v", state)
	}
	work(run, 2)
	work(run, 2)
	if state := readRun(run); state.Execution != 2 || state.Status != "completed" {
		t.Fatalf("retry did not publish the original run: %+v", state)
	}
	readQuota(quota{1, 1, 0})
	requireError("POST", "", body(id("SELECT gen_random_uuid()")), "ANALYSIS_QUOTA_EXCEEDED", 409)
	var result analysis.InsightContext
	if err := json.Unmarshal([]byte(request("GET", runURL+"/insights", "", 200)), &result); err != nil || len(result.Products) != 0 {
		t.Fatalf("retry captured new catalog data: %+v (%v)", result.Products, err)
	}
}
