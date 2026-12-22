package identity

import (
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

	"nexora/internal/analysis"
	"nexora/internal/platform/platformdb"
)

func TestDecisionsPreserveBaselineAndExecutionHistory(t *testing.T) {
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
	db := platformdb.New(pool)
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
		return id(`INSERT INTO identity_users(issuer,subject,email,display_name)
			VALUES ('decision-test',gen_random_uuid()::text,'',$1) RETURNING id`, name)
	}
	owner, editor, viewer, other := user("Pemilik"), user("Petugas"), user("Viewer"), user("Outsider")
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2,$3,$4)", owner, editor, viewer, other)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Decision fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'owner'),($1,$3,'editor'),($1,$4,'viewer')`,
		workspace, owner, editor, viewer)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Luma') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,id,brand_id,name,category)
		VALUES ($1,gen_random_uuid(),$2,'Parfum Mini','Parfum') RETURNING id`, workspace, brand)
	variant := id(`INSERT INTO catalog_variants(workspace_id,id,product_id,name)
		VALUES ($1,gen_random_uuid(),$2,'Mini') RETURNING id`, workspace, product)
	store := id(`INSERT INTO store_connections(workspace_id,platform,name) VALUES ($1,'shopee','Toko A') RETURNING id`, workspace)
	listing := id(`INSERT INTO catalog_listings(workspace_id,id,product_id,store_id,variant_id,sku)
		VALUES ($1,gen_random_uuid(),$2,$3,$4,'MINI-A') RETURNING id`, workspace, product, store, variant)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-08','2026-01-14','Asia/Jakarta','completed','{"evidence_count":2}') RETURNING id`, workspace, owner)
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,authorized_by,active) VALUES ($1,'x','decision-test',$2,true)`, workspace, owner)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,happened_on,
		product_id,product_name,body,intelligence_labels)
		VALUES ($1,$2,'mention','x','decision-test',1,1,'m1','2026-01-10',$3,'Parfum Mini','Butuh mini untuk coba.',ARRAY['demand-mini']),
		       ($1,$2,'mention','x','decision-test',1,1,'m2','2026-01-11',$3,'Parfum Mini','Parfumnya wangi.',ARRAY[]::text[])`,
		workspace, run, product)
	exec(`INSERT INTO analysis_benchmark_catalog(workspace_id,run_id,kind,product_id,name,category,revision,brand_name)
		VALUES ($1,$2,'own',$3,'Parfum Mini','Parfum',1,'Luma')`, workspace, run, product)
	opportunity := id(`INSERT INTO analysis_opportunity_events(workspace_id,run_id,id,product_id,amount_ml,action,reason,filters,actor_id,effort)
		VALUES ($1,$2,gen_random_uuid(),$3,15,'save_candidate','Periksa minat.','{"platform":"x"}',$4,'low') RETURNING id`,
		workspace, run, product, editor)
	proof := &analysis.InsightEvidence{Kind: "mention", Product: product.String(), Aspect: "demand-mini", Platform: "x"}
	total := 2
	report := analysis.InsightReport{Version: "baseline-fixture-v1", Status: "ready",
		Run:         analysis.InsightRun{ID: run.String(), From: "2026-01-08", Through: "2026-01-14", Scope: "market", Timezone: "Asia/Jakarta", DatasetMode: "simulated"},
		Product:     analysis.InsightProduct{ID: product.String(), Name: "Parfum Mini"},
		Observation: "Ada permintaan eksplisit.", SuggestedTest: "Uji informasi ukuran pada listing.",
		Metrics: []analysis.InsightMetric{{Label: "Permintaan ukuran", Numerator: 1, Denominator: &total, Evidence: proof}}}
	insight := id(`INSERT INTO analysis_saved_insights(workspace_id,run_id,id,actor_id,template,configuration,result)
		VALUES ($1,$2,gen_random_uuid(),$3,'variant-opportunities','{}',$4) RETURNING id`, workspace, run, editor, report)

	token := func(user pgtype.UUID) string {
		t.Helper()
		value := randomToken()
		if err := db.CreateSession(ctx, platformdb.CreateSessionParams{UserID: user, TokenHash: digest(value), ExpiresAt: expiresIn(time.Hour)}); err != nil {
			t.Fatal(err)
		}
		return value
	}
	ownerToken, editorToken, viewerToken, otherToken := token(owner), token(editor), token(viewer), token(other)
	const origin = "http://localhost:5173"
	router := (&Handler{pool: pool, queries: db, origin: origin}).WorkspaceRoutes()
	path := "/" + workspace.String() + "/decisions"
	request := func(method, suffix, auth, input string, status int) []byte {
		t.Helper()
		req := httptest.NewRequest(method, path+suffix, strings.NewReader(input))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: auth})
		out := httptest.NewRecorder()
		router.ServeHTTP(out, req)
		if out.Code != status {
			t.Fatalf("%s %s got %d, want %d: %s", method, suffix, out.Code, status, out.Body)
		}
		return out.Body.Bytes()
	}
	decision := id("SELECT gen_random_uuid()")
	pathDecision := "/" + decision.String()
	proposal := fmt.Sprintf(`{"id":%q,"source_kind":"insight","source_id":%q,"metric_index":0,
		"title":"Uji judul listing","assignee_id":%q,"review_on":"2026-01-27"}`, decision.String(), insight.String(), editor.String())
	request(http.MethodGet, "/source?source_kind=insight&source_id="+insight.String(), viewerToken, "", 200)
	request(http.MethodPost, "", viewerToken, proposal, 403)
	request(http.MethodPost, "", otherToken, proposal, 404)
	first := request(http.MethodPost, "", editorToken, proposal, 200)
	var snapshot struct {
		Status    string
		Revision  int
		Baseline  decisionBaseline
		Execution *decisionExecution
		History   []struct {
			Action  string
			Details struct {
				Previous *decisionExecution `json:"previous_execution"`
			}
		}
	}
	if err := json.Unmarshal(first, &snapshot); err != nil || snapshot.Status != "proposed" || snapshot.Revision != 1 ||
		snapshot.Baseline.Version != "baseline-fixture-v1" || snapshot.Baseline.Metric.Numerator != 1 || len(snapshot.History) != 1 {
		t.Fatalf("invalid proposal: %s (%v)", first, err)
	}
	if replay := request(http.MethodPost, "", editorToken, proposal, 200); string(replay) != string(first) {
		t.Fatal("proposal retry changed the stored result")
	}
	request(http.MethodPost, "", editorToken, strings.Replace(proposal, "Uji judul listing", "Judul baru", 1), 409)
	exec(`UPDATE analysis_saved_insights SET result=result || '{"observation":"edited fixture"}' WHERE workspace_id=$1 AND id=$2`, workspace, insight)
	approve := `{"revision":1,"action":"approve"}`
	request(http.MethodPatch, pathDecision, editorToken, approve, 403)
	request(http.MethodPatch, pathDecision, ownerToken, approve, 200)
	request(http.MethodPatch, pathDecision, ownerToken, approve, 200)
	request(http.MethodPatch, pathDecision, ownerToken, `{"revision":2,"action":"postpone","review_on":"2026-01-30","reason":"Cek kemasan dulu."}`, 200)
	request(http.MethodPatch, pathDecision, ownerToken, `{"revision":3,"action":"resume"}`, 200)
	implementation := fmt.Sprintf(`{"revision":4,"action":"implement","listing_id":%q,
	    "effective_at":"2026-01-22T10:30:00+07:00","reference":"listing-change-001"}`, listing.String())
	request(http.MethodPatch, pathDecision, viewerToken, implementation, 403)
	request(http.MethodPatch, pathDecision, editorToken, strings.Replace(implementation, "2026-01-22", "2026-01-14", 1), 400)
	request(http.MethodPatch, pathDecision, editorToken, implementation, 200)
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,authorized_by,active)
		VALUES ($1,'x','decision-other',$2,true),($1,'x','decision-revoke',$2,true)`, workspace, owner)
	followUp := func(from, through, account string, positive bool) pgtype.UUID {
		t.Helper()
		next := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
			VALUES ($1,gen_random_uuid(),$2,'simulated','market',$3,$4,'Asia/Jakarta','completed','{"evidence_count":2}') RETURNING id`,
			workspace, owner, from, through)
		exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,happened_on,
			product_id,product_name,body,intelligence_labels)
			VALUES ($1,$2,'mention','x',$3,1,1,'follow-1',$4,$5,'Parfum Mini','Wangi.',ARRAY[]::text[]),
			       ($1,$2,'mention','x',$3,1,1,'follow-2',$4,$5,'Parfum Mini','Catatan.',
			        CASE WHEN $6 THEN ARRAY['demand-mini'] ELSE ARRAY[]::text[] END)`, workspace, next, account, from, product, positive)
		return next
	}
	partial := followUp("2026-01-22", "2026-01-28", "decision-test", false)
	changed := followUp("2026-01-23", "2026-01-29", "decision-other", false)
	matching := followUp("2026-01-23", "2026-01-29", "decision-test", false)
	endpoint := pathDecision + "/evaluations"
	evaluate := func(run pgtype.UUID, revision int) string {
		return fmt.Sprintf(`{"id":%q,"revision":%d,"run_id":%q}`, id("SELECT gen_random_uuid()").String(), revision, run.String())
	}
	requireJSON := func(data []byte, expected ...string) {
		t.Helper()
		for _, value := range expected {
			if !strings.Contains(string(data), value) {
				t.Fatalf("expected %s in %s", value, data)
			}
		}
	}
	request(http.MethodPost, endpoint, editorToken, evaluate(matching, 5), 403)
	requireJSON(request(http.MethodPost, endpoint, ownerToken, evaluate(partial, 5), 200), `"blocked"`, `"period"`)
	requireJSON(request(http.MethodPost, endpoint, ownerToken, evaluate(changed, 5), 200), `"blocked"`, `"coverage"`)
	validEvaluation := evaluate(matching, 5)
	firstEvaluation := request(http.MethodPost, endpoint, ownerToken, validEvaluation, 200)
	requireJSON(firstEvaluation, `"ready"`, `"numerator":0`, `"denominator":2`)
	if replay := request(http.MethodPost, endpoint, ownerToken, validEvaluation, 200); string(replay) != string(firstEvaluation) {
		t.Fatalf("evaluation retry changed the result: %s", replay)
	}
	requireJSON(request(http.MethodGet, endpoint, viewerToken, "", 200), `"ready"`, matching.String(), `"numerator":0`)
	exec("UPDATE catalog_listings SET archived_at=now(),revision=revision+1 WHERE workspace_id=$1 AND id=$2", workspace, listing)
	correction := fmt.Sprintf(`{"revision":5,"action":"correct","listing_id":%q,
	    "effective_at":"2026-01-24T00:00:00+07:00","reference":"listing-change-001","reason":"Cocokkan log publikasi."}`, listing.String())
	request(http.MethodPatch, pathDecision, editorToken, correction, 200)
	request(http.MethodPatch, pathDecision, editorToken, implementation, 409)
	request(http.MethodPost, endpoint, ownerToken, validEvaluation, 409)
	requireJSON(request(http.MethodGet, endpoint, viewerToken, "", 200), `"stale"`)
	requireJSON(request(http.MethodPost, endpoint, ownerToken, evaluate(matching, 6), 200), `"blocked"`, `"period"`)
	correctedRun := followUp("2026-01-24", "2026-01-30", "decision-test", true)
	exec(`UPDATE analysis_runs SET inputs=inputs || '{"evidence_count":3}' WHERE workspace_id=$1 AND id=$2`, workspace, correctedRun)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,happened_on)
		VALUES ($1,$2,'mention','x','decision-revoke',1,1,'unrelated','2026-01-24')`, workspace, correctedRun)
	requireJSON(request(http.MethodPost, endpoint, ownerToken, evaluate(correctedRun, 6), 200), `"ready"`, `"numerator":1`)
	exec("UPDATE social_csv_sources SET active=false WHERE workspace_id=$1 AND account='decision-revoke'", workspace)
	requireJSON(request(http.MethodGet, endpoint, viewerToken, "", 200), `"unavailable"`)
	request(http.MethodPost, endpoint, ownerToken, evaluate(correctedRun, 6), 404)

	reopened := request(http.MethodGet, pathDecision, viewerToken, "", 200)
	if err := json.Unmarshal(reopened, &snapshot); err != nil || snapshot.Status != "implemented" || snapshot.Revision != 6 ||
		snapshot.Execution == nil || snapshot.Execution.FirstFullDate != "2026-01-24" ||
		snapshot.Execution.Listing.SKU != "MINI-A" || snapshot.Baseline.Observation != "Ada permintaan eksplisit." ||
		len(snapshot.History) != 6 || snapshot.History[0].Details.Previous == nil ||
		snapshot.History[0].Details.Previous.EffectiveAt.Equal(snapshot.Execution.EffectiveAt) ||
		snapshot.History[0].Details.Previous.FirstFullDate != "2026-01-23" {
		t.Fatalf("baseline, correction or first full day lost: %s (%v)", reopened, err)
	}

	oppDecision := id("SELECT gen_random_uuid()")
	oppProposal := fmt.Sprintf(`{"id":%q,"source_kind":"opportunity","source_id":%q,"run_id":%q,
	  "metric_index":0,"title":"Uji 15 ml","assignee_id":%q,"review_on":"2026-01-28"}`, oppDecision, opportunity, run, editor)
	created := request(http.MethodPost, "", editorToken, oppProposal, 200)
	if err := json.Unmarshal(created, &snapshot); err != nil || snapshot.Baseline.Metric.Numerator != 1 ||
		snapshot.Baseline.Metric.Denominator == nil || *snapshot.Baseline.Metric.Denominator != 2 ||
		snapshot.Baseline.Metric.Evidence == nil || snapshot.Baseline.Metric.Evidence.Platform != "x" {
		t.Fatalf("opportunity baseline did not preserve the evidence count or filter: %s (%v)", created, err)
	}
	request(http.MethodPatch, "/"+oppDecision.String(), ownerToken, `{"revision":1,"action":"cancel","reason":"Tidak masuk jadwal."}`, 200)

	exec("UPDATE social_csv_sources SET active=false WHERE workspace_id=$1", workspace)
	request(http.MethodGet, pathDecision, viewerToken, "", 404)
	request(http.MethodPatch, pathDecision, ownerToken, correction, 404)
	list := request(http.MethodGet, "", viewerToken, "", 200)
	if strings.Contains(string(list), "Uji judul") || !strings.Contains(string(list), decision.String()) {
		t.Fatalf("revoked source should have visible status only: %s", list)
	}
}
