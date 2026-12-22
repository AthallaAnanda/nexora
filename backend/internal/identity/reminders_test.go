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
	"nexora/internal/reminders"
)

func TestWorkspaceRemindersFollowCurrentEligibility(t *testing.T) {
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
		return id(`INSERT INTO identity_users(issuer,subject,email,display_name)
			VALUES ('reminders-fixture',gen_random_uuid()::text,'',$1) RETURNING id`, name)
	}
	owner, editor, sales, replacement := user("Owner"), user("Editor"), user("Sales"), user("Pengganti")
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2,$3,$4)", owner, editor, sales, replacement)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Reminders fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role,task_only)
		VALUES ($1,$2,'owner',false),($1,$3,'editor',false),($1,$4,'viewer',true),($1,$5,'viewer',true)`,
		workspace, owner, editor, sales, replacement)
	store := id(`INSERT INTO store_connections(workspace_id,platform,name) VALUES ($1,'shopee','Toko A') RETURNING id`, workspace)
	exec(`INSERT INTO sales_admin_store_grants(workspace_id,store_id,user_id) VALUES ($1,$2,$3),($1,$2,$4)`, workspace, store, sales, replacement)
	product := id("SELECT gen_random_uuid()")
	base := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market',current_date-7,current_date,'Asia/Jakarta','completed','{"evidence_count":4}') RETURNING id`,
		workspace, owner)
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,authorized_by,active) VALUES ($1,'x','reminder-test',$2,true)`, workspace, owner)
	task := func(reference string, age *int) pgtype.UUID {
		t.Helper()
		return id(`WITH evidence AS (
			INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,
				happened_on,published_at,product_id,product_name,body)
			VALUES ($1,$2,'mention','x','reminder-test',1,1,$3,current_date-1,
				now()-make_interval(hours=>$4::int),$7,'Serum','Ada stok?') RETURNING id
		)
		INSERT INTO conversation_tasks(workspace_id,store_id,assignee_id,status,run_id,evidence_id,
			source_platform,source_key,source_generation,source_reference)
		SELECT $1,$5,$6,'assigned',$2,id,'x','csv:reminder-test',1,$3 FROM evidence RETURNING id`,
			workspace, base, reference, age, store, sales, product)
	}
	old, recent := 25, 12
	due, reassigned := task("due", &old), task("reassigned", &old)
	task("recent", &recent)
	task("no-time", nil)
	decision := id(`INSERT INTO workspace_decisions(workspace_id,id,run_id,creator_id,assignee_id,source_kind,source_id,
		product_id,title,review_on,baseline,status,execution)
		VALUES ($1,gen_random_uuid(),$2,$3,$4,'insight',gen_random_uuid(),$5,'Tinjau kemasan',current_date-1,'{}','implemented','{}')
		RETURNING id`, workspace, base, owner, editor, product)
	exec(`INSERT INTO workspace_decision_events(workspace_id,decision_id,revision,actor_id,action,request,details)
		VALUES ($1,$2,1,$3,'implement','{}','{}')`, workspace, decision, owner)
	exec(`INSERT INTO workspace_analysis_limits(workspace_id,monthly_capacity) VALUES ($1,5)`, workspace)
	exec(`INSERT INTO workspace_analysis_usage(workspace_id,month,used,reserved)
		VALUES ($1,date_trunc('month',now() AT TIME ZONE 'Asia/Jakarta')::date,3,1)`, workspace)

	db := platformdb.New(pool)
	token := func(actor pgtype.UUID) string {
		t.Helper()
		secret := randomToken()
		if err := db.CreateSession(ctx, platformdb.CreateSessionParams{UserID: actor, TokenHash: digest(secret), ExpiresAt: expiresIn(time.Hour)}); err != nil {
			t.Fatal(err)
		}
		return secret
	}
	ownerToken, editorToken, salesToken, replacementToken := token(owner), token(editor), token(sales), token(replacement)
	const origin = "http://localhost:5173"
	router := (&Handler{pool: pool, queries: db, origin: origin}).WorkspaceRoutes()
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
	type row struct {
		ID      string
		Kind    string
		Subject string     `json:"subject_id"`
		ReadAt  *time.Time `json:"read_at"`
		Details struct{ Exhausted bool }
	}
	list := func(endpoint, actor string, want int) []row {
		t.Helper()
		var result struct{ Items []row }
		raw := send("GET", endpoint, actor, "", 200)
		if err := json.Unmarshal([]byte(raw), &result); err != nil || len(result.Items) != want {
			t.Fatalf("expected %d items: %s (%v)", want, raw, err)
		}
		return result.Items
	}
	find := func(items []row, subject string) row {
		t.Helper()
		for _, item := range items {
			if item.Subject == subject {
				return item
			}
		}
		t.Fatalf("missing reminder for %s: %+v", subject, items)
		return row{}
	}
	worker := reminders.Worker{Pool: pool}
	deliver := func() {
		t.Helper()
		if err := worker.Deliver(ctx, workspace); err != nil {
			t.Fatal(err)
		}
	}
	if err := worker.Work(ctx, nil); err != nil {
		t.Fatal(err)
	}
	deliver()
	const general, inbox = "/reminders", "/sales-reminders"
	initial := find(list(general, ownerToken, 2), decision.String())
	near := find(list(general, ownerToken, 2), workspace.String())
	if near.Details.Exhausted {
		t.Fatal("near-limit reminder reported an exhausted quota")
	}
	if row := list(general, editorToken, 1)[0]; row.Subject != decision.String() {
		t.Fatalf("unexpected editor reminder: %+v", row)
	}
	send("GET", general, salesToken, "", 404)
	send("GET", inbox, ownerToken, "", 404)
	list(inbox, replacementToken, 0)
	taskNotice := find(list(inbox, salesToken, 2), due.String())
	send("PUT", inbox+"/"+taskNotice.ID+"/read", replacementToken, "", 404)
	send("PUT", inbox+"/"+taskNotice.ID+"/read", salesToken, "", 204)
	if row := find(list(inbox, salesToken, 2), due.String()); row.ReadAt == nil {
		t.Fatal("task read marker was not persisted")
	}
	send("POST", "/assigned-tasks/"+due.String()+"/first-response", salesToken,
		fmt.Sprintf(`{"reference":"manual-1","revision":1,"human":true,"answered_at":%q}`, time.Now().Add(-time.Hour).Format(time.RFC3339)), 200)
	list(inbox, salesToken, 1)
	send("PUT", inbox+"/"+taskNotice.ID+"/read", salesToken, "", 404)
	exec("UPDATE conversation_tasks SET assignee_id=$3 WHERE workspace_id=$1 AND id=$2", workspace, reassigned, replacement)
	list(inbox, salesToken, 0)
	deliver()
	if row := list(inbox, replacementToken, 1)[0]; row.Subject != reassigned.String() {
		t.Fatalf("unexpected reassigned task reminder: %+v", row)
	}
	exec("UPDATE sales_admin_store_grants SET revoked_at=now() WHERE workspace_id=$1 AND store_id=$2 AND user_id=$3", workspace, store, replacement)
	list(inbox, replacementToken, 0)
	providerRun := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market',current_date-7,current_date,'Asia/Jakarta','completed','{"evidence_count":1}') RETURNING id`, workspace, owner)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,status,synced_at)
		VALUES ($1,'reminder-provider','x','fixture',$2,'ready',now())`, workspace, owner)
	exec(`INSERT INTO discovery_reply_bindings(workspace_id,profile,generation,binding,store_id,account_id)
		VALUES ($1,'reminder-provider',1,'fixture',$2,'brand-account')`, workspace, store)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		VALUES ($1,'reminder-provider',1,'posts','provider-question',now(),'{"hidden":false}')`, workspace)
	providerTask := id(`WITH evidence AS (
		INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,
			happened_on,published_at,source_account,source_stream,product_id,product_name)
		VALUES ($1,$2,'mention','x','reminder-provider',1,1,'provider-question',current_date-1,now()-interval '25 hours','customer','posts',$3,'Serum')
		RETURNING id
	) INSERT INTO conversation_tasks(workspace_id,store_id,assignee_id,status,run_id,evidence_id,
		source_platform,source_key,source_generation,source_reference)
	SELECT $1,$4,$5,'assigned',$2,id,'x','connector:reminder-provider',1,'provider-question' FROM evidence RETURNING id`, workspace, providerRun, product, store, sales)
	deliver()
	find(list(inbox, salesToken, 1), providerTask.String())
	exec(`WITH reply AS (
		INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		VALUES ($1,'reminder-provider',1,'replies','provider-reply',now(),jsonb_build_object('hidden',false,'human_response',true,
			'source_account','brand-account','parent_id','provider-question','published_at',now()-interval '10 hours')) RETURNING *
	) INSERT INTO source_record_revisions(workspace_id,profile,generation,stream,source_id,revision,cycle_id,source_updated_at,payload)
	SELECT workspace_id,profile,generation,stream,source_id,revision,gen_random_uuid(),source_updated_at,payload FROM reply`, workspace)
	list(inbox, salesToken, 0)

	send("PUT", general+"/"+initial.ID+"/read", ownerToken, "", 204)
	if row := find(list(general, ownerToken, 2), decision.String()); row.ReadAt == nil {
		t.Fatal("review read marker was not persisted")
	}
	exec(`INSERT INTO workspace_decision_evaluations(workspace_id,decision_id,id,decision_revision,run_id,reviewer_id,metric)
		VALUES ($1,$2,gen_random_uuid(),1,$3,$4,'{}')`, workspace, decision, base, owner)
	list(general, editorToken, 0)
	list(general, ownerToken, 1)
	exec("UPDATE workspace_decisions SET revision=revision+1 WHERE workspace_id=$1 AND id=$2", workspace, decision)
	exec("UPDATE workspace_analysis_usage SET reserved=2 WHERE workspace_id=$1", workspace)
	deliver()
	ownerReminders := list(general, ownerToken, 2)
	if row := find(ownerReminders, decision.String()); row.ID == initial.ID || row.ReadAt != nil {
		t.Fatalf("correction did not reopen the review: %+v", row)
	}
	if row := find(ownerReminders, workspace.String()); row.ID == near.ID || !row.Details.Exhausted {
		t.Fatalf("quota exhaustion did not replace near-limit notice: %+v", row)
	}
	exec("UPDATE workspace_analysis_usage SET reserved=0 WHERE workspace_id=$1", workspace)
	exec("UPDATE social_csv_sources SET active=false WHERE workspace_id=$1", workspace)
	list(general, ownerToken, 0)
	list(general, editorToken, 0)
}
