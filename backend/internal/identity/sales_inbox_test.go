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

	"nexora/internal/platform/platformdb"
)

func TestSalesInboxAssignmentsFollowActiveGrantsAndEvidence(t *testing.T) {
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
			VALUES ('assignment-test',gen_random_uuid()::text,'',$1) RETURNING id`, name)
	}
	owner, editor, adminA, adminB := user("Pemilik"), user("Editor"), user("Admin A"), user("Admin B")
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2,$3,$4)", owner, editor, adminA, adminB)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Tugas pelanggan','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role)
		VALUES ($1,$2,'owner'),($1,$3,'editor'),($1,$4,'viewer'),($1,$5,'viewer')`, workspace, owner, editor, adminA, adminB)
	store := func(name string) pgtype.UUID {
		return id(`INSERT INTO store_connections(workspace_id,platform,name) VALUES ($1,'shopee',$2) RETURNING id`, workspace, name)
	}
	storeA, storeB := store("Toko A"), store("Toko B")
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,active,authorized_by)
		VALUES ($1,'x','assignment-test',true,$2)`, workspace, owner)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-01','2026-01-14','Asia/Jakarta','completed','{"evidence_count":3}') RETURNING id`, workspace, owner)
	product := id("SELECT gen_random_uuid()")
	exec(`INSERT INTO analysis_opportunity_stores(workspace_id,run_id,store_id,store_name,platform,status)
		VALUES ($1,$2,$3,'Toko A','shopee','manual'),($1,$2,$4,'Toko B','shopee','manual')`, workspace, run, storeA, storeB)
	exec(`INSERT INTO analysis_opportunity_listings
		(workspace_id,run_id,store_id,listing_id,product_id,variant_name,variant_revision,sku,listing_revision)
		VALUES ($1,$2,$3,gen_random_uuid(),$5,'Mini',1,'STORE-A-MINI',1),($1,$2,$4,gen_random_uuid(),$5,'Mini',1,'STORE-B-MINI',1)`,
		workspace, run, storeA, storeB, product)
	record := func(reference string, boundStore pgtype.UUID) int64 {
		t.Helper()
		var evidence int64
		err := pool.QueryRow(ctx, `INSERT INTO analysis_evidence (workspace_id,run_id,kind,platform,source_key,source_generation,
			source_revision,reference,happened_on,published_at,body,source_url,product_id,product_name,store_id)
			VALUES ($1,$2,'mention','x','assignment-test',1,1,$3,'2026-01-10','2026-01-10 09:00:00+07',
			'Spill link produk ini','https://example.test/source',$4,'Tabir Surya',$5)
			RETURNING id`, workspace, run, reference, product, boundStore).Scan(&evidence)
		if err != nil {
			t.Fatal(err)
		}
		return evidence
	}
	evidence, bound := record("unbound", pgtype.UUID{}), record("bound", storeA)
	unknown := record("unknown-time", pgtype.UUID{})
	exec("UPDATE analysis_evidence SET published_at=NULL WHERE workspace_id=$1 AND run_id=$2 AND id=$3", workspace, run, unknown)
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
	ownerToken, editorToken, tokenA, tokenB := token(owner), token(editor), token(adminA), token(adminB)
	const origin = "http://localhost:5173"
	router := (&Handler{pool: pool, queries: db, origin: origin}).WorkspaceRoutes()
	request := func(method, path, auth, body string, expected int) string {
		t.Helper()
		input := httptest.NewRequest(method, path, strings.NewReader(body))
		input.Header.Set("Origin", origin)
		input.AddCookie(&http.Cookie{Name: sessionCookie, Value: auth})
		out := httptest.NewRecorder()
		router.ServeHTTP(out, input)
		if out.Code != expected {
			t.Fatalf("%s %s: got %d, want %d, body %s", method, path, out.Code, expected, out.Body)
		}
		return out.Body.String()
	}

	root := "/" + workspace.String()
	grant := func(user, store pgtype.UUID) string {
		return root + "/members/" + user.String() + "/store-grants/" + store.String()
	}
	inbox := root + "/assigned-tasks"
	discovery := root + "/analysis-runs/" + run.String() + "/discovery"
	assignPath := func(evidenceID int64) string { return fmt.Sprintf("%s/%d/assignment", discovery, evidenceID) }
	payload := func(user, store pgtype.UUID, revision int) string {
		return fmt.Sprintf(`{"assignee_id":%q,"store_id":%q,"revision":%d}`, user.String(), store.String(), revision)
	}

	request(http.MethodGet, inbox, tokenA, "", 404)
	request(http.MethodPut, grant(adminA, storeA), ownerToken, "", 204)
	request(http.MethodPut, grant(adminB, storeB), ownerToken, "", 204)
	if list := request(http.MethodGet, "/sales-inbox", tokenA, "", 200); !strings.Contains(list, workspace.String()) {
		t.Fatalf("restricted workspace is missing from inbox choices: %s", list)
	}
	if list := request(http.MethodGet, "/sales-inbox", editorToken, "", 200); strings.Contains(list, workspace.String()) {
		t.Fatalf("ordinary member unexpectedly has a Sales Admin workspace: %s", list)
	}
	request(http.MethodGet, root, tokenA, "", 404)
	request(http.MethodGet, discovery, tokenA, "", 404)
	request(http.MethodGet, root+"/members/store-grants", editorToken, "", 403)
	if list := request(http.MethodGet, root+"/members/store-grants", ownerToken, "", 200); !strings.Contains(list, "Toko A") {
		t.Fatalf("owner did not receive grant list: %s", list)
	}
	if options := request(http.MethodGet, root+"/discovery/assignment-options", editorToken, "", 200); !strings.Contains(options, "Admin B") {
		t.Fatalf("editor did not receive eligible assignees: %s", options)
	}
	request(http.MethodPut, assignPath(evidence), editorToken, payload(adminA, storeB, 0), 404)
	request(http.MethodPut, assignPath(bound), editorToken, payload(adminB, storeB, 0), 400)
	request(http.MethodPut, assignPath(evidence), tokenA, payload(adminA, storeA, 0), 404)
	var assigned struct {
		ID       string
		Revision int
	}
	body := request(http.MethodPut, assignPath(evidence), editorToken, payload(adminA, storeA, 0), 200)
	if err := json.Unmarshal([]byte(body), &assigned); err != nil || assigned.ID == "" || assigned.Revision != 1 {
		t.Fatalf("unexpected assignment %s: %v", body, err)
	}
	request(http.MethodPut, assignPath(evidence), ownerToken, payload(adminB, storeB, 0), 409)
	if list := request(http.MethodGet, inbox, tokenA, "", 200); !strings.Contains(list, assigned.ID) || strings.Contains(list, "Spill link") {
		t.Fatalf("queue must list task without returning raw conversation in summary: %s", list)
	}
	detail := inbox + "/" + assigned.ID
	if task := request(http.MethodGet, detail, tokenA, "", 200); !strings.Contains(task, "Spill link") ||
		!strings.Contains(task, "STORE-A-MINI") || strings.Contains(task, "STORE-B-MINI") {
		t.Fatalf("task detail exceeded store scope or omitted evidence: %s", task)
	}
	notesPath := root + "/conversation-tasks/" + assigned.ID + "/notes"
	mentionsPath := root + "/discovery/note-mentions"
	noteID := id("SELECT gen_random_uuid()").String()
	notePayload := func(k, content string, mentions ...pgtype.UUID) string {
		t.Helper()
		recipients := make([]string, 0, len(mentions))
		for _, recipient := range mentions {
			recipients = append(recipients, recipient.String())
		}
		body, err := json.Marshal(map[string]any{"id": k, "body": content, "mentions": recipients})
		if err != nil {
			t.Fatal(err)
		}
		return string(body)
	}
	noteText := strings.Repeat("🧩", 991) + " internal"
	initial := notePayload(noteID, noteText, adminA, owner)
	request(http.MethodGet, notesPath, tokenB, "", 404)
	request(http.MethodPost, notesPath, tokenA, notePayload(noteID, "Salah toko", adminB), 400)
	request(http.MethodPost, notesPath, tokenA, notePayload(noteID, "Diri sendiri", adminA), 400)
	createdNote := request(http.MethodPost, notesPath, editorToken, initial, 200)
	if replay := request(http.MethodPost, notesPath, editorToken, notePayload(noteID, noteText, owner, adminA), 200); replay != createdNote {
		t.Fatalf("idempotent note should be the same: %s", replay)
	}
	request(http.MethodPost, notesPath, editorToken, notePayload(noteID, "Isi berbeda", adminA, owner), 409)
	if notes := request(http.MethodGet, notesPath+"?focus="+noteID, tokenA, "", 200); !strings.Contains(notes, noteText) ||
		!strings.Contains(notes, "Admin A") || !strings.Contains(notes, "focused") || strings.Contains(notes, "Admin B") {
		t.Fatal("note details or eligible recipients exceed assignment scope")
	}
	unread := func(auth string, want int) {
		t.Helper()
		var feed struct {
			Unread int
			Items  []struct{ ID string }
		}
		body := request(http.MethodGet, mentionsPath, auth, "", 200)
		if err := json.Unmarshal([]byte(body), &feed); err != nil || feed.Unread != want {
			t.Fatalf("unexpected mention feed: %s (%v)", body, err)
		}
	}
	unread(tokenA, 1)
	unread(ownerToken, 1)
	unread(tokenB, 0)
	request(http.MethodPut, notesPath+"/"+noteID+"/read", editorToken, "", 404)
	request(http.MethodPut, notesPath+"/"+noteID+"/read", tokenA, "", 204)
	request(http.MethodPut, notesPath+"/"+noteID+"/read", tokenA, "", 204)
	unread(tokenA, 0)
	unread(ownerToken, 1)
	followUp := id("SELECT gen_random_uuid()").String()
	request(http.MethodPost, notesPath, ownerToken, notePayload(followUp, "Periksa daftar SKU.", adminA), 200)
	unread(tokenA, 1)
	request(http.MethodGet, detail, tokenB, "", 404)
	request(http.MethodDelete, grant(adminA, storeA), ownerToken, "", 204)
	request(http.MethodGet, detail, tokenA, "", 404)
	request(http.MethodGet, notesPath, tokenA, "", 404)
	request(http.MethodPut, notesPath+"/"+followUp+"/read", tokenA, "", 404)
	unread(tokenA, 0)
	if state := request(http.MethodGet, discovery, editorToken, "", 200); !strings.Contains(state, "needs_reassignment") {
		t.Fatalf("discovery did not surface revoked assignments: %s", state)
	}
	request(http.MethodPut, grant(adminA, storeA), ownerToken, "", 204)
	request(http.MethodGet, detail, tokenA, "", 404)
	request(http.MethodPut, assignPath(evidence), editorToken, payload(adminB, storeB, 1), 409)
	updated := request(http.MethodPut, assignPath(evidence), editorToken, payload(adminB, storeB, 2), 200)
	if err := json.Unmarshal([]byte(updated), &assigned); err != nil || assigned.Revision != 3 || detail != inbox+"/"+assigned.ID {
		t.Fatalf("reassignment did not keep the same task: %s (%v)", updated, err)
	}
	request(http.MethodGet, detail, tokenA, "", 404)
	if task := request(http.MethodGet, detail, tokenB, "", 200); !strings.Contains(task, "STORE-B-MINI") || strings.Contains(task, "STORE-A-MINI") {
		t.Fatalf("reassignment did not apply store scope: %s", task)
	}
	request(http.MethodGet, notesPath, tokenA, "", 404)
	if notes := request(http.MethodGet, notesPath, tokenB, "", 200); !strings.Contains(notes, "Periksa daftar SKU.") {
		t.Fatalf("new assignee did not inherit note history: %s", notes)
	}
	metrics := discovery + "/response-metrics"
	verify := func(task string) string { return root + "/discovery/tasks/" + task + "/verify-response" }
	responsePath := detail + "/first-response"
	first := `{"revision":3,"reference":"native-response-1","human":true,"answered_at":"2026-01-10T09:12:00+07:00"}`
	request(http.MethodPost, responsePath, tokenA, first, 404)
	request(http.MethodPost, responsePath, tokenB, strings.Replace(first, "true", "false", 1), 400)
	request(http.MethodPost, responsePath, tokenB, strings.Replace(first, "09:12", "08:59", 1), 400)
	request(http.MethodPost, responsePath, tokenB, strings.Replace(first, "2026-01-10", "2999-01-10", 1), 400)
	request(http.MethodPost, responsePath, tokenB, strings.Replace(first, `"revision":3`, `"revision":2`, 1), 409)
	firstResult := request(http.MethodPost, responsePath, tokenB, first, 200)
	var response struct {
		Origin     string
		Minutes    *float64
		QuestionAt time.Time `json:"question_at"`
		AnsweredAt time.Time `json:"answered_at"`
		RecordedAt time.Time `json:"recorded_at"`
		ActorID    string    `json:"actor_id"`
		VerifiedBy *string   `json:"verified_by"`
		Within24h  *bool     `json:"answered_within_24h"`
	}
	if err := json.Unmarshal([]byte(firstResult), &response); err != nil || response.Origin != "manual_unverified" ||
		response.Minutes == nil || *response.Minutes != 12 || response.Within24h != nil || response.VerifiedBy != nil ||
		response.ActorID != adminB.String() || !response.RecordedAt.After(response.AnsweredAt) ||
		response.AnsweredAt.Sub(response.QuestionAt) != 12*time.Minute {
		t.Fatalf("incorrect first response timing: %s (%v)", firstResult, err)
	}
	if retry := request(http.MethodPost, responsePath, tokenB, first, 200); retry != firstResult {
		t.Fatalf("replay should return the same response: %s vs %s", retry, firstResult)
	}
	request(http.MethodPost, responsePath, tokenB, strings.Replace(first, "native-response-1", "later-response", 1), 409)
	var completed struct {
		Status        string
		FirstResponse struct{ Reference string } `json:"first_response"`
	}
	task := request(http.MethodGet, detail, tokenB, "", 200)
	if err := json.Unmarshal([]byte(task), &completed); err != nil || completed.Status != "closed" ||
		completed.FirstResponse.Reference != "native-response-1" {
		t.Fatalf("first response should close the task: %s (%v)", task, err)
	}
	request(http.MethodPut, assignPath(evidence), ownerToken, payload(adminA, storeA, 4), 409)
	confirm := `{"confirm":true}`
	request(http.MethodPost, verify(assigned.ID), tokenB, confirm, 404)
	request(http.MethodPost, verify(assigned.ID), editorToken, `{"confirm":false}`, 400)

	assignMore := func(evidence int64, user, store pgtype.UUID) string {
		t.Helper()
		var task struct{ ID string }
		data := request(http.MethodPut, assignPath(evidence), editorToken, payload(user, store, 0), 200)
		if err := json.Unmarshal([]byte(data), &task); err != nil || task.ID == "" {
			t.Fatalf("missing assignment %s: %v", data, err)
		}
		return task.ID
	}
	lateTask := assignMore(bound, adminA, storeA)
	unknownTask := assignMore(unknown, adminA, storeA)
	latePath := inbox + "/" + lateTask + "/first-response"
	late := `{"revision":1,"reference":"native-response-1","human":true,"answered_at":"2026-01-11T10:00:00+07:00"}`
	request(http.MethodPost, latePath, tokenA, late, 409)
	request(http.MethodPost, latePath, tokenA, strings.Replace(late, "native-response-1", "native-response-2", 1), 200)
	request(http.MethodPost, inbox+"/"+unknownTask+"/first-response", tokenA,
		`{"revision":1,"reference":"native-response-3","human":true,"answered_at":null}`, 200)
	request(http.MethodPost, verify(unknownTask), editorToken, confirm, 409)

	readMetrics := func(wantVerified, wantUnverified, wantUnanswered int, wantMedian float64) {
		t.Helper()
		var snapshot struct {
			Linked     int      `json:"linked_tasks"`
			Verified   int      `json:"verified_responses"`
			Unverified int      `json:"unverified_responses"`
			Unknown    int      `json:"unknown_question_time"`
			Due        int      `json:"due_24h"`
			Unanswered int      `json:"unanswered_24h"`
			Median     *float64 `json:"median_verified_minutes"`
		}
		raw := request(http.MethodGet, metrics, editorToken, "", 200)
		if err := json.Unmarshal([]byte(raw), &snapshot); err != nil || snapshot.Linked != 3 || snapshot.Verified != wantVerified ||
			snapshot.Unverified != wantUnverified || snapshot.Unknown != 1 || snapshot.Due != 2 || snapshot.Unanswered != wantUnanswered ||
			(wantVerified == 0 && snapshot.Median != nil) || (wantVerified > 0 && (snapshot.Median == nil || *snapshot.Median != wantMedian)) {
			t.Fatalf("wrong task metrics: %s (%v)", raw, err)
		}
	}
	readMetrics(0, 3, 2, 0)
	verified := request(http.MethodPost, verify(assigned.ID), editorToken, confirm, 200)
	if err := json.Unmarshal([]byte(verified), &response); err != nil || response.Origin != "manual_verified" ||
		response.VerifiedBy == nil || *response.VerifiedBy != editor.String() || response.Within24h == nil || !*response.Within24h {
		t.Fatalf("incorrect verified response: %s (%v)", verified, err)
	}
	if retry := request(http.MethodPost, verify(assigned.ID), editorToken, confirm, 200); retry != verified {
		t.Fatalf("verification retry changed the first recorded response: %s", retry)
	}
	lateVerified := request(http.MethodPost, verify(lateTask), ownerToken, confirm, 200)
	if err := json.Unmarshal([]byte(lateVerified), &response); err != nil || response.Within24h == nil || *response.Within24h {
		t.Fatalf("a verified late reply must remain late: %s (%v)", lateVerified, err)
	}
	readMetrics(2, 1, 1, 756)
	exec("UPDATE social_csv_sources SET active=false WHERE workspace_id=$1 AND account='assignment-test'", workspace)
	request(http.MethodGet, detail, tokenB, "", 404)
	request(http.MethodPost, responsePath, tokenB, first, 404)
	request(http.MethodPost, verify(assigned.ID), editorToken, confirm, 404)
	request(http.MethodGet, notesPath, tokenB, "", 404)
	request(http.MethodGet, notesPath, ownerToken, "", 404)
	unread(ownerToken, 0)
	request(http.MethodGet, metrics, editorToken, "", 404)
	if list := request(http.MethodGet, inbox, tokenB, "", 200); strings.Contains(list, assigned.ID) {
		t.Fatalf("source revocation did not remove task from inbox: %s", list)
	}
}
