package identity

import (
	"encoding/csv"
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

	"nexora/internal/platform/platformdb"
	"nexora/internal/reporting"
)

func TestStoreReportSnapshotAndExportPermissions(t *testing.T) {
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
	id := func(sql string, args ...any) pgtype.UUID {
		t.Helper()
		var value pgtype.UUID
		if err := pool.QueryRow(ctx, sql, args...).Scan(&value); err != nil {
			t.Fatal(err)
		}
		return value
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	user := func(name string) pgtype.UUID {
		t.Helper()
		return id(`INSERT INTO identity_users(issuer,subject,email,display_name)
			VALUES ('report-fixture',gen_random_uuid()::text,'',$1) RETURNING id`, name)
	}
	owner, editor, viewer := user("Owner"), user("Editor"), user("Viewer")
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2,$3)", owner, editor, viewer)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Reports fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role)
		VALUES ($1,$2,'owner'),($1,$3,'editor'),($1,$4,'viewer')`, workspace, owner, editor, viewer)

	store := id(`INSERT INTO store_connections(workspace_id,platform,name) VALUES ($1,'shopee','Toko A') RETURNING id`, workspace)
	other := id(`INSERT INTO store_connections(workspace_id,platform,name) VALUES ($1,'tiktok_shop','Toko B') RETURNING id`, workspace)
	product := id("SELECT gen_random_uuid()")
	unrelated := id("SELECT gen_random_uuid()")
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','business','2026-01-06','2026-01-12','Asia/Jakarta','completed','{"evidence_count":8}') RETURNING id`, workspace, owner)
	exec(`INSERT INTO sales_csv_sources(workspace_id,store_id,authorized_by,active) VALUES ($1,$2,$4,true),($1,$3,$4,true)`,
		workspace, store, other, owner)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by)
		VALUES ($1,'report-reviews','shopee','fixture',$2)`, workspace, owner)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		SELECT $1,'report-reviews',1,'reviews',n::text,'2026-01-07','{"hidden":false}'::jsonb FROM generate_series(1,4) n`, workspace)
	const storeName = "+ Toko, “A”"
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,
		happened_on,store_id,store_name,product_id,product_name,units,rating)
		VALUES ($1,$2,'sale','shopee','csv',1,1,'sale-1','2026-01-08',$3,$7,$5,'Serum',62,NULL),
		       ($1,$2,'sale','shopee','csv',1,1,'sale-2','2026-01-05',$3,$7,$5,'Serum',999,NULL),
		       ($1,$2,'sale','shopee','csv',1,1,'sale-3','2026-01-08',$3,$7,$6,'Other',10,NULL),
		       ($1,$2,'sale','tiktok_shop','csv',1,1,'sale-4','2026-01-08',$4,'Toko B',$5,'Serum',45,NULL),
		       ($1,$2,'review','shopee','report-reviews',1,1,'1','2026-01-08',$3,$7,$5,'Serum',NULL,5),
		       ($1,$2,'review','shopee','report-reviews',1,1,'2','2026-01-08',$3,$7,$5,'Serum',NULL,3),
		       ($1,$2,'review','shopee','report-reviews',1,1,'3','2026-01-08',$3,$7,$5,'Serum',NULL,1),
		       ($1,$2,'review','shopee','report-reviews',1,1,'4','2026-01-08',$3,$7,$5,'Serum',NULL,NULL)`,
		workspace, run, store, other, product, unrelated, storeName)

	db := platformdb.New(pool)
	jobs, err := river.NewClient(riverpgxv5.New(pool), &river.Config{})
	if err != nil {
		t.Fatal(err)
	}
	token := func(user pgtype.UUID) string {
		t.Helper()
		value := randomToken()
		if err := db.CreateSession(ctx, platformdb.CreateSessionParams{UserID: user, TokenHash: digest(value), ExpiresAt: expiresIn(time.Hour)}); err != nil {
			t.Fatal(err)
		}
		return value
	}
	ownerToken, editorToken, viewerToken := token(owner), token(editor), token(viewer)
	const origin = "http://localhost:5173"
	router := (&Handler{pool: pool, queries: db, jobs: jobs, origin: origin}).WorkspaceRoutes()
	send := func(method, path, auth, body string, status int) string {
		t.Helper()
		req := httptest.NewRequest(method, "/"+workspace.String()+path, strings.NewReader(body))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: auth})
		out := httptest.NewRecorder()
		router.ServeHTTP(out, req)
		if out.Code != status {
			t.Fatalf("%s %s got %d, want %d: %s", method, path, out.Code, status, out.Body)
		}
		return out.Body.String()
	}
	comparison := "/reports/store-comparison?run_id=" + run.String() + "&product_id=" + product.String()
	report := send("GET", comparison, viewerToken, "", 200)
	for _, part := range []string{`"units":62`, `"units":45`, `"rated_reviews":3`, `"average_rating":3.0`, `"negative":1`, `"reviews":4`, `"average_rating":null`} {
		if !strings.Contains(report, part) {
			t.Fatalf("missing %s in %s", part, report)
		}
	}
	send("GET", comparison+"&store_id="+id("SELECT gen_random_uuid()").String(), ownerToken, "", 400)
	filter := fmt.Sprintf(`"run_id":%q,"store_id":%q,"product_id":%q`, run.String(), store.String(), product.String())
	view := id("SELECT gen_random_uuid()").String()
	viewBody := fmt.Sprintf(`{"id":%q,"name":"Laporan toko A",%s}`, view, filter)
	send("POST", "/reports/views", viewerToken, viewBody, 403)
	send("POST", "/reports/views", editorToken, viewBody, 200)
	send("POST", "/reports/views", editorToken, viewBody, 200)
	if result := send("GET", "/reports/views", editorToken, "", 200); !strings.Contains(result, "Laporan toko A") {
		t.Fatalf("saved view missing: %s", result)
	}
	if result := send("GET", "/reports/views", ownerToken, "", 200); strings.Contains(result, view) {
		t.Fatalf("personal view leaked: %s", result)
	}

	grantPath := "/reports/export-permissions/" + editor.String()
	requestExport := func(who string, expected int) (string, string) {
		t.Helper()
		export := id("SELECT gen_random_uuid()").String()
		body := fmt.Sprintf(`{"id":%q,%s}`, export, filter)
		return body, send("POST", "/exports", who, body, expected)
	}
	requestExport(viewerToken, 403)
	requestExport(editorToken, 403)
	send("PUT", grantPath, editorToken, `{"allowed":true}`, 403)
	send("PUT", grantPath, ownerToken, `{"allowed":true}`, 204)
	body, queued := requestExport(editorToken, 202)
	if repeat := send("POST", "/exports", editorToken, body, 202); repeat != queued {
		t.Fatalf("duplicate export returned a different job: %s vs %s", queued, repeat)
	}
	process := func(accepted string) string {
		t.Helper()
		var jobRef struct {
			ID  string
			Job int64 `json:"job_id"`
		}
		if err := json.Unmarshal([]byte(accepted), &jobRef); err != nil {
			t.Fatal(err)
		}
		job, err := jobs.JobGet(ctx, jobRef.Job)
		if err != nil {
			t.Fatal(err)
		}
		var args reporting.ExportArgs
		if err := json.Unmarshal(job.EncodedArgs, &args); err != nil {
			t.Fatal(err)
		}
		worker := reporting.ExportWorker{Pool: pool}
		task := &river.Job[reporting.ExportArgs]{JobRow: job, Args: args}
		for range 2 {
			if err := worker.Work(ctx, task); err != nil {
				t.Fatal(err)
			}
		}
		return "/exports/" + jobRef.ID
	}
	exportPath := process(queued)
	send("GET", exportPath+"/csv", ownerToken, "", 404)
	result := send("GET", exportPath+"/csv", editorToken, "", 200)
	rows, err := csv.NewReader(strings.NewReader(strings.TrimPrefix(result, "\uFEFF"))).ReadAll()
	if err != nil || len(rows) != 2 || rows[1][0] != run.String() || rows[1][9] != "'"+storeName ||
		strings.Join(rows[1][11:], ",") != "62,3.0,4,3,1,1,1" {
		t.Fatalf("unexpected CSV: %q (%v)", result, err)
	}
	_, waiting := requestExport(editorToken, 202)
	send("PUT", grantPath, ownerToken, `{"allowed":false}`, 204)
	send("GET", exportPath+"/csv", editorToken, "", 403)
	stopped := process(waiting)
	send("PUT", grantPath, ownerToken, `{"allowed":true}`, 204)
	send("GET", stopped+"/csv", editorToken, "", 403)
	_, ownerExport := requestExport(ownerToken, 202)
	ownerPath := process(ownerExport)
	exec(`UPDATE sales_csv_sources SET active=false WHERE workspace_id=$1 AND store_id=$2`, workspace, store)
	send("GET", comparison, viewerToken, "", 404)
	send("GET", ownerPath+"/csv", ownerToken, "", 404)
	if result := send("GET", ownerPath, ownerToken, "", 200); !strings.Contains(result, "unavailable") {
		t.Fatalf("revoked snapshot retained export state: %s", result)
	}
	if result := send("GET", "/reports/views", editorToken, "", 200); strings.Contains(result, "Laporan toko A") || !strings.Contains(result, `"accessible":false`) {
		t.Fatalf("revoked snapshot exposed saved view: %s", result)
	}
	send("DELETE", "/reports/views/"+view, editorToken, "", 204)
}
