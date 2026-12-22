package monitoring

import (
	"context"
	"encoding/json"
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/rivertype"
)

type emailSendFunc func(context.Context, string, []byte, func(context.Context) (bool, error)) emailOutcome

func (f emailSendFunc) Send(ctx context.Context, to string, message []byte, authorize func(context.Context) (bool, error)) emailOutcome {
	return f(ctx, to, message, authorize)
}

func TestMonitorEmailRetriesOnlyBeforeAcceptance(t *testing.T) {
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
	user := func(address string) pgtype.UUID {
		t.Helper()
		return id(`INSERT INTO identity_users(issuer,subject,email,display_name)
			VALUES ('email-fixture',gen_random_uuid()::text,$1,'Fixture') RETURNING id`, address)
	}
	owner, recipient := user("owner@example.test"), user("member@example.test")
	defer exec(`DELETE FROM identity_users WHERE id IN ($1,$2)`, owner, recipient)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Email fixture','simulated') RETURNING id`)
	defer exec(`DELETE FROM workspaces WHERE id=$1`, workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'owner'),($1,$3,'viewer')`, workspace, owner, recipient)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Fixtures') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,id,brand_id,name,category)
		VALUES ($1,gen_random_uuid(),$2,'Private product name','Beauty') RETURNING id`, workspace, brand)
	monitor := id(`INSERT INTO workspace_monitors(workspace_id,id,creator_id,product_id,name,metric,threshold_bps,
		window_days,timezone,local_minute,recipients,next_at,email_enabled,initial_email_enabled)
		VALUES ($1,gen_random_uuid(),$2,$3,'Private monitor name','mini_demand_share',1000,7,'Asia/Jakarta',540,ARRAY[$4]::uuid[],now(),true,true)
		RETURNING id`, workspace, owner, product, recipient)

	add := func(status, reason string, run pgtype.UUID, number int) EmailArgs {
		t.Helper()
		check := id(`INSERT INTO workspace_monitor_checks(workspace_id,monitor_id,scheduled_at,monitor_revision,status,reason,run_id)
			VALUES ($1,$2,now()+make_interval(secs=>$3),1,$4,$5,$6) RETURNING id`, workspace, monitor, number, status, reason, run)
		exec(`INSERT INTO workspace_monitor_notifications(workspace_id,check_id,recipient_id) VALUES ($1,$2,$3)`,
			workspace, check, recipient)
		exec(`INSERT INTO workspace_monitor_emails(workspace_id,check_id,recipient_id,email_revision) VALUES ($1,$2,$3,1)`,
			workspace, check, recipient)
		return EmailArgs{WorkspaceID: workspace, CheckID: check, RecipientID: recipient}
	}
	verify := func(args EmailArgs, status, reason string) {
		t.Helper()
		var gotStatus, gotReason string
		if err := pool.QueryRow(ctx, `SELECT status,coalesce(reason,'') FROM workspace_monitor_emails
			WHERE workspace_id=$1 AND check_id=$2 AND recipient_id=$3`, workspace, args.CheckID, recipient).Scan(&gotStatus, &gotReason); err != nil ||
			gotStatus != status || gotReason != reason {
			t.Fatalf("delivery status = %q/%q, want %q/%q (%v)", gotStatus, gotReason, status, reason, err)
		}
	}
	origin, _ := url.Parse("https://reports.example.test")
	outcome, calls := emailTemporary, 0
	var onSend func()
	var contents string
	worker := EmailWorker{Pool: pool, origin: origin, from: "monitor@example.test", sender: emailSendFunc(func(ctx context.Context, address string, message []byte, authorize func(context.Context) (bool, error)) emailOutcome {
		calls++
		if address != "member@example.test" {
			t.Fatalf("current address = %q", address)
		}
		if onSend != nil {
			onSend()
		}
		allowed, err := authorize(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if !allowed {
			return emailSuppressed
		}
		contents = string(message)
		return outcome
	}),
	}
	runJob := func(args EmailArgs, attempt int, retry bool) {
		t.Helper()
		err := worker.Work(ctx, &river.Job[EmailArgs]{Args: args, JobRow: &rivertype.JobRow{Attempt: attempt, MaxAttempts: 3}})
		if (err != nil) != retry {
			t.Fatalf("attempt %d, expected retry %v: %v", attempt, retry, err)
		}
	}
	var emptyRun pgtype.UUID
	delayed := add("sync_status", "source_delayed", emptyRun, 1)
	runJob(delayed, 1, true)
	verify(delayed, "queued", "")
	outcome = emailSent
	runJob(delayed, 2, false)
	runJob(delayed, 3, false)
	verify(delayed, "sent", "")
	if calls != 2 || !strings.Contains(contents, "sinkronisasi") || !strings.Contains(contents, "notification="+delayed.CheckID.String()) ||
		strings.Contains(contents, "Private") || strings.Contains(contents, "Ambang pemantauan tercapai") {
		t.Fatalf("unexpected sync delivery %d: %s", calls, contents)
	}
	unknown := add("sync_status", "sample_missing", emptyRun, 2)
	outcome = emailUnknown
	runJob(unknown, 1, false)
	runJob(unknown, 2, false)
	verify(unknown, "unknown", "delivery_uncertain")
	if calls != 3 {
		t.Fatal("ambiguous SMTP attempt was repeated")
	}
	crashed := add("sync_status", "sample_missing", emptyRun, 3)
	exec(`UPDATE workspace_monitor_emails SET status='sending' WHERE workspace_id=$1 AND check_id=$2`, workspace, crashed.CheckID)
	runJob(crashed, 2, false)
	verify(crashed, "unknown", "delivery_uncertain")
	if calls != 3 {
		t.Fatal("interrupted attempt was repeated")
	}

	snapshot := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-01','2026-01-07','Asia/Jakarta','completed','{"evidence_count":1}')
		RETURNING id`, workspace, owner)
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,authorized_by,active) VALUES ($1,'x','email-fixture',$2,true)`, workspace, owner)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,happened_on,body)
		VALUES ($1,$2,'mention','x','email-fixture',1,1,'fixture','2026-01-07','Private original evidence')`, workspace, snapshot)
	alert := add("alert", "condition_met", snapshot, 4)
	outcome = emailSent
	runJob(alert, 1, false)
	verify(alert, "sent", "")
	if !strings.Contains(contents, "Ambang pemantauan tercapai") || strings.Contains(contents, "Private") ||
		strings.Contains(contents, snapshot.String()) {
		t.Fatalf("invalid alert message: %s", contents)
	}
	revoked := add("alert", "condition_met", snapshot, 5)
	onSend = func() {
		exec(`UPDATE social_csv_sources SET active=false WHERE workspace_id=$1`, workspace)
	}
	runJob(revoked, 1, false)
	verify(revoked, "skipped", "permission_changed")
	onSend = nil
	blocked := add("alert", "condition_met", snapshot, 6)
	runJob(blocked, 1, false)
	verify(blocked, "skipped", "permission_changed")
	if calls != 5 {
		t.Fatal("revoked evidence entered SMTP")
	}
	noAddress := add("sync_status", "source_delayed", emptyRun, 7)
	exec(`UPDATE identity_users SET email='' WHERE id=$1`, recipient)
	runJob(noAddress, 1, false)
	verify(noAddress, "skipped", "address_unavailable")
	disabled := add("sync_status", "source_delayed", emptyRun, 8)
	exec(`UPDATE workspace_monitors SET email_enabled=false,email_revision=2 WHERE workspace_id=$1 AND id=$2`, workspace, monitor)
	exec(`UPDATE workspace_monitors SET email_enabled=true,email_revision=3 WHERE workspace_id=$1 AND id=$2`, workspace, monitor)
	runJob(disabled, 1, false)
	verify(disabled, "skipped", "permission_changed")
	if payload, err := json.Marshal(delayed); err != nil || strings.Contains(string(payload), "example.test") {
		t.Fatalf("job args included an address: %s (%v)", payload, err)
	}
}
