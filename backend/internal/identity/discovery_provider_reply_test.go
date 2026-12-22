package identity

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"
	"github.com/riverqueue/river/rivertype"

	"nexora/internal/connectors"
	"nexora/internal/platform/platformdb"
)

func TestLicensedReplySyncUsesPublishedHumanRepliesInTaskScope(t *testing.T) {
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
			VALUES ('reply-sync-fixture',gen_random_uuid()::text,'',$1) RETURNING id`, name)
	}
	owner, admin, other := user("Owner"), user("Sales Admin"), user("Other store")
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2,$3)", owner, admin, other)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Provider reply fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	defer exec(`DELETE FROM river_job WHERE kind='source_connector_sync' AND args->>'workspace_id'=$1`, workspace.String())
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role,task_only)
		VALUES ($1,$2,'owner',false),($1,$3,'viewer',true),($1,$4,'viewer',true)`, workspace, owner, admin, other)
	store := func(name string) pgtype.UUID {
		return id(`INSERT INTO store_connections(workspace_id,platform,name) VALUES ($1,'shopee',$2) RETURNING id`, workspace, name)
	}
	storeA, storeB := store("Toko A"), store("Toko B")
	exec(`INSERT INTO sales_admin_store_grants(workspace_id,store_id,user_id) VALUES ($1,$2,$3),($1,$4,$5)`,
		workspace, storeA, admin, storeB, other)
	var cycle atomic.Int32
	questionAt := time.Date(2026, 1, 10, 2, 0, 0, 0, time.UTC)
	record := func(stream, source, parent, account string, published time.Time, human bool) connectors.Record {
		body, _ := json.Marshal(map[string]any{"platform": "youtube", "hidden": false, "published_at": published,
			"text": "Ada stok untuk ukuran mini?", "parent_id": parent, "source_account": account,
			"source_url": "https://www.youtube.com/watch?v=fixture", "thread_id": "video-1", "human_response": human})
		return connectors.Record{Stream: stream, SourceID: source, SourceUpdatedAt: questionAt.AddDate(0, 0, 10), Payload: body}
	}
	reply := func(source, parent, account string, elapsed time.Duration, human bool) connectors.Record {
		return record("replies", source, parent, account, questionAt.Add(elapsed), human)
	}
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer reply-fixture" {
			t.Error("missing test feed authorization")
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		page := connectors.Page{Account: "fixture-feed", Records: []connectors.Record{}, NextCheckpoint: fmt.Sprint(cycle.Load())}
		switch cycle.Load() {
		case 0:
			page.Records = []connectors.Record{
				record("comments", "question-1", "video-1", "customer", questionAt, false),
				record("comments", "question-2", "video-1", "another-customer", questionAt, false),
				record("comments", "question-3", "video-1", "third-customer", questionAt, false),
			}
		case 1:
			if r.URL.Query().Get("cursor") != "" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			page.NextCheckpoint, page.NextCursor = "", "unfinished"
			page.Records = []connectors.Record{reply("unpublished", "question-1", "brand-account", time.Minute, true)}
		case 2:
			page.Records = []connectors.Record{
				reply("automation", "question-1", "brand-account", time.Minute, false),
				reply("unrelated-author", "question-1", "third-party", 2*time.Minute, true),
				reply("wrong-parent", "video-1", "brand-account", 3*time.Minute, true),
				reply("before-question", "question-1", "brand-account", -time.Minute, true),
				reply("different-store", "question-2", "brand-account", 4*time.Minute, true),
				reply("late-human", "question-1", "brand-account", 25*time.Hour, true),
				reply("provider-only", "question-3", "brand-account", 20*time.Minute, true),
			}
		case 3:
			page.Records = []connectors.Record{
				reply("first-human", "question-1", "brand-account", 12*time.Minute, true),
				reply("subsequent-human", "question-1", "brand-account", 30*time.Minute, true),
			}
		case 4:
			update := reply("first-human", "question-1", "brand-account", 12*time.Minute, true)
			update.SourceUpdatedAt = update.SourceUpdatedAt.Add(time.Hour)
			update.Payload = json.RawMessage(strings.Replace(string(update.Payload), "Ada stok untuk ukuran mini?", "Ubah teks balasan.", 1))
			page.Records = []connectors.Record{update}
		case 5:
			page.Records = []connectors.Record{
				{Stream: "replies", SourceID: "first-human", SourceUpdatedAt: questionAt.AddDate(0, 0, 11),
					Payload: json.RawMessage(`{"platform":"youtube","hidden":true}`)},
			}
		case 6:
			page.Records = []connectors.Record{
				{Stream: "replies", SourceID: "subsequent-human", SourceUpdatedAt: questionAt.AddDate(0, 0, 12),
					Payload: json.RawMessage(`{"platform":"youtube","hidden":true}`)},
			}
		}
		if err := json.NewEncoder(w).Encode(page); err != nil {
			t.Error(err)
		}
	}))
	defer provider.Close()
	t.Setenv("NEXORA_REPLY_FIXTURE_TOKEN", "reply-fixture")
	registry, err := connectors.LoadRegistry(fmt.Sprintf(`[{"id":"licensed","adapter":"licensed_social","workspace_id":%q,
		"platform":"youtube","account":"fixture-feed","endpoint":%q,"token_env":"NEXORA_REPLY_FIXTURE_TOKEN",
		"streams":["comments","replies"],"reply_store_id":%q,"reply_account_id":"brand-account"}]`,
		workspace.String(), provider.URL, storeA.String()))
	if err != nil {
		t.Fatal(err)
	}
	jobs, err := river.NewClient(riverpgxv5.New(pool), &river.Config{})
	if err != nil {
		t.Fatal(err)
	}
	worker := &connectors.Worker{Pool: pool, Registry: registry}
	const origin = "http://localhost:5173"
	router := (&Handler{pool: pool, queries: db, origin: origin, jobs: jobs, sources: registry}).WorkspaceRoutes()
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
	ownerToken, adminToken, otherToken := token(owner), token(admin), token(other)
	root := "/" + workspace.String()
	request := func(method, path, auth, body string, expected int) string {
		t.Helper()
		req := httptest.NewRequest(method, root+path, strings.NewReader(body))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: auth})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != expected {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, rec.Code, expected, rec.Body)
		}
		return rec.Body.String()
	}

	const source = "/source-connections/licensed"
	request(http.MethodPut, source, ownerToken, "", 204)
	sync := func(phase int32, status string) {
		t.Helper()
		cycle.Store(phase)
		request(http.MethodPost, source+"/sync", ownerToken, "", 202)
		row, err := db.GetSourceConnection(ctx, platformdb.GetSourceConnectionParams{WorkspaceID: workspace, Profile: "licensed"})
		if err != nil {
			t.Fatal(err)
		}
		if err := worker.Work(ctx, &river.Job[connectors.SyncArgs]{
			JobRow: &rivertype.JobRow{Attempt: 1, MaxAttempts: 1},
			Args:   connectors.SyncArgs{WorkspaceID: workspace, Profile: "licensed", Generation: row.Generation, CycleID: row.CycleID},
		}); err != nil {
			t.Fatal(err)
		}
		reloaded, err := db.GetSourceConnection(ctx, platformdb.GetSourceConnectionParams{WorkspaceID: workspace, Profile: "licensed"})
		if err != nil || reloaded.Status != status {
			t.Fatalf("phase %d want %s: %+v (%v)", phase, status, reloaded, err)
		}
	}
	sync(0, "ready")
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-08','2026-01-14','Asia/Jakarta','completed','{"evidence_count":3}') RETURNING id`, workspace, owner)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,
		happened_on,published_at,body,source_stream,source_account)
		SELECT workspace_id,$2,'mention','youtube',profile,generation,revision,source_id,'2026-01-10',
			(payload->>'published_at')::timestamptz,payload->>'text',stream,payload->>'source_account'
		FROM source_records WHERE workspace_id=$1 AND profile='licensed' AND stream='comments'`, workspace, run)
	task := func(reference string, store, admin pgtype.UUID) pgtype.UUID {
		t.Helper()
		return id(`INSERT INTO conversation_tasks(workspace_id,run_id,evidence_id,store_id,assignee_id,status,
			source_platform,source_key,source_generation,source_reference)
			SELECT workspace_id,run_id,id,$4,$5,'assigned',platform,'connector:'||source_key,source_generation,reference
			FROM analysis_evidence WHERE workspace_id=$1 AND run_id=$2 AND reference=$3 RETURNING id`,
			workspace, run, reference, store, admin)
	}
	taskA := task("question-1", storeA, admin)
	taskB := task("question-2", storeB, other)
	taskC := task("question-3", storeA, admin)
	taskPath := func(id pgtype.UUID) string { return "/assigned-tasks/" + id.String() }
	type view struct {
		Status string
		First  *struct {
			Reference, Origin string
			Account           string `json:"provider_account"`
			Minutes           float64
			ActorID           *string   `json:"actor_id"`
			Recorded          time.Time `json:"recorded_at"`
		} `json:"first_response"`
	}
	readTask := func(id pgtype.UUID, auth, wantStatus, wantOrigin, wantRef string, wantMinutes float64) time.Time {
		t.Helper()
		raw := request(http.MethodGet, taskPath(id), auth, "", 200)
		var got view
		if err := json.Unmarshal([]byte(raw), &got); err != nil || got.Status != wantStatus {
			t.Fatalf("unexpected task: %s (%v)", raw, err)
		}
		if wantOrigin == "" && got.First == nil {
			return time.Time{}
		}
		if got.First == nil || got.First.Origin != wantOrigin || got.First.Reference != wantRef || got.First.Minutes != wantMinutes {
			t.Fatalf("unexpected first response: %s", raw)
		}
		if wantOrigin == "provider_verified" && (got.First.Account != "brand-account" || got.First.ActorID != nil) {
			t.Fatalf("misattributed provider reply: %s", raw)
		}
		return got.First.Recorded
	}
	sync(1, "failed")
	readTask(taskA, adminToken, "assigned", "", "", 0)
	manual := `{"revision":1,"reference":"manual-proof","human":true,"answered_at":"2026-01-10T02:35:00Z"}`
	request(http.MethodPost, taskPath(taskA)+"/first-response", adminToken, manual, 200)
	sync(2, "ready")
	readTask(taskA, adminToken, "closed", "provider_verified", "late-human", 1500)
	readTask(taskB, otherToken, "assigned", "", "", 0)
	readTask(taskC, adminToken, "closed", "provider_verified", "provider-only", 20)
	request(http.MethodPost, taskPath(taskC)+"/first-response", adminToken, manual, 409)

	metrics := "/analysis-runs/" + run.String() + "/discovery/response-metrics"
	readMetrics := func(provider, manual, late int) {
		t.Helper()
		var values struct {
			Provider int `json:"provider_verified_responses"`
			Manual   int `json:"manual_verified_responses"`
			Late     int `json:"unanswered_24h"`
		}
		raw := request(http.MethodGet, metrics, ownerToken, "", 200)
		if err := json.Unmarshal([]byte(raw), &values); err != nil || values.Provider != provider || values.Manual != manual || values.Late != late {
			t.Fatalf("unexpected metrics: %s (%v)", raw, err)
		}
	}
	readMetrics(2, 0, 2)
	request(http.MethodPost, "/discovery/tasks/"+taskA.String()+"/verify-response", ownerToken, `{"confirm":true}`, 200)
	readTask(taskA, adminToken, "closed", "manual_verified", "manual-proof", 35)
	readMetrics(1, 1, 1)

	sync(3, "ready")
	initial := readTask(taskA, adminToken, "closed", "provider_verified", "first-human", 12)
	readMetrics(2, 0, 1)
	sync(4, "ready")
	if afterEdit := readTask(taskA, adminToken, "closed", "provider_verified", "first-human", 12); !afterEdit.Equal(initial) {
		t.Fatal("editing reply text must preserve the time it was first recorded")
	}
	sync(5, "ready")
	readTask(taskA, adminToken, "closed", "provider_verified", "subsequent-human", 30)
	sync(6, "ready")
	readTask(taskA, adminToken, "closed", "manual_verified", "manual-proof", 35)

	request(http.MethodDelete, source, ownerToken, "", 204)
	request(http.MethodGet, taskPath(taskA), adminToken, "", 404)
	request(http.MethodGet, metrics, ownerToken, "", 404)
}
