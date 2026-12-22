package identity

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"

	"nexora/internal/discovery"
	"nexora/internal/platform/platformdb"
)

type fixtureDiscoveryEmbedder struct {
	calls     int
	fail      bool
	lastInput string
}

func (e *fixtureDiscoveryEmbedder) Model() string { return "fixture-embedding" }

func (e *fixtureDiscoveryEmbedder) EmbedQuery(_ context.Context, _, input string) ([]float32, error) {
	e.calls++
	e.lastInput = input
	if e.fail {
		return nil, errors.New("provider unavailable")
	}
	vector := make([]float32, discovery.EmbeddingDimensions)
	vector[0] = 1
	return vector, nil
}

func TestDiscoverySearchRespectsSnapshotAndIntent(t *testing.T) {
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
		var id pgtype.UUID
		if err := pool.QueryRow(ctx, sql, args...).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	member := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('discovery-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	outsider := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('discovery-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2)", member, outsider)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Discovery fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)

	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'viewer')`, workspace, member)
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,active,authorized_by)
		VALUES ($1,'x','discovery-fixture',true,$2)`, workspace, member)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-01','2026-01-14','Asia/Jakarta','completed','{"evidence_count":10}') RETURNING id`, workspace, member)
	product := id("SELECT gen_random_uuid()")
	store := id(`INSERT INTO store_connections(workspace_id,platform,name) VALUES ($1,'shopee','Toko A') RETURNING id`, workspace)
	exec(`INSERT INTO analysis_opportunity_stores(workspace_id,run_id,store_id,store_name,platform,status)
		VALUES ($1,$2,$3,'Toko A','shopee','manual')`, workspace, run, store)
	exec(`INSERT INTO analysis_opportunity_listings
		(workspace_id,run_id,store_id,listing_id,product_id,variant_name,variant_revision,sku,listing_revision)
		VALUES ($1,$2,$3,gen_random_uuid(),$4,'Mini 15 ml',1,'SUN-MINI',1)`, workspace, run, store, product)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,
		source_revision,reference,happened_on,product_id,product_name,body)
		SELECT $1,$2,'mention','x','discovery-fixture',1,1,reference,happened_on::date,$3,'Tabir Surya',body
		FROM (VALUES
			('purchase','2026-01-13','Spill link ukuran kecil dong'),
			('consideration','2026-01-12','Lagi nyari sunscreen mini'),
			('service','2026-01-13','Udah CO tapi blm dikirim'),
			('done','2026-01-13','Udah dapet sunscreen mini'),
			('giveaway','2026-01-13','Give away sunscreen mini, spill link'),
			('negated','2026-01-13','Gak mau beli sunscreen mini'),
			('not-a-token','2026-01-13','Spill link minimarket'),
			('last-week','2026-01-05','Spill link sunscreen mini'),
			('before-run','2025-12-30','Spill link sunscreen mini'),
			('semantic-only','2026-01-13','Link dong, pengin produk yang gampang masuk pouch.')
		) fixture(reference,happened_on,body)`, workspace, run, product)
	token := func(user pgtype.UUID) string {
		t.Helper()
		value := randomToken()
		if err := db.CreateSession(ctx, platformdb.CreateSessionParams{
			UserID: user, TokenHash: digest(value), ExpiresAt: expiresIn(time.Hour),
		}); err != nil {
			t.Fatal(err)
		}
		return value
	}
	memberToken, outsiderToken := token(member), token(outsider)
	const origin = "http://localhost:5173"
	embedder := &fixtureDiscoveryEmbedder{}
	jobs, err := river.NewClient(riverpgxv5.New(pool), &river.Config{})
	if err != nil {
		t.Fatal(err)
	}
	defer exec("DELETE FROM river_job WHERE kind=$1 AND args->>'run_id'=$2", discovery.EmbeddingQueue, run.String())
	router := (&Handler{pool: pool, queries: db, origin: origin, embedder: embedder, jobs: jobs}).WorkspaceRoutes()
	type discoveryRecord struct {
		ID                     int64
		Reference, Intent, Cue string
		IntentRevision         int    `json:"intent_revision"`
		ReviewReason           string `json:"review_reason"`
		MatchedBy              string `json:"matched_by"`
		QuoteMatch             bool   `json:"quote_match"`
		Candidates             []struct{ SKU string }
	}
	type reply struct {
		Filters        discovery.Filters
		Method         string
		SemanticStatus string `json:"semantic_status"`
		Result         struct {
			Total   int
			Records []discoveryRecord
		}
	}
	requestForRun := func(target pgtype.UUID, query url.Values, token string, status int) reply {
		t.Helper()
		httpRequest := httptest.NewRequest(http.MethodGet, "/"+workspace.String()+"/analysis-runs/"+target.String()+
			"/discovery?"+query.Encode(), nil)
		httpRequest.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		result := httptest.NewRecorder()
		router.ServeHTTP(result, httpRequest)
		if result.Code != status {
			t.Fatalf("search %v returned %d, expected %d: %s", query, result.Code, status, result.Body)
		}
		var response reply
		if err := json.Unmarshal(result.Body.Bytes(), &response); err != nil {
			t.Fatal(err)
		}
		return response
	}
	request := func(query url.Values, token string, status int) reply {
		t.Helper()
		return requestForRun(run, query, token, status)
	}

	q := url.Values{"q": {"sunscreen mini minggu ini kecuali giveaway"}}
	response := request(q, memberToken, http.StatusOK)
	if response.Method != discovery.MethodVersion || response.Filters.Terms != "sunscreen mini" ||
		response.Filters.Exclude != "giveaway" || response.Filters.From != "2026-01-12" || response.Filters.Through != "2026-01-14" ||
		response.Result.Total != 2 || len(response.Result.Records) != 2 {
		t.Fatalf("unexpected interpretation or hits: %+v", response)
	}
	top := response.Result.Records[0]
	if top.Reference != "purchase" || top.Intent != "purchase" || top.Cue != "spill link" || top.QuoteMatch ||
		len(top.Candidates) != 1 || top.Candidates[0].SKU != "SUN-MINI" {
		t.Fatalf("missing alias match or SKU: %+v", top)
	}
	q.Set("matching", "hybrid")
	if fallback := request(q, memberToken, http.StatusOK); fallback.Result.Total != 2 ||
		fallback.SemanticStatus != "index_unavailable" || embedder.calls != 0 {
		t.Fatalf("unindexed query should not call the provider: %+v", fallback)
	}
	indexPath := "/" + workspace.String() + "/analysis-runs/" + run.String() + "/discovery/index"
	indexRequest := func(method, data string, status int) string {
		t.Helper()
		req := httptest.NewRequest(method, indexPath, strings.NewReader(data))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: memberToken})
		out := httptest.NewRecorder()
		router.ServeHTTP(out, req)
		if out.Code != status {
			t.Fatalf("index %s: %d, want %d, %s", method, out.Code, status, out.Body)
		}
		return out.Body.String()
	}
	const start = `{"acknowledge":true,"execution":0}`
	indexRequest(http.MethodPost, start, http.StatusForbidden)
	var pgvector bool
	if err := pool.QueryRow(ctx, "SELECT discovery_pgvector_available()").Scan(&pgvector); err != nil {
		t.Fatal(err)
	}
	if pgvector {
		exec("UPDATE workspace_memberships SET role='owner' WHERE workspace_id=$1 AND user_id=$2", workspace, member)
		indexRequest(http.MethodPost, `{"acknowledge":false,"execution":0}`, http.StatusBadRequest)
		indexRequest(http.MethodPost, start, http.StatusAccepted)
		indexRequest(http.MethodPost, start, http.StatusAccepted)
		exec(`INSERT INTO discovery_embeddings(workspace_id,run_id,evidence_id,embedding)
			SELECT workspace_id,run_id,id,array_prepend(CASE WHEN reference=ANY($3::text[]) THEN 1 ELSE 0 END::real,
				array_prepend(CASE WHEN reference=ANY($3::text[]) THEN 0 ELSE 1 END::real,array_fill(0::real,ARRAY[510])))
			FROM analysis_evidence WHERE workspace_id=$1 AND run_id=$2 AND happened_on>='2026-01-01'`,
			workspace, run, []string{"semantic-only", "last-week", "giveaway", "negated"})
		exec(`UPDATE discovery_embedding_jobs SET status='completed',processed=eligible WHERE workspace_id=$1 AND run_id=$2`, workspace, run)
		if state := indexRequest(http.MethodGet, "", http.StatusOK); !strings.Contains(state, "completed") {
			t.Fatalf("index status omitted progress: %s", state)
		}
		got := request(q, memberToken, http.StatusOK)
		containsSemantic := slices.ContainsFunc(got.Result.Records, func(record discoveryRecord) bool {
			return record.Reference == "semantic-only" && record.MatchedBy == "semantic"
		})
		if got.Method != discovery.HybridMethodVersion || got.SemanticStatus != "available" || got.Result.Total != 3 ||
			!containsSemantic || embedder.lastInput != "sunscreen mini" {
			t.Fatalf("semantic results lost baseline, filters or scope: %+v", got)
		}
		embedder.fail = true
		if fallback := request(q, memberToken, http.StatusOK); fallback.Result.Total != 2 || fallback.SemanticStatus != "provider_unavailable" {
			t.Fatalf("provider failure did not retain baseline: %+v", fallback)
		}
		embedder.fail = false
		exec("UPDATE workspace_memberships SET role='viewer' WHERE workspace_id=$1 AND user_id=$2", workspace, member)
	}
	q.Set("matching", "keyword")
	if got := request(q, memberToken, http.StatusOK); got.Result.Total != 1 || got.Result.Records[0].Reference != "consideration" {
		t.Fatalf("incorrect keyword baseline: %+v", got)
	}
	q.Set("matching", "alias")
	q.Set("from", "")
	q.Set("through", "")
	if got := request(q, memberToken, http.StatusOK); got.Result.Total != 3 {
		t.Fatalf("editable period should expand only inside the run: %+v", got)
	}
	if got := request(url.Values{"intent": {"service"}}, memberToken, http.StatusOK); got.Result.Total != 1 ||
		got.Result.Records[0].Cue != "blm dikirim" {
		t.Fatalf("service should take precedence over checked-out phrase: %+v", got)
	}
	if got := request(url.Values{"intent": {"inactive"}, "include_inactive": {"true"}}, memberToken, http.StatusOK); got.Result.Total != 2 {
		t.Fatalf("finished and negated intent should be discoverable on request: %+v", got)
	}
	if got := request(url.Values{"intent": {"promotion"}, "include_inactive": {"true"}}, memberToken, http.StatusOK); got.Result.Total != 1 {
		t.Fatalf("promotion should be discoverable on request: %+v", got)
	}
	request(url.Values{"from": {"2026-01-15"}, "through": {"2026-01-01"}}, memberToken, http.StatusBadRequest)
	request(q, outsiderToken, http.StatusNotFound)
	reviewPath := fmt.Sprintf("/%s/analysis-runs/%s/discovery/%d/intent", workspace, run, top.ID)
	review := func(auth, body string, status int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPost, reviewPath, strings.NewReader(body))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: auth})
		result := httptest.NewRecorder()
		router.ServeHTTP(result, req)
		if result.Code != status {
			t.Fatalf("intent review returned %d, expected %d: %s", result.Code, status, result.Body)
		}
	}
	body := `{"revision":0,"intent":"service","reason":"Pertanyaan lanjutan terkait pesanan."}`
	review(memberToken, body, http.StatusForbidden)
	exec(`UPDATE workspace_memberships SET role='editor' WHERE workspace_id=$1 AND user_id=$2`, workspace, member)
	review(memberToken, body, http.StatusOK)
	review(memberToken, body, http.StatusConflict)
	corrected := request(url.Values{"intent": {"service"}}, memberToken, http.StatusOK)
	position := slices.IndexFunc(corrected.Result.Records, func(record discoveryRecord) bool { return record.ID == top.ID })
	if corrected.Result.Total != 2 || position < 0 || corrected.Result.Records[position].IntentRevision != 1 ||
		corrected.Result.Records[position].ReviewReason != "Pertanyaan lanjutan terkait pesanan." {
		t.Fatalf("manual review did not supersede classification: %+v", corrected)
	}
	newRun := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-01','2026-01-14','Asia/Jakarta','completed','{"evidence_count":1}') RETURNING id`, workspace, member)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,
		source_revision,reference,happened_on,product_id,product_name,body)
		SELECT workspace_id,$3,kind,platform,source_key,source_generation,source_revision+1,reference,happened_on,product_id,product_name,body
		FROM analysis_evidence WHERE workspace_id=$1 AND run_id=$2 AND reference='purchase'`, workspace, run, newRun)
	if next := requestForRun(newRun, url.Values{"intent": {"service"}}, memberToken, http.StatusOK); next.Result.Total != 1 ||
		next.Result.Records[0].ID == top.ID || next.Result.Records[0].IntentRevision != 1 {
		t.Fatalf("new snapshot should reuse the reviewed source identity: %+v", next)
	}
	exec(`UPDATE workspace_memberships SET role='viewer' WHERE workspace_id=$1 AND user_id=$2`, workspace, member)
	exec("UPDATE workspace_memberships SET task_only=true WHERE workspace_id=$1 AND user_id=$2", workspace, member)
	request(q, memberToken, http.StatusNotFound)
	exec("UPDATE workspace_memberships SET task_only=false WHERE workspace_id=$1 AND user_id=$2", workspace, member)
	exec("UPDATE social_csv_sources SET active=false WHERE workspace_id=$1", workspace)
	q.Set("matching", "hybrid")
	beforeCalls := embedder.calls
	request(q, memberToken, http.StatusNotFound)
	if embedder.calls != beforeCalls {
		t.Fatal("withdrawn source should block embedding before the provider call")
	}
	exec(`UPDATE workspace_memberships SET role='editor' WHERE workspace_id=$1 AND user_id=$2`, workspace, member)
	review(memberToken, `{"revision":1,"intent":"purchase","reason":"Koreksi baru."}`, http.StatusNotFound)
}
