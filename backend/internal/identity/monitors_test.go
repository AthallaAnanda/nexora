package identity

import (
	"encoding/json"
	"errors"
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

	"nexora/internal/analysis"
	"nexora/internal/monitoring"
	"nexora/internal/platform/platformdb"
)

func TestMonitorChecksRespectFreshnessAndDeliveryPermissions(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires migrated PostgreSQL")
	}
	ctx := t.Context()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	id := func(query string, args ...any) pgtype.UUID {
		t.Helper()
		var value pgtype.UUID
		if err := pool.QueryRow(ctx, query, args...).Scan(&value); err != nil {
			t.Fatal(err)
		}
		return value
	}
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	user := func(name string) pgtype.UUID {
		t.Helper()
		return id(`INSERT INTO identity_users(issuer,subject,email,display_name) VALUES
			('monitor-fixture',gen_random_uuid()::text,'',$1) RETURNING id`, name)
	}
	owner, viewer, editor, taskOnly := user("Rina"), user("Rudi"), user("Seti"), user("Petugas")
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2,$3,$4)", owner, viewer, editor, taskOnly)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Monitor fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role,task_only)
		VALUES ($1,$2,'owner',false),($1,$3,'viewer',false),($1,$4,'editor',false),($1,$5,'viewer',true)`,
		workspace, owner, viewer, editor, taskOnly)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Brand') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,id,brand_id,name,category)
		VALUES ($1,gen_random_uuid(),$2,'Parfum Mini','Parfum') RETURNING id`, workspace, brand)
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,authorized_by,active)
		VALUES ($1,'x','monitor-fixture',$2,true)`, workspace, owner)

	jobs, err := river.NewClient(riverpgxv5.New(pool), &river.Config{})
	if err != nil {
		t.Fatal(err)
	}
	db := platformdb.New(pool)
	token := func(actor pgtype.UUID) string {
		t.Helper()
		secret := randomToken()
		if err := db.CreateSession(ctx, platformdb.CreateSessionParams{UserID: actor, TokenHash: digest(secret), ExpiresAt: expiresIn(time.Hour)}); err != nil {
			t.Fatal(err)
		}
		return secret
	}
	ownerToken, viewerToken, editorToken, taskToken := token(owner), token(viewer), token(editor), token(taskOnly)
	const origin = "http://localhost:5173"
	router := (&Handler{pool: pool, queries: db, jobs: jobs, origin: origin, monitorEmailEnabled: true}).WorkspaceRoutes()
	send := func(method, route, actor, body string, status int) string {
		t.Helper()
		req := httptest.NewRequest(method, "/"+workspace.String()+route, strings.NewReader(body))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: actor})
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != status {
			t.Fatalf("%s %s expected %d, got %d: %s", method, route, status, res.Code, res.Body)
		}
		return res.Body.String()
	}
	var preview struct{ Next []time.Time }
	config := fmt.Sprintf(`{"name":"Permintaan mini","product_id":%q,"metric":"mini_demand_share","threshold_bps":5000,
		"platform":"x","window_days":7,"timezone":"Asia/Jakarta","local_time":"09:00","email_enabled":true,"recipients":[%q]}`, product.String(), viewer.String())
	send("POST", "/monitors/preview", editorToken, config, 403)
	send("POST", "/monitors/preview", ownerToken, strings.Replace(config, viewer.String(), taskOnly.String(), 1), 400)
	if err := json.Unmarshal([]byte(send("POST", "/monitors/preview", ownerToken, config, 200)), &preview); err != nil || len(preview.Next) != 3 ||
		preview.Next[0].UTC().Hour() != 2 || preview.Next[1].Sub(preview.Next[0]) != 24*time.Hour {
		t.Fatalf("bad preview: %+v (%v)", preview, err)
	}
	weekly := strings.Replace(config, `"local_time":"09:00"`, `"local_time":"09:00","weekday":1`, 1)
	if err := json.Unmarshal([]byte(send("POST", "/monitors/preview", ownerToken, weekly, 200)), &preview); err != nil || len(preview.Next) != 3 ||
		preview.Next[0].UTC().Weekday() != time.Monday || preview.Next[1].Sub(preview.Next[0]) != 7*24*time.Hour {
		t.Fatalf("bad weekly preview: %+v (%v)", preview, err)
	}
	monitor := id("SELECT gen_random_uuid()")
	request := strings.Replace(config, "{", fmt.Sprintf(`{"id":%q,`, monitor.String()), 1)
	send("POST", "/monitors", ownerToken, request, 200)
	send("POST", "/monitors", ownerToken, request, 200)
	send("POST", "/monitors", ownerToken, strings.Replace(request, "5000", "5001", 1), 409)
	if data := send("GET", "/monitors", ownerToken, "", 200); !strings.Contains(data, monitor.String()) || strings.Contains(data, taskOnly.String()) {
		t.Fatalf("invalid directory: %s", data)
	}
	send("GET", "/monitors", viewerToken, "", 403)
	const inbox = "/monitor-notifications"
	send("GET", inbox, taskToken, "", 404)
	route := "/monitors/" + monitor.String()

	start := time.Date(2026, 1, 20, 2, 0, 0, 0, time.UTC)
	snapshot := func(day int, positives int, fresh bool) pgtype.UUID {
		t.Helper()
		when := start.AddDate(0, 0, day)
		through := when.AddDate(0, 0, -1)
		run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs,created_at)
			VALUES ($1,gen_random_uuid(),$2,'simulated','market',$3,$4,'Asia/Jakarta','completed',
				'{"evidence_count":2,"intelligence_version":"id-needs-v1"}',$5) RETURNING id`,
			workspace, owner, through.AddDate(0, 0, -6), through, when.Add(-30*time.Minute))
		if fresh {
			exec(`INSERT INTO social_csv_imports(workspace_id,platform,account,generation,digest,report,mode,confirmed_at)
				VALUES ($1,'x','monitor-fixture',1,$2,'{}','simulated',$3)`, workspace, run.String(), when.Add(-time.Hour))
		}
		exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,
			happened_on,product_id,product_name,intelligence_labels)
			SELECT $1,$2,'mention','x','monitor-fixture',1,1,n::text,$3,$4,'Parfum Mini',
				CASE WHEN n <= $5 THEN ARRAY['demand-mini'] ELSE ARRAY[]::text[] END FROM generate_series(1,2) n`,
			workspace, run, through, product, positives)
		return run
	}
	sweep := monitoring.SweepWorker{Pool: pool, Jobs: jobs}
	checker := monitoring.CheckWorker{Pool: pool, Jobs: jobs, EmailEnabled: true}
	queue := func(day int) pgtype.UUID {
		t.Helper()
		when := start.AddDate(0, 0, day)
		exec(`UPDATE workspace_monitors SET next_at=$3 WHERE workspace_id=$1 AND id=$2`, workspace, monitor, when)
		for range 2 {
			if err := sweep.Enqueue(ctx, workspace, monitor, when); err != nil {
				t.Fatal(err)
			}
		}
		return id(`SELECT id FROM workspace_monitor_checks WHERE workspace_id=$1 AND monitor_id=$2 AND scheduled_at=$3`, workspace, monitor, when)
	}
	run := func(check pgtype.UUID, expected string) {
		t.Helper()
		job := &river.Job[monitoring.CheckArgs]{Args: monitoring.CheckArgs{WorkspaceID: workspace, MonitorID: monitor, CheckID: check}}
		for range 2 {
			if err := checker.Work(ctx, job); err != nil {
				t.Fatal(err)
			}
		}
		var status string
		if err := pool.QueryRow(ctx, "SELECT status FROM workspace_monitor_checks WHERE workspace_id=$1 AND id=$2", workspace, check).Scan(&status); err != nil ||
			status != expected {
			t.Fatalf("check %s has status %q, expected %q (%v)", check.String(), status, expected, err)
		}
	}
	count := func(auth string, alerts, sync int) string {
		t.Helper()
		result := send("GET", inbox, auth, "", 200)
		if strings.Count(result, `"status":"alert"`) != alerts || strings.Count(result, `"status":"sync_status"`) != sync {
			t.Fatalf("want %d alerts and %d sync notifications: %s", alerts, sync, result)
		}
		return result
	}

	baseline := snapshot(0, 2, true)
	first := queue(0)
	run(first, "alert")
	if notification := count(viewerToken, 1, 0); !strings.Contains(notification, baseline.String()) || !strings.Contains(notification, `"denominator":2`) {
		t.Fatalf("missing evidence identity: %s", notification)
	}
	if history := send("GET", route+"/checks", ownerToken, "", 200); !strings.Contains(history, `"delivered_count":1`) {
		t.Fatalf("delivery count missing from history: %s", history)
	}
	var emailJobs int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM river_job WHERE kind='workspace_monitor_email'
		AND args->>'workspace_id'=$1 AND args->>'check_id'=$2`, workspace.String(), first.String()).Scan(&emailJobs); err != nil || emailJobs != 1 {
		t.Fatalf("expected exactly one email job for the published notification: %d (%v)", emailJobs, err)
	}
	if history := send("GET", route+"/checks", ownerToken, "", 200); !strings.Contains(history, `"email_delivery":{"queued":1}`) {
		t.Fatalf("queued email missing from history: %s", history)
	}
	deepLink := inbox + "?notification_id=" + first.String()
	if data := send("GET", deepLink, viewerToken, "", 200); !strings.Contains(data, first.String()) {
		t.Fatalf("email link could not find the recipient's notification: %s", data)
	}
	if data := send("GET", deepLink, editorToken, "", 200); strings.Contains(data, first.String()) {
		t.Fatalf("email link disclosed the notification to another member: %s", data)
	}
	send("PUT", route+"/email", editorToken, `{"enabled":false}`, 403)
	send("PUT", route+"/email", ownerToken, `{"enabled":false}`, 204)
	send("POST", "/monitors", ownerToken, request, 200)
	count(editorToken, 0, 0)
	send("PUT", inbox+"/"+first.String()+"/read", editorToken, "", 404)
	send("PUT", inbox+"/"+first.String()+"/read", viewerToken, "", 204)
	if result := count(viewerToken, 1, 0); strings.Contains(result, `"read_at":null`) {
		t.Fatalf("read was not persisted: %s", result)
	}
	snapshot(1, 2, true)
	run(queue(1), "no_alert")
	snapshot(2, 0, false)
	run(queue(2), "sync_status")
	run(queue(3), "sync_status")
	if result := count(viewerToken, 1, 1); !strings.Contains(result, `"reason":"source_delayed"`) {
		t.Fatalf("source delay reason missing: %s", result)
	}
	snapshot(4, 2, true)
	run(queue(4), "no_alert")
	snapshot(5, 0, true)
	run(queue(5), "no_alert")
	snapshot(6, 2, true)
	run(queue(6), "alert")
	count(viewerToken, 2, 1)
	waiting := queue(7)
	send("PUT", "/monitor-checks/"+waiting.String()+"/cancel", ownerToken, "", 204)
	run(waiting, "cancelled")
	waiting = queue(8)
	send("PUT", route+"/state", ownerToken, `{"revision":1,"action":"pause"}`, 204)
	run(waiting, "cancelled")
	if err := sweep.Enqueue(ctx, workspace, monitor, start.AddDate(0, 0, 9)); err != nil {
		t.Fatal(err)
	}
	if history := send("GET", route+"/checks", ownerToken, "", 200); strings.Contains(history, `"status":"queued"`) {
		t.Fatalf("paused monitor queued another check: %s", history)
	}
	send("PUT", route+"/state", ownerToken, `{"revision":1,"action":"resume"}`, 409)
	send("PUT", route+"/state", ownerToken, `{"revision":2,"action":"resume"}`, 204)
	send("GET", route+"/checks", ownerToken, "", 200)

	exec(`INSERT INTO monitoring_rules(workspace_id,id,brand_id,product_id,kind,platform,term)
		VALUES ($1,gen_random_uuid(),$2,$3,'keyword','x','parfum')`, workspace, brand, product)
	importDay := func(day int, body string) {
		t.Helper()
		when := start.AddDate(0, 0, day)
		importID := id(`INSERT INTO social_csv_imports(workspace_id,platform,account,generation,digest,report,mode,confirmed_at)
			VALUES ($1,'x','monitor-fixture',1,$2,'{}','simulated',$3) RETURNING id`, workspace, fmt.Sprint(day), when.Add(-time.Hour))
		exec(`INSERT INTO social_csv_records(workspace_id,platform,account,generation,source_id,import_id,record)
			VALUES ($1,'x','monitor-fixture',1,$2,$3,jsonb_build_object('published_at',$4::text,'content_type','post','text',$5::text))`,
			workspace, fmt.Sprint(day), importID, when.Add(-24*time.Hour).Format(time.RFC3339), body)
	}
	for _, day := range []int{9, 10, 11, 12, 13} {
		importDay(day, "Parfum ini wangi.")
	}
	checker.Jobs = jobs
	exec(`INSERT INTO workspace_analysis_limits(workspace_id,monthly_capacity) VALUES ($1,2)`, workspace)
	assertQuota := func(used, reserved int) {
		t.Helper()
		var currentUsed, currentReserved int
		if err := pool.QueryRow(ctx, `SELECT u.used,u.reserved FROM workspace_analysis_usage u JOIN workspaces w ON w.id=u.workspace_id
			WHERE u.workspace_id=$1 AND u.month=date_trunc('month',now() AT TIME ZONE w.timezone)::date`, workspace).
			Scan(&currentUsed, &currentReserved); err != nil || currentUsed != used || currentReserved != reserved {
			t.Fatalf("quota is %d used / %d reserved; want %d / %d (%v)", currentUsed, currentReserved, used, reserved, err)
		}
	}
	waitSnapshot := func(check pgtype.UUID) pgtype.UUID {
		t.Helper()
		task := &river.Job[monitoring.CheckArgs]{Args: monitoring.CheckArgs{WorkspaceID: workspace, MonitorID: monitor, CheckID: check}}
		for range 2 {
			var waiting *river.JobSnoozeError
			if err := checker.Work(ctx, task); !errors.As(err, &waiting) {
				t.Fatalf("expected check to wait for snapshot: %v", err)
			}
		}
		return id(`SELECT generated_run_id FROM workspace_monitor_checks WHERE workspace_id=$1 AND id=$2`, workspace, check)
	}
	publish := func(pendingRun pgtype.UUID, expected string) {
		t.Helper()
		aggregator := analysis.Worker{Pool: pool}
		if err := aggregator.Work(ctx, &river.Job[analysis.Args]{Args: analysis.Args{WorkspaceID: workspace, RunID: pendingRun}}); err != nil {
			t.Fatal(err)
		}
		var status string
		if err := pool.QueryRow(ctx, `SELECT status FROM analysis_runs WHERE workspace_id=$1 AND id=$2`, workspace, pendingRun).
			Scan(&status); err != nil || status != expected {
			t.Fatalf("unexpected generated snapshot status %q, want %q (%v)", status, expected, err)
		}
	}
	generatedCheck := queue(9)
	generatedRun := waitSnapshot(generatedCheck)
	assertQuota(0, 1)
	if history := send("GET", route+"/checks", ownerToken, "", 200); !strings.Contains(history, `"snapshot_pending":true`) {
		t.Fatalf("pending snapshot missing in history: %s", history)
	}
	publish(generatedRun, "completed")
	run(generatedCheck, "no_alert")
	if bound := id(`SELECT run_id FROM workspace_monitor_checks WHERE workspace_id=$1 AND id=$2`, workspace, generatedCheck); bound != generatedRun {
		t.Fatal("scheduled check did not use its own completed snapshot")
	}
	assertQuota(1, 0)
	cancellable := queue(10)
	cancelledRun := waitSnapshot(cancellable)
	assertQuota(1, 1)
	send("PUT", "/monitor-checks/"+cancellable.String()+"/cancel", ownerToken, "", 204)
	assertQuota(1, 0)
	publish(cancelledRun, "cancelled")
	run(cancellable, "cancelled")
	exec(`UPDATE workspace_analysis_limits SET monthly_capacity=1 WHERE workspace_id=$1`, workspace)
	blocked := queue(11)
	run(blocked, "sync_status")
	assertQuota(1, 0)
	if history := send("GET", route+"/checks", ownerToken, "", 200); !strings.Contains(history, `"reason":"quota_exceeded"`) {
		t.Fatalf("quota outcome missing in history: %s", history)
	}
	exec(`UPDATE workspace_analysis_limits SET monthly_capacity=2 WHERE workspace_id=$1`, workspace)
	pauseCheck := queue(12)
	pauseRun := waitSnapshot(pauseCheck)
	send("PUT", route+"/state", ownerToken, `{"revision":3,"action":"pause"}`, 204)
	assertQuota(1, 0)
	publish(pauseRun, "cancelled")
	run(pauseCheck, "cancelled")
	send("PUT", route+"/state", ownerToken, `{"revision":4,"action":"resume"}`, 204)
	demotedCheck := queue(13)
	demotedRun := waitSnapshot(demotedCheck)
	exec(`UPDATE workspace_memberships SET role='editor' WHERE workspace_id=$1 AND user_id=$2`, workspace, owner)
	publish(demotedRun, "cancelled")
	assertQuota(1, 0)
	exec(`UPDATE workspace_memberships SET role='owner' WHERE workspace_id=$1 AND user_id=$2`, workspace, owner)
	run(demotedCheck, "cancelled")
	count(viewerToken, 2, 2)

	exec(`UPDATE social_csv_sources SET active=false WHERE workspace_id=$1`, workspace)
	if result := count(viewerToken, 0, 2); strings.Contains(result, baseline.String()) || !strings.Contains(result, "unavailable") {
		t.Fatalf("revoked evidence still accessible: %s", result)
	}
	exec(`UPDATE workspace_memberships SET revoked_at=now() WHERE workspace_id=$1 AND user_id=$2`, workspace, viewer)
	send(http.MethodGet, inbox, viewerToken, "", 404)
	exec(`UPDATE workspace_monitors SET next_at=(date_trunc('day',now() AT TIME ZONE 'UTC')-interval '1 day'+interval '2 hours')
		AT TIME ZONE 'UTC' WHERE workspace_id=$1 AND id=$2`, workspace, monitor)
	if err := sweep.Work(ctx, nil); err != nil {
		t.Fatal(err)
	}
	due := id(`SELECT id FROM workspace_monitor_checks WHERE workspace_id=$1 AND monitor_id=$2 AND status='queued'`, workspace, monitor)
	exec(`UPDATE workspace_memberships SET revoked_at=now() WHERE workspace_id=$1 AND user_id=$2`, workspace, owner)
	run(due, "unavailable")
}
