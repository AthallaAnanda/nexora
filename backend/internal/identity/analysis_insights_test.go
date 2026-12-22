package identity

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"

	"nexora/internal/analysis"
	"nexora/internal/platform/platformdb"
)

func TestInsightTemplatesSaveAndReopenEvidenceScopedReports(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires migrated PostgreSQL")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	q := platformdb.New(pool)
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
	actor := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('insight-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	defer exec("DELETE FROM identity_users WHERE id=$1", actor)
	viewer := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('insight-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	defer exec("DELETE FROM identity_users WHERE id=$1", viewer)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Insight fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'editor'),($1,$3,'viewer')`, workspace, actor, viewer)
	product := id("SELECT gen_random_uuid()")
	peer := id("SELECT gen_random_uuid()")
	foreign := id("SELECT gen_random_uuid()")
	store := id("SELECT gen_random_uuid()")
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','combined','2026-01-08','2026-01-14','Asia/Jakarta','completed',
			'{"evidence_count":7,"voice_version":"id-aspects-v1","intelligence_version":"id-needs-v1"}') RETURNING id`, workspace, actor)
	exec(`INSERT INTO analysis_benchmark_catalog (workspace_id,run_id,kind,product_id,name,category,revision,brand_name,default_peer_id,default_status)
		VALUES ($1,$2,'own',$3,'Parfum Mini','Parfum',1,'Luma',$4,'active'),($1,$2,'peer',$4,'Parfum Pembanding','Parfum',2,'Rival',NULL,NULL)`,
		workspace, run, product, peer)
	exec(`INSERT INTO social_csv_sources (workspace_id,platform,account,active,authorized_by) VALUES ($1,'tiktok','fixture-a',true,$2)`, workspace, actor)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,synced_at)
		VALUES ($1,'reviews-a','shopee','reviews-binding',$2,now())`, workspace, actor)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		VALUES ($1,'reviews-a',1,'reviews','r1',now(),'{"hidden":false}'),($1,'reviews-a',1,'reviews','r2',now(),'{"hidden":false}')`, workspace)
	exec(`INSERT INTO analysis_evidence (workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,
		reference,happened_on,product_id,product_name,body,voice_aspects,intelligence_labels,benchmark_competitor_product_id,benchmark_has_competitor_target,store_id,store_name)
		VALUES
		($1,$2,'mention','tiktok','fixture-a',1,1,'m1','2026-01-10',$3,'Parfum Mini','Butuh mini, tutup bocor.',
		 ARRAY['packaging-leak'],ARRAY['demand-mini'],NULL,false,NULL,NULL),
		($1,$2,'mention','tiktok','fixture-a',1,1,'m2','2026-01-11',$3,'Parfum Mini','Parfum ini wangi.',
		 ARRAY[]::text[],ARRAY[]::text[],NULL,false,NULL,NULL),
		($1,$2,'mention','tiktok','fixture-a',1,1,'m3','2026-01-05',$3,'Parfum Mini','Sampel periode lalu.',
		 ARRAY['packaging-leak'],ARRAY['demand-mini'],NULL,false,NULL,NULL),
		($1,$2,'mention','tiktok','fixture-a',1,1,'m4','2026-01-11',NULL,NULL,'Tutup pembanding bocor.',
		 ARRAY['packaging-leak'],ARRAY[]::text[],$4,true,NULL,NULL),
		($1,$2,'mention','tiktok','fixture-a',1,1,'m5','2026-01-11',$3,'Parfum Mini','Ambigu dua produk.',
		 ARRAY['packaging-leak'],ARRAY[]::text[],NULL,true,NULL,NULL),
		($1,$2,'review','shopee','reviews-a',1,1,'r1','2026-01-11',$3,'Parfum Mini','Ukurannya pas.',
		 ARRAY[]::text[],ARRAY['size-rated','size-positive'],NULL,false,$5,'Toko A'),
		($1,$2,'review','shopee','reviews-a',1,1,'r2','2026-01-11',$3,'Parfum Mini','Ukurannya terlalu kecil.',
		 ARRAY[]::text[],ARRAY['size-rated','size-negative'],NULL,false,$5,'Toko A')`, workspace, run, product, peer, store)
	token := func(user pgtype.UUID) string {
		t.Helper()
		value := randomToken()
		if err := q.CreateSession(ctx, platformdb.CreateSessionParams{UserID: user, TokenHash: digest(value), ExpiresAt: expiresIn(time.Hour)}); err != nil {
			t.Fatal(err)
		}
		return value
	}
	editorToken, viewerToken := token(actor), token(viewer)
	const origin = "http://127.0.0.1:5173"
	jobs, err := river.NewClient(riverpgxv5.New(pool), &river.Config{})
	if err != nil {
		t.Fatal(err)
	}
	router := (&Handler{pool: pool, queries: q, origin: origin, jobs: jobs,
		classifier: analysis.NewClassifier("fixture-key", "fixture-model")}).WorkspaceRoutes()
	defer exec(`DELETE FROM river_job WHERE kind=$1 AND args->>'run_id'=$2`, analysis.ClassificationQueue, run.String())
	request := func(method, path, auth, body string, expected int) []byte {
		t.Helper()
		req := httptest.NewRequest(method, "/"+workspace.String()+path, strings.NewReader(body))
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: auth})
		req.Header.Set("Origin", origin)
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != expected {
			t.Fatalf("%s %s returned %d: %s", method, path, res.Code, res.Body)
		}
		return res.Body.Bytes()
	}
	runPath := "/analysis-runs/" + run.String()
	base := runPath + "/insights"
	var scope analysis.InsightContext
	if err := json.Unmarshal(request("GET", base, viewerToken, "", 200), &scope); err != nil ||
		len(scope.Products) != 1 || len(scope.Competitors) != 1 || len(scope.Stores) != 1 || scope.Run.From != "2026-01-08" {
		t.Fatalf("unexpected insight context: %+v (%v)", scope, err)
	}
	preview := func(template, extra string) analysis.InsightReport {
		t.Helper()
		var report analysis.InsightReport
		path := base + "?template=" + template + "&product=" + product.String() + extra
		if err := json.Unmarshal(request("GET", path, editorToken, "", 200), &report); err != nil {
			t.Fatal(err)
		}
		return report
	}
	assertMetric := func(metric analysis.InsightMetric, wantCount, wantSample int) {
		t.Helper()
		if metric.Numerator != wantCount || metric.Denominator == nil || *metric.Denominator != wantSample ||
			metric.Evidence == nil || metric.SampleEvidence == nil {
			t.Fatalf("unexpected insight metric: %+v", metric)
		}
		for _, row := range []struct {
			scope analysis.InsightEvidence
			count int
		}{{*metric.Evidence, wantCount}, {*metric.SampleEvidence, wantSample}} {
			p := row.scope
			params := url.Values{"kind": {p.Kind}, "product": {p.Product}, "store": {p.Store}, "aspect": {p.Aspect}, "platform": {p.Platform}}
			if p.Own {
				params.Set("benchmark_own", "true")
			}
			var proof struct{ Total int }
			if err := json.Unmarshal(request("GET", runPath+"/evidence?"+params.Encode(), editorToken, "", 200), &proof); err != nil || proof.Total != row.count {
				t.Fatalf("metric and evidence differ: %+v, want %+v (%v)", proof, row, err)
			}
		}
	}
	complaints := preview("product-complaints", "&kind=mention&platform=tiktok")
	assertMetric(complaints.Metrics[0], 1, 2)
	review := preview("product-complaints", "&kind=review&store="+store.String())
	assertMetric(review.Metrics[1], 1, 2)
	variant := preview("variant-opportunities", "&platform=tiktok")
	assertMetric(variant.Metrics[0], 1, 3)
	assertMetric(variant.Metrics[1], 1, 2)
	compare := preview("competitor-comparison", "&platform=tiktok")
	if compare.Status != "ready" || compare.Competitor == nil || compare.Competitor.ID != peer.String() ||
		len(compare.Metrics) != 4 || compare.Metrics[0].Numerator != 2 || compare.Metrics[2].Numerator != 1 {
		t.Fatalf("comparison did not preserve its snapshot default or coverage: %+v", compare)
	}
	ask := func(question, storeID, previous string, status int) []byte {
		t.Helper()
		body := `{"question":"` + question + `","configuration":{"template":"product-complaints","product":"` +
			product.String() + `","kind":"review","store":"` + storeID + `"}` + previous + `}`
		return request("POST", runPath+"/ask", viewerToken, body, status)
	}
	var answer analysis.AskAnswer
	if err := json.Unmarshal(ask("Kenapa ukuran?", store.String(), "", 200), &answer); err != nil ||
		answer.ProviderStatus != "not_configured" || answer.Focus.Topic != "size" ||
		len(answer.Report.Metrics) != 1 || answer.Report.Configuration.Store != store.String() {
		t.Fatalf("unexpected viewer answer: %+v (%v)", answer, err)
	}
	assertMetric(answer.Report.Metrics[0], 1, 2)
	if err := json.Unmarshal(ask("Buka bukti yang tadi.", store.String(), `,"previous":{"section":"hypothesis","topic":"size"}`, 200), &answer); err != nil ||
		answer.Focus != (analysis.AskFocus{Section: "evidence", Topic: "size"}) {
		t.Fatalf("scoped follow-up was lost: %+v (%v)", answer, err)
	}
	ask("Buka bukti ukuran.", foreign.String(), "", 400)
	request("GET", base+"?template=variant-opportunities&product="+foreign.String(), editorToken, "", 400)
	request("GET", base+"?template=product-complaints&kind=mention&store="+store.String()+"&product="+product.String(), editorToken, "", 400)
	savedID := id("SELECT gen_random_uuid()").String()
	body := `{"id":"` + savedID + `"}`
	savePath := base + "?template=product-complaints&kind=mention&platform=tiktok&product=" + product.String()
	request("POST", savePath, viewerToken, body, 403)
	first := request("POST", savePath, editorToken, body, 200)
	if retry := request("POST", savePath, editorToken, body, 200); string(retry) != string(first) {
		t.Fatal("retry returned a different saved result")
	}
	request("POST", base+"?template=variant-opportunities&product="+product.String(), editorToken, body, 409)
	if reopened := request("GET", "/saved-insights/"+savedID, viewerToken, "", 200); string(reopened) != string(first) {
		t.Fatal("saved result differs after reopening")
	}
	classification := runPath + "/classification"
	initial := request("GET", classification, viewerToken, "", 200)
	var pending struct {
		Enabled bool
		Job     *json.RawMessage
	}
	if err := json.Unmarshal(initial, &pending); err != nil || !pending.Enabled || pending.Job != nil {
		t.Fatalf("unexpected initial classification: %s (%v)", initial, err)
	}
	start := `{"acknowledge":true,"execution":0}`
	request("POST", classification, viewerToken, start, 403)
	request("POST", classification, editorToken, start, 403)
	exec("UPDATE workspace_memberships SET role='owner' WHERE workspace_id=$1 AND user_id=$2", workspace, actor)
	request("POST", classification, editorToken, `{"acknowledge":false,"execution":0}`, 400)
	request("POST", classification, editorToken, start, 202)
	request("POST", classification, editorToken, start, 202)
	exec(`INSERT INTO analysis_classification_labels(workspace_id,run_id,evidence_id,sentiment,topics,aspects,needs)
		SELECT workspace_id,run_id,id,'negative',ARRAY['packaging'],ARRAY['leak'],ARRAY['mini'] FROM analysis_evidence
		WHERE workspace_id=$1 AND run_id=$2 AND reference='m1'`, workspace, run)
	proof := func(aspect string) int {
		t.Helper()
		var result struct{ Total int }
		if err := json.Unmarshal(request("GET", runPath+"/evidence?aspect="+aspect, viewerToken, "", 200), &result); err != nil {
			t.Fatal(err)
		}
		return result.Total
	}
	if got := proof("model-sentiment-negative"); got != 0 {
		t.Fatalf("queued job exposed partial results: %d", got)
	}
	exec(`UPDATE analysis_classification_jobs SET status='failed',processed=1,failure_code='provider_unavailable'
		WHERE workspace_id=$1 AND run_id=$2`, workspace, run)
	assertMetric(complaints.Metrics[0], 1, 2)
	request("POST", classification, editorToken, `{"acknowledge":true,"execution":1}`, 202)
	var jobCount int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM river_job WHERE kind=$1 AND args->>'run_id'=$2`,
		analysis.ClassificationQueue, run.String()).Scan(&jobCount); err != nil || jobCount != 2 {
		t.Fatalf("expected two jobs total, got %d (%v)", jobCount, err)
	}
	exec(`UPDATE analysis_classification_jobs SET status='completed',processed=eligible,finished_at=now()
		WHERE workspace_id=$1 AND run_id=$2`, workspace, run)
	var classified struct {
		Job struct {
			Model, Status                   string
			Candidates, Eligible, Execution int
		}
		Counts []struct {
			Dimension, Label string
			Records          int
		}
	}
	raw := request("GET", classification, viewerToken, "", 200)
	if err := json.Unmarshal(raw, &classified); err != nil || classified.Job.Model != "fixture-model" ||
		classified.Job.Status != "completed" || classified.Job.Candidates != 6 || classified.Job.Eligible != 6 ||
		classified.Job.Execution != 2 || len(classified.Counts) != 4 {
		t.Fatalf("unexpected classification: %s (%v)", raw, err)
	}
	for _, count := range classified.Counts {
		if got := proof("model-" + count.Dimension + "-" + count.Label); got != count.Records || got != 1 {
			t.Fatalf("model tally and evidence differ: %+v vs %d", count, got)
		}
	}
	exec("UPDATE social_csv_sources SET active=false WHERE workspace_id=$1 AND account='fixture-a'", workspace)
	ask("Buka bukti yang tadi.", store.String(), "", 404)
	request("GET", classification, viewerToken, "", 404)
	request("GET", runPath+"/evidence?aspect=model-topic-packaging", viewerToken, "", 404)
	request("GET", "/saved-insights/"+savedID, viewerToken, "", 404)
	request("GET", savePath, editorToken, "", 404)
	list := request("GET", "/saved-insights", viewerToken, "", 200)
	var directory struct {
		Items []struct {
			Accessible bool
			Product    *string
		}
	}
	if err := json.Unmarshal(list, &directory); err != nil || len(directory.Items) != 1 ||
		directory.Items[0].Accessible || directory.Items[0].Product != nil {
		t.Fatalf("list should retain status without exposing the result: %s", list)
	}
}
