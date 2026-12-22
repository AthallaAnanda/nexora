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
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"

	"nexora/internal/billing"
	"nexora/internal/platform/platformdb"
	"nexora/internal/reminders"
)

func TestBillingOffersAndEffectiveCapacity(t *testing.T) {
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
	user := func(email string) pgtype.UUID {
		t.Helper()
		return id(`INSERT INTO identity_users(issuer,subject,email,display_name) VALUES
			('billing-fixture',gen_random_uuid()::text,$1,'Fixture') RETURNING id`, email)
	}
	owner, viewer, invitee := user("owner-billing@example.test"), user("viewer-billing@example.test"), user("invitee-billing@example.test")
	defer exec("DELETE FROM identity_users WHERE id IN ($1,$2,$3)", owner, viewer, invitee)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Billing pilot fixture','simulated') RETURNING id`)
	renewalWorkspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Billing renewal fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id IN ($1,$2)", workspace, renewalWorkspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role)
		VALUES ($1,$2,'owner'),($1,$3,'viewer'),($4,$2,'owner')`, workspace, owner, viewer, renewalWorkspace)
	exec(`INSERT INTO workspace_catalog_limits(workspace_id,unit,capacity) VALUES ($1,'stores',9)`, workspace)
	exec(`INSERT INTO workspace_analysis_limits(workspace_id,monthly_capacity) VALUES ($1,9)`, workspace)

	offers := func(offer billing.Offer, shouldFail bool) pgtype.UUID {
		t.Helper()
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx)
		value, err := billing.PublishOffer(ctx, tx, offer)
		if shouldFail {
			if err == nil {
				t.Fatalf("expected rejected offer %q", offer.Reference)
			}
			return value
		}
		if err != nil {
			t.Fatal(err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		return value
	}
	limits := map[string]int{"brands": 1, "products": 2, "stores": 1, "monitoring_terms": 1, "social_accounts": 1,
		"competitors": 1, "competitor_products": 1, "members": 2, "analysis_runs": 1}
	now := time.Now().UTC().Truncate(time.Second)
	pilot := billing.Offer{WorkspaceID: workspace, Reference: "PILOT-TEST-1", Plan: "starter", Kind: "pilot",
		StartsAt: now.Add(-time.Hour), EndsAt: now.Add(48 * time.Hour), Limits: limits}
	pilotID := offers(pilot, false)
	if replay := offers(pilot, false); replay != pilotID {
		t.Fatal("identical pilot request created a different offer")
	}
	conflict := pilot
	conflict.Plan = "growth"
	offers(conflict, true)
	conflict.Reference = "OVERLAPPING-PILOT"
	offers(conflict, true)
	price := int64(720000)
	quote := billing.Offer{WorkspaceID: workspace, Reference: "APPROVED-QUOTE", Plan: "growth", Kind: "subscription",
		StartsAt: pilot.EndsAt, EndsAt: pilot.EndsAt.AddDate(0, 1, 0), Price: &price, Limits: limits}
	offers(quote, false)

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
	ownerToken, viewerToken, inviteeToken := token(owner), token(viewer), token(invitee)
	const origin = "http://localhost:5173"
	router := (&Handler{pool: pool, queries: db, jobs: jobs, origin: origin}).WorkspaceRoutes()
	request := func(method, path, actor, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: actor})
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		return res
	}
	path := "/" + workspace.String()
	send := func(method, route, actor, body string, status int) string {
		t.Helper()
		res := request(method, path+route, actor, body)
		if res.Code != status {
			t.Fatalf("%s %s expected %d, got %d: %s", method, route, status, res.Code, res.Body)
		}
		return res.Body.String()
	}
	proposed := httptest.NewRecorder()
	billing.PricingHandler(pool).ServeHTTP(proposed, httptest.NewRequest("GET", "/api/pricing", nil))
	var plans []struct{ ID string }
	if err := json.Unmarshal(proposed.Body.Bytes(), &plans); proposed.Code != 200 || err != nil || len(plans) != 3 ||
		plans[0].ID != "starter" || strings.Contains(proposed.Body.String(), "APPROVED-QUOTE") {
		t.Fatalf("unexpected public pricing response: %d %s", proposed.Code, proposed.Body)
	}
	send("GET", "/billing", viewerToken, "", 403)
	overview := send("GET", "/billing", ownerToken, "", 200)
	if !strings.Contains(overview, "PILOT-TEST-1") || !strings.Contains(overview, "APPROVED-QUOTE") ||
		!strings.Contains(overview, `"approved_price_idr":720000`) {
		t.Fatalf("billing overview missing terms: %s", overview)
	}
	var data struct {
		Current struct{ Kind string }
		Periods []struct{ Kind string }
	}
	if err := json.Unmarshal([]byte(overview), &data); err != nil || data.Current.Kind != "pilot" || len(data.Periods) != 1 {
		t.Fatalf("the quote unexpectedly granted access: %s (%v)", overview, err)
	}

	stores := make(chan int, 2)
	for _, name := range []string{"Toko A", "Toko B"} {
		body := fmt.Sprintf(`{"id":%q,"name":%q,"platform":"shopee"}`, id("SELECT gen_random_uuid()").String(), name)
		go func() {
			stores <- request(http.MethodPost, path+"/stores", ownerToken, body).Code
		}()
	}
	a, b := <-stores, <-stores
	if !(a == 201 && b == 409 || a == 409 && b == 201) {
		t.Fatalf("catalog entitlement failed to serialize last slot: %d and %d", a, b)
	}
	send("GET", "/catalog-usage", ownerToken, "", 200)
	runID := id("SELECT gen_random_uuid()").String()
	send("POST", "/analysis-runs", ownerToken, fmt.Sprintf(`{"id":%q,"scope":"market","from_date":"2026-01-05","through_date":"2026-01-11"}`, runID), 202)
	second := fmt.Sprintf(`{"id":%q,"scope":"market","from_date":"2026-01-05","through_date":"2026-01-11"}`, id("SELECT gen_random_uuid()").String())
	if got := send("POST", "/analysis-runs", ownerToken, second, 409); !strings.Contains(got, "ANALYSIS_QUOTA_EXCEEDED") {
		t.Fatalf("analysis run failed for the wrong reason: %s", got)
	}
	send("POST", "/analysis-runs/"+runID+"/cancel", ownerToken, "", 200)
	send("POST", "/analysis-runs", ownerToken, second, 202)

	var invitation struct{ Token string }
	if err := json.Unmarshal([]byte(send("POST", "/invitations", ownerToken, `{"email":"invitee-billing@example.test","role":"viewer"}`, 201)), &invitation); err != nil {
		t.Fatal(err)
	}
	accept := fmt.Sprintf(`{"token":%q}`, invitation.Token)
	if res := request("POST", "/invitations/accept", inviteeToken, accept); res.Code != 409 ||
		!strings.Contains(res.Body.String(), `"unit":"members"`) {
		t.Fatalf("seat quota did not reject invite acceptance: %d %s", res.Code, res.Body)
	}
	exec(`UPDATE workspace_memberships SET revoked_at=now() WHERE workspace_id=$1 AND user_id=$2`, workspace, viewer)
	if res := request("POST", "/invitations/accept", inviteeToken, accept); res.Code != 200 {
		t.Fatalf("quota rejection consumed invitation: %d %s", res.Code, res.Body)
	}

	renew := billing.Offer{WorkspaceID: renewalWorkspace, Reference: "VERIFIED-PERIOD-FIXTURE", Plan: "starter", Kind: "subscription",
		StartsAt: now.Add(-24 * time.Hour), EndsAt: now.Add(72 * time.Hour), Price: &price, Limits: limits}
	grant := func(offer billing.Offer) {
		t.Helper()
		value := offers(offer, false)
		exec(`INSERT INTO workspace_billing_periods(workspace_id,offer_id,kind,starts_at,ends_at)
			VALUES ($1,$2,'subscription',$3,$4)`, renewalWorkspace, value, offer.StartsAt, offer.EndsAt)
	}
	grant(renew)
	worker := reminders.Worker{Pool: pool}
	if err := worker.Deliver(ctx, renewalWorkspace); err != nil {
		t.Fatal(err)
	}
	renewalRoute := "/" + renewalWorkspace.String() + "/reminders"
	if res := request("GET", renewalRoute, ownerToken, ""); res.Code != 200 || !strings.Contains(res.Body.String(), `"kind":"renewal"`) {
		t.Fatalf("renewal reminder did not use the service period: %d %s", res.Code, res.Body)
	}
	renew.Reference = "NEXT-VERIFIED-PERIOD-FIXTURE"
	renew.StartsAt, renew.EndsAt = renew.EndsAt, renew.EndsAt.AddDate(0, 1, 0)
	grant(renew)
	if res := request("GET", renewalRoute, ownerToken, ""); res.Code != 200 || strings.Contains(res.Body.String(), `"kind":"renewal"`) {
		t.Fatalf("covered renewal stayed actionable: %d %s", res.Code, res.Body)
	}
}
