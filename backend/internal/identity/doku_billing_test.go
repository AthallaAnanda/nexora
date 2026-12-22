package identity

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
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

	"nexora/internal/billing"
	"nexora/internal/billing/doku"
	"nexora/internal/platform/platformdb"
)

type billingFixtureGateway struct {
	checkout doku.Checkout
	payment  doku.Payment
	err      error
	calls    int
}

func (g *billingFixtureGateway) Checkout(_ context.Context, _, _, _, _ string, _ int64) (doku.Checkout, error) {
	g.calls++
	return g.checkout, g.err
}

func (g *billingFixtureGateway) Check(_ context.Context, _, _ string) (doku.Payment, error) {
	return g.payment, nil
}

func TestDOKUCheckoutAndVerifiedGrant(t *testing.T) {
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
	owner := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('doku-fixture',gen_random_uuid()::text,'','Owner') RETURNING id`)
	viewer := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('doku-fixture',gen_random_uuid()::text,'','Viewer') RETURNING id`)
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2)", owner, viewer)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('DOKU billing fixture','simulated') RETURNING id`)
	actual := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Actual billing fixture','actual') RETURNING id`)
	defer func() {
		exec("DELETE FROM workspace_billing_periods WHERE workspace_id IN ($1,$2)", workspace, actual)
		exec("UPDATE workspace_billing_invoices SET paid_attempt_id=NULL,paid_at=NULL,verified_at=NULL,status='open' WHERE workspace_id IN ($1,$2)", workspace, actual)
		exec("DELETE FROM workspace_billing_invoices WHERE workspace_id IN ($1,$2)", workspace, actual)
		exec("DELETE FROM workspaces WHERE id IN ($1,$2)", workspace, actual)
	}()
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'owner'),($1,$3,'viewer'),($4,$2,'owner')`,
		workspace, owner, viewer, actual)
	now := time.Now().UTC().Truncate(time.Second)
	price := int64(850000)
	limits := map[string]int{"brands": 1, "products": 2, "stores": 1, "monitoring_terms": 1, "social_accounts": 1,
		"competitors": 1, "competitor_products": 1, "members": 2, "analysis_runs": 5}
	publish := func(target pgtype.UUID, reference string, days int) pgtype.UUID {
		t.Helper()
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx)
		offer, err := billing.PublishOffer(ctx, tx, billing.Offer{WorkspaceID: target, Reference: reference, Plan: "starter",
			Kind: "subscription", StartsAt: now.AddDate(0, 0, days), EndsAt: now.AddDate(0, 0, days+5), Price: &price, Limits: limits})
		if err != nil {
			t.Fatal(err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		return offer
	}
	offer := publish(workspace, "DOKU-SANDBOX-1", 0)
	actualOffer := publish(actual, "DOKU-ACTUAL", 0)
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
	ownerToken, viewerToken := token(owner), token(viewer)
	const origin = "http://localhost:5173"
	router := (&Handler{pool: pool, queries: db, jobs: jobs, origin: origin, dokuEnabled: true}).WorkspaceRoutes()
	send := func(method, path, actor, body string, status int) string {
		t.Helper()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: actor})
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != status {
			t.Fatalf("%s %s expected %d, got %d: %s", method, path, status, res.Code, res.Body)
		}
		return res.Body.String()
	}
	path := "/" + workspace.String()
	checkoutBody := func(offer pgtype.UUID) string { return fmt.Sprintf(`{"offer_id":%q}`, offer.String()) }
	send("POST", path+"/billing/checkout", viewerToken, checkoutBody(offer), 403)
	send("POST", "/"+actual.String()+"/billing/checkout", ownerToken, checkoutBody(actualOffer), 409)

	start := func(offer pgtype.UUID) pgtype.UUID {
		t.Helper()
		first := send("POST", path+"/billing/checkout", ownerToken, checkoutBody(offer), 202)
		if retry := send("POST", path+"/billing/checkout", ownerToken, checkoutBody(offer), 202); retry != first {
			t.Fatalf("checkout replay created a different invoice: %s %s", first, retry)
		}
		return id("SELECT id FROM workspace_billing_invoices WHERE workspace_id=$1 AND offer_id=$2", workspace, offer)
	}
	invoice := start(offer)
	attempt := id("SELECT id FROM workspace_doku_attempts WHERE workspace_id=$1 AND invoice_id=$2", workspace, invoice)
	var reference, requestID string
	if err := pool.QueryRow(ctx, `SELECT provider_reference,provider_request_id::text FROM workspace_doku_attempts WHERE workspace_id=$1 AND id=$2`,
		workspace, attempt).Scan(&reference, &requestID); err != nil {
		t.Fatal(err)
	}
	gateway := &billingFixtureGateway{checkout: doku.Checkout{
		URL: "https://sandbox.doku.com/checkout-link-v2/fixture", ExpiresAt: now.Add(time.Hour),
	}}
	checkout := &billing.CheckoutWorker{Pool: pool, Gateway: gateway}
	check := &billing.PaymentCheckWorker{Pool: pool, Gateway: gateway}
	for range 2 {
		if err := checkout.Work(ctx, &river.Job[billing.CheckoutArgs]{Args: billing.CheckoutArgs{Workspace: workspace, Attempt: attempt}}); err != nil {
			t.Fatal(err)
		}
	}
	if gateway.calls != 1 {
		t.Fatalf("DOKU init attempted %d times", gateway.calls)
	}
	status := send("GET", path+"/billing", ownerToken, "", 200)
	if !strings.Contains(status, gateway.checkout.URL) || strings.Contains(status, requestID) {
		t.Fatalf("bad owner-facing checkout state: %s", status)
	}
	checkPath := path + "/billing/invoices/" + invoice.String() + "/check"
	send("POST", checkPath, viewerToken, "", 403)
	send("POST", checkPath, ownerToken, "", 202)
	send("POST", checkPath, ownerToken, "", 202)

	const merchant, secret = "MCH-FIXTURE", "doku-fixture-secret"
	client, err := doku.NewSandbox(merchant, secret, origin)
	if err != nil {
		t.Fatal(err)
	}
	webhook := billing.DOKUWebhook(pool, jobs, client)
	notify := func(event, state string, signed bool, expected int) {
		t.Helper()
		raw := fmt.Sprintf(`{"order":{"invoice_number":%q,"amount":850000},"transaction":{"status":%q,"original_request_id":%q}}`,
			reference, state, requestID)
		stamp := now.Format(time.RFC3339)
		digest := sha256.Sum256([]byte(raw))
		mac := hmac.New(sha256.New, []byte(secret))
		_, _ = fmt.Fprintf(mac, "Client-Id:%s\nRequest-Id:%s\nRequest-Timestamp:%s\nRequest-Target:%s\nDigest:%s",
			merchant, event, stamp, doku.NotificationPath, base64.StdEncoding.EncodeToString(digest[:]))
		req := httptest.NewRequest("POST", doku.NotificationPath, strings.NewReader(raw))
		req.Header.Set("Client-Id", merchant)
		req.Header.Set("Request-Id", event)
		req.Header.Set("Request-Timestamp", stamp)
		if signed {
			req.Header.Set("Signature", "HMACSHA256="+base64.StdEncoding.EncodeToString(mac.Sum(nil)))
		}
		res := httptest.NewRecorder()
		webhook.ServeHTTP(res, req)
		if res.Code != expected {
			t.Fatalf("webhook %s got %d: %s", event, res.Code, res.Body)
		}
	}
	notify("bad", "SUCCESS", false, 400)
	notify("success", "SUCCESS", true, 204)
	notify("success", "SUCCESS", true, 204)
	notify("method-failed", "FAILED", true, 204)
	var events, checks int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM workspace_doku_events WHERE workspace_id=$1`, workspace).Scan(&events); err != nil || events != 2 {
		t.Fatalf("expected 2 signed events, got %d (%v)", events, err)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM river_job WHERE kind='billing_doku_check' AND args->>'workspace_id'=$1`,
		workspace.String()).Scan(&checks); err != nil || checks != 2 {
		t.Fatalf("expected one manual request and one success job, got %d (%v)", checks, err)
	}

	verify := func(wantStatus string, grants int) {
		t.Helper()
		var current string
		var total int
		err := pool.QueryRow(ctx, `SELECT i.status,(SELECT count(*) FROM workspace_billing_periods WHERE workspace_id=i.workspace_id)
			FROM workspace_billing_invoices i WHERE i.workspace_id=$1 AND i.id=$2`, workspace, invoice).Scan(&current, &total)
		if err != nil || current != wantStatus || total != grants {
			t.Fatalf("invoice is %s, periods %d, want %s/%d (%v)", current, total, wantStatus, grants, err)
		}
	}
	verify("open", 0)
	observe := func(status, kind string) {
		t.Helper()
		gateway.payment = doku.Payment{Reference: reference, RequestID: requestID, Amount: price, Status: status,
			Type: kind, Currency: "IDR", OccurredAt: now}
		if err := check.Work(ctx, &river.Job[billing.CheckPaymentArgs]{Args: billing.CheckPaymentArgs{Workspace: workspace, Attempt: attempt}}); err != nil {
			t.Fatal(err)
		}
	}
	observe("FAILED", "")
	observe("SUCCESS", "AUTHORIZE")
	verify("open", 0)
	observe("SUCCESS", "CAPTURE")
	observe("SUCCESS", "CAPTURE")
	observe("FAILED", "")
	verify("paid", 1)
	requestID = "BO-sandbox-refund"
	observe("REFUNDED", "FULL_REFUND")
	verify("paid", 1)
	if status = send("GET", path+"/billing", ownerToken, "", 200); !strings.Contains(status, `"review_reason":"refund_reported"`) ||
		strings.Contains(status, gateway.checkout.URL) {
		t.Fatalf("refund observation did not preserve the grant and hide checkout: %s", status)
	}

	second := start(publish(workspace, "DOKU-SANDBOX-2", 5))
	pending := id("SELECT id FROM workspace_doku_attempts WHERE workspace_id=$1 AND invoice_id=$2", workspace, second)
	gateway.err = errors.New("gateway unavailable")
	if err := checkout.Work(ctx, &river.Job[billing.CheckoutArgs]{Args: billing.CheckoutArgs{Workspace: workspace, Attempt: pending}}); err != nil {
		t.Fatal(err)
	}
	var attemptCount int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM workspace_doku_attempts WHERE workspace_id=$1 AND invoice_id=$2 AND status='unknown'`,
		workspace, second).Scan(&attemptCount); err != nil || attemptCount != 1 {
		t.Fatalf("ambiguous checkout was not guarded: %d (%v)", attemptCount, err)
	}
}
