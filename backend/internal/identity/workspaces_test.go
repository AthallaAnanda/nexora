package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"nexora/internal/platform/platformdb"
)

func TestWorkspaceReaderIsolation(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires an isolated PostgreSQL database with migrations applied")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	id := func(sql string, args ...any) pgtype.UUID {
		t.Helper()
		var id pgtype.UUID
		if err := tx.QueryRow(ctx, sql, args...).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	const userSQL = "INSERT INTO identity_users (issuer, subject, email, display_name) VALUES ('test', gen_random_uuid()::text, '', '') RETURNING id"
	const workspaceSQL = "INSERT INTO workspaces (name, dataset_mode) VALUES ($1, 'simulated') RETURNING id"
	a, b := id(userSQL), id(userSQL)
	workspaceA, workspaceB := id(workspaceSQL, "A"), id(workspaceSQL, "B")
	exec("INSERT INTO workspace_memberships (workspace_id, user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'viewer')", workspaceA, a, workspaceB, b)
	exec("SET LOCAL ROLE nexora_workspace_reader")
	q := platformdb.New(tx)
	rows, err := q.ListMemberWorkspaces(ctx)
	if err != nil || len(rows) != 0 {
		t.Fatalf("expected no workspace without identity context, got %d, %v", len(rows), err)
	}
	for _, tc := range []struct {
		user, allowed, denied pgtype.UUID
		role                  string
	}{
		{a, workspaceA, workspaceB, "owner"},
		{b, workspaceB, workspaceA, "viewer"},
	} {
		exec("SELECT set_config('nexora.user_id', $1, true)", tc.user.String())
		rows, err := q.ListMemberWorkspaces(ctx)
		if err != nil || len(rows) != 1 || rows[0].ID != tc.allowed || rows[0].Role != tc.role {
			t.Fatalf("unexpected visible workspaces: %+v, %v", rows, err)
		}
		if _, err := q.GetMemberWorkspace(ctx, tc.denied); !errors.Is(err, pgx.ErrNoRows) {
			t.Fatalf("cross-workspace read returned %v", err)
		}
	}

	exec("RESET ROLE")
	exec("UPDATE workspace_memberships SET revoked_at = now() WHERE workspace_id = $1 AND user_id = $2", workspaceB, b)
	exec("SET LOCAL ROLE nexora_workspace_reader")
	if _, err := q.GetMemberWorkspace(ctx, workspaceB); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("revoked membership read returned %v", err)
	}
}

func TestWorkspaceOnboardingAndInvitations(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires an isolated PostgreSQL database with migrations applied")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	q := platformdb.New(pool)
	makeUser := func(email string) string {
		t.Helper()
		var userID pgtype.UUID
		err := pool.QueryRow(ctx, "INSERT INTO identity_users (issuer, subject, email, display_name) VALUES ('onboarding-test', gen_random_uuid()::text, $1, '') RETURNING id", email).Scan(&userID)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			cleanup, stop := context.WithTimeout(context.Background(), 5*time.Second)
			defer stop()
			if _, err := pool.Exec(cleanup, "DELETE FROM identity_users WHERE id = $1", userID); err != nil {
				t.Error(err)
			}
		})
		token := randomToken()
		if err := q.CreateSession(ctx, platformdb.CreateSessionParams{TokenHash: digest(token), UserID: userID, ExpiresAt: expiresIn(time.Hour)}); err != nil {
			t.Fatal(err)
		}
		return token
	}

	// Keep the pool open until the test's fixture cleanup callbacks finish.
	t.Cleanup(pool.Close)
	owner, other := makeUser("owner@example.test"), makeUser("editor@example.test")
	stranger := makeUser("stranger@example.test")
	unverified := makeUser("")
	var id pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid()").Scan(&id); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanup, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		if _, err := pool.Exec(cleanup, "DELETE FROM workspaces WHERE id = $1", id); err != nil {
			t.Error(err)
		}
	})

	const origin = "http://127.0.0.1:5173"
	handler := (&Handler{pool: pool, queries: q, origin: origin}).WorkspaceRoutes()
	body := `{"id":"` + id.String() + `","name":"  New workspace  "}`
	request := func(method, path, token, requestOrigin, payload string, want int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, path, strings.NewReader(payload)).WithContext(ctx)
		r.Header.Set("Origin", requestOrigin)
		if token != "" {
			r.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s: got %d, want %d, body %s", method, path, w.Code, want, w.Body)
		}
		return w
	}

	request("POST", "/", "", origin, body, 401)
	request("POST", "/", owner, "https://example.test", body, 403)
	request("POST", "/", owner, origin, `{"id":"`+id.String()+`","name":"  "}`, 400)
	created := request("POST", "/", owner, origin, body, 201)
	if !strings.Contains(created.Body.String(), `"name":"New workspace"`) || !strings.Contains(created.Body.String(), `"role":"owner"`) {
		t.Fatalf("unexpected creation response %s", created.Body)
	}
	request("POST", "/", owner, origin, body, 200)
	request("POST", "/", owner, origin, strings.Replace(body, "New workspace", "Different workspace", 1), 409)
	request("POST", "/", other, origin, body, 409)
	request("GET", "/"+id.String(), other, origin, "", 404)
	request("GET", "/"+id.String(), owner, origin, "", 200)

	issuePath := "/" + id.String() + "/invitations"
	const acceptPath = "/invitations/accept"
	inviteBody := `{"email":"Editor@Example.Test","role":"editor"}`
	request("POST", issuePath, other, origin, inviteBody, 404)
	request("POST", issuePath, owner, "https://example.test", inviteBody, 403)
	request("POST", issuePath, owner, origin, `{"email":"editor@example.test","role":"owner"}`, 400)
	issue := func() string {
		t.Helper()
		response := request("POST", issuePath, owner, origin, inviteBody, 201)
		var invitation struct {
			Token string `json:"token"`
		}
		if err := json.Unmarshal(response.Body.Bytes(), &invitation); err != nil || invitation.Token == "" {
			t.Fatalf("invitation response did not contain a token: %v", err)
		}
		return invitation.Token
	}

	expired := issue()
	if _, err := pool.Exec(ctx, "UPDATE workspace_invitations SET expires_at = now() - interval '1 second' WHERE token_hash = $1", digest(expired)); err != nil {
		t.Fatal(err)
	}
	request("POST", acceptPath, other, origin, `{"token":"`+expired+`"}`, 404)

	token := issue()
	acceptBody := `{"token":"` + token + `"}`
	request("POST", acceptPath, unverified, origin, acceptBody, 403)
	request("POST", acceptPath, stranger, origin, acceptBody, 404)
	request("POST", acceptPath, other, origin, acceptBody, 200)
	request("POST", acceptPath, other, origin, acceptBody, 404)
	request("POST", acceptPath, other, origin, `{"token":"`+issue()+`"}`, 409)
	request("POST", issuePath, other, origin, inviteBody, 404)
	editorWorkspace := request("GET", "/"+id.String(), other, origin, "", 200)
	if !strings.Contains(editorWorkspace.Body.String(), `"role":"editor"`) {
		t.Fatalf("invited member should be an Editor: %s", editorWorkspace.Body)
	}
	request("GET", "/"+id.String(), stranger, origin, "", 404)

	request("GET", issuePath, stranger, origin, "", 404)
	request("GET", issuePath, other, origin, "", 403)
	pending := issue()
	var invitationID pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT id FROM workspace_invitations WHERE token_hash = $1", digest(pending)).Scan(&invitationID); err != nil {
		t.Fatal(err)
	}
	invitationPath := issuePath + "/" + invitationID.String()
	request("DELETE", invitationPath, other, origin, "", 403)
	request("DELETE", invitationPath, owner, "https://example.test", "", 403)
	request("DELETE", invitationPath, owner, origin, "", 204)
	request("DELETE", invitationPath, owner, origin, "", 404)
	request("POST", acceptPath, other, origin, `{"token":"`+pending+`"}`, 404)
	invitations := request("GET", issuePath, owner, origin, "", 200)
	for _, status := range []string{"accepted", "expired", "revoked", "pending"} {
		if !strings.Contains(invitations.Body.String(), `"status":"`+status+`"`) {
			t.Fatalf("missing invitation status %s: %s", status, invitations.Body)
		}
	}
	if strings.Contains(invitations.Body.String(), "token") {
		t.Fatal("invitation response must not expose tokens or digests")
	}

	membersPath := "/" + id.String() + "/members"
	request("GET", membersPath, stranger, origin, "", 404)
	request("GET", membersPath, other, origin, "", 403)
	list := request("GET", membersPath, owner, origin, "", 200)
	var members []workspaceMember
	if err := json.Unmarshal(list.Body.Bytes(), &members); err != nil || len(members) != 2 {
		t.Fatalf("expected Owner and Editor, got %s: %v", list.Body, err)
	}
	var ownerID, editorID pgtype.UUID
	for _, member := range members {
		switch member.Email {
		case "owner@example.test":
			ownerID = member.UserID
		case "editor@example.test":
			editorID = member.UserID
		}
	}
	if !ownerID.Valid || !editorID.Valid {
		t.Fatalf("expected both member profiles, got %s", list.Body)
	}
	editorPath := membersPath + "/" + editorID.String()
	request("DELETE", membersPath+"/"+ownerID.String(), owner, origin, "", 404)
	request("PATCH", editorPath, other, origin, `{"role":"viewer"}`, 403)
	request("PATCH", editorPath, owner, "https://example.test", `{"role":"viewer"}`, 403)
	request("PATCH", editorPath, owner, origin, `{"role":"owner"}`, 400)

	storesPath := "/" + id.String() + "/stores"
	var catalogID, secondCatalogID pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid(), gen_random_uuid()").Scan(&catalogID, &secondCatalogID); err != nil {
		t.Fatal(err)
	}
	storePayload := func(storeID pgtype.UUID) string {
		return `{"id":"` + storeID.String() + `","name":"  Shopee Flagship  ","platform":"shopee"}`
	}
	request("GET", storesPath, stranger, origin, "", 404)
	request("POST", storesPath, owner, "https://example.test", storePayload(catalogID), 403)
	request("POST", storesPath, other, origin, storePayload(catalogID), 201)
	request("POST", storesPath, other, origin, storePayload(catalogID), 200)
	request("POST", storesPath, owner, origin, storePayload(secondCatalogID), 201)
	storePath := storesPath + "/" + catalogID.String()
	request("PATCH", storePath, other, origin, `{"status":"paused","revision":1}`, 200)
	request("PATCH", storePath, owner, origin, `{"name":"Stale","revision":1}`, 409)
	request("PATCH", storePath, owner, origin, `{"name":"Updated Store","status":"active","revision":2}`, 200)
	request("DELETE", storePath+"?revision=2", owner, origin, "", 409)
	request("DELETE", storePath+"?revision=3", other, origin, "", 204)
	stores := request("GET", storesPath, owner, origin, "", 200)
	var visible []catalogStore
	if err := json.Unmarshal(stores.Body.Bytes(), &visible); err != nil || len(visible) != 1 || visible[0].ID != secondCatalogID {
		t.Fatalf("expected one visible store after archive, got %s: %v", stores.Body, err)
	}
	var archivedStatus string
	if err := pool.QueryRow(ctx, "SELECT status FROM store_connections WHERE workspace_id = $1 AND id = $2", id, catalogID).Scan(&archivedStatus); err != nil || archivedStatus != "archived" {
		t.Fatalf("archive must preserve the store identity: %q, %v", archivedStatus, err)
	}

	var brandID, productID, duplicateProductID, variantID pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()").Scan(
		&brandID, &productID, &duplicateProductID, &variantID,
	); err != nil {
		t.Fatal(err)
	}
	brandsPath, productsPath := "/"+id.String()+"/brands", "/"+id.String()+"/products"
	productPath := productsPath + "/" + productID.String()
	request("GET", productsPath, stranger, origin, "", 404)
	brandBody := `{"id":"` + brandID.String() + `","name":"Luma"}`
	request("POST", brandsPath, other, origin, brandBody, 201)
	request("POST", brandsPath, other, origin, brandBody, 200)
	productBody := func(pid pgtype.UUID, name, category string) string {
		return `{"id":"` + pid.String() + `","brand_id":"` + brandID.String() + `","name":"` + name + `","category":"` + category + `","aliases":[" serum mini ","SERUM MINI"]}`
	}
	request("POST", productsPath, other, origin, productBody(productID, "Serum A", " "), 400)
	request("POST", productsPath, other, origin, productBody(productID, "Serum A", "Skincare"), 201)
	request("POST", productsPath, other, origin, productBody(productID, "Serum A", "Skincare"), 200)
	request("POST", productsPath, owner, origin, productBody(duplicateProductID, "serum a", "Skincare"), 409)
	variantBody := `{"id":"` + variantID.String() + `","name":"15 ml"}`
	request("POST", productPath+"/variants", other, origin, variantBody, 201)
	request("POST", productPath+"/variants", other, origin, variantBody, 200)

	var bundleVariant, equivalentVariant pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid(), gen_random_uuid()").Scan(&bundleVariant, &equivalentVariant); err != nil {
		t.Fatal(err)
	}
	packagingBody := func(id pgtype.UUID, name, amount, count string) string {
		return `{"id":"` + id.String() + `","name":"` + name + `","revision":1,"packaging":{"amount_per_unit":"` + amount +
			`","unit":"ml","units_per_pack":` + count + `,"concentration":"not applicable","tester":false}}`
	}
	request("POST", productPath+"/variants", other, origin, packagingBody(bundleVariant, "Invalid", "0.000", "2"), 400)
	request("POST", productPath+"/variants", other, origin, packagingBody(bundleVariant, "2 × 10 ml", "10", "2"), 201)
	compare := func(right pgtype.UUID, status string) string {
		t.Helper()
		response := request("GET", productPath+"/variants/compare?left="+variantID.String()+"&right="+right.String(), owner, origin, "", 200)
		if !strings.Contains(response.Body.String(), `"status":"`+status+`"`) {
			t.Fatalf("expected %s, got %s", status, response.Body)
		}
		return response.Body.String()
	}
	compare(bundleVariant, "insufficient_data")
	variantPath := productPath + "/variants/" + variantID.String()
	request("PATCH", variantPath, other, origin, packagingBody(variantID, "10 ml", "10.000", "1"), 200)
	request("PATCH", variantPath, other, origin, packagingBody(variantID, "10 ml", "10", "1"), 409)
	if !strings.Contains(compare(bundleVariant, "different"), `"differences":["units_per_pack"]`) {
		t.Fatal("identical per-unit volume must still distinguish the bundle")
	}
	request("POST", productPath+"/variants", other, origin, packagingBody(equivalentVariant, "Travel 10 ml", "10.00", "1"), 201)
	compare(equivalentVariant, "equivalent")
	testerBody := strings.Replace(packagingBody(equivalentVariant, "Travel 10 ml", "10", "1"), `"tester":false`, `"tester":true`, 1)
	request("PATCH", productPath+"/variants/"+equivalentVariant.String(), other, origin, testerBody, 200)
	if !strings.Contains(compare(equivalentVariant, "different"), `"differences":["tester"]`) {
		t.Fatal("a tester must differ from a retail pack")
	}
	var originalVariant string
	if err := pool.QueryRow(ctx, "SELECT name FROM catalog_variant_revisions WHERE workspace_id = $1 AND product_id = $2 AND variant_id = $3 AND revision = 1",
		id, productID, variantID).Scan(&originalVariant); err != nil || originalVariant != "15 ml" {
		t.Fatalf("variant history did not retain its original identity: %q, %v", originalVariant, err)
	}

	var listingA, listingB, thirdStore pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid(), gen_random_uuid(), gen_random_uuid()").Scan(&listingA, &listingB, &thirdStore); err != nil {
		t.Fatal(err)
	}
	request("POST", storesPath, owner, origin, storePayload(thirdStore), 201)
	listingsPath := productPath + "/listings"
	listingBody := func(listingID, store, variant pgtype.UUID, sku string) string {
		return `{"id":"` + listingID.String() + `","store_id":"` + store.String() + `","variant_id":"` + variant.String() + `","sku":"` + sku + `","external_listing_id":"LIST-1","revision":1}`
	}
	request("POST", listingsPath, other, origin, listingBody(listingA, secondCatalogID, duplicateProductID, "SAME-SKU"), 404)
	request("POST", listingsPath, other, origin, listingBody(listingA, secondCatalogID, variantID, "SAME-SKU"), 201)
	request("POST", listingsPath, other, origin, listingBody(listingA, secondCatalogID, variantID, "SAME-SKU"), 200)
	request("POST", listingsPath, other, origin, listingBody(listingB, secondCatalogID, variantID, "SAME-SKU"), 409)
	request("POST", listingsPath, other, origin, listingBody(listingB, thirdStore, variantID, "SAME-SKU"), 201)
	request("GET", listingsPath, stranger, origin, "", 404)
	listingPath := listingsPath + "/" + listingA.String()
	request("PATCH", listingPath, other, origin, listingBody(listingA, secondCatalogID, variantID, "UPDATED-SKU"), 200)
	request("PATCH", listingPath, other, origin, listingBody(listingA, secondCatalogID, variantID, "STALE-SKU"), 409)
	var originalSKU string
	if err := pool.QueryRow(ctx, "SELECT sku FROM catalog_listing_revisions WHERE workspace_id = $1 AND listing_id = $2 AND revision = 1", id, listingA).Scan(&originalSKU); err != nil || originalSKU != "SAME-SKU" {
		t.Fatalf("did not retain prior SKU mapping: %q, %v", originalSKU, err)
	}
	request("DELETE", listingPath+"?revision=1", owner, origin, "", 409)
	request("DELETE", listingPath+"?revision=2", owner, origin, "", 204)
	var remaining []catalogListing
	listings := request("GET", listingsPath, owner, origin, "", 200)
	if err := json.Unmarshal(listings.Body.Bytes(), &remaining); err != nil || len(remaining) != 1 || remaining[0].ID != listingB {
		t.Fatalf("archive should leave the other store mapping active: %s, %v", listings.Body, err)
	}
	var storeArchiveListing pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid()").Scan(&storeArchiveListing); err != nil {
		t.Fatal(err)
	}
	request("POST", listingsPath, other, origin, listingBody(storeArchiveListing, secondCatalogID, variantID, "SAME-SKU"), 201)
	request("DELETE", storesPath+"/"+secondCatalogID.String()+"?revision=1", owner, origin, "", 204)
	listings = request("GET", listingsPath, owner, origin, "", 200)
	if err := json.Unmarshal(listings.Body.Bytes(), &remaining); err != nil || len(remaining) != 1 || remaining[0].ID != listingB {
		t.Fatalf("archiving a store must leave the other store mapping active: %s, %v", listings.Body, err)
	}
	renameBody := `{"name":"Serum B","category":"Face Care","aliases":["mini"],"revision":1}`
	request("PATCH", productPath, other, origin, renameBody, 200)
	request("PATCH", productPath, other, origin, renameBody, 409)
	var originalName string
	if err := pool.QueryRow(ctx, "SELECT name FROM catalog_product_revisions WHERE workspace_id = $1 AND product_id = $2 AND revision = 1", id, productID).Scan(&originalName); err != nil || originalName != "Serum A" {
		t.Fatalf("expected original name on first revision, got %q: %v", originalName, err)
	}
	variantList := request("GET", productPath+"/variants", owner, origin, "", 200)
	if !strings.Contains(variantList.Body.String(), variantID.String()) {
		t.Fatalf("expected variant ID to survive product rename: %s", variantList.Body)
	}

	var hashtagRule, keywordRule, duplicateRule, accountRule pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()").Scan(
		&hashtagRule, &keywordRule, &duplicateRule, &accountRule,
	); err != nil {
		t.Fatal(err)
	}
	monitoringPath := "/" + id.String() + "/monitoring-rules"
	monitoringBody := func(ruleID pgtype.UUID, target, kind, platform, term string, active bool) string {
		t.Helper()
		body, err := json.Marshal(map[string]any{
			"id": ruleID.String(), "brand_id": brandID.String(), "product_id": target,
			"kind": kind, "platform": platform, "term": term, "active": active, "revision": 1,
		})
		if err != nil {
			t.Fatal(err)
		}
		return string(body)
	}
	request("GET", monitoringPath, stranger, origin, "", 404)
	request("POST", monitoringPath, other, origin, monitoringBody(hashtagRule, productID.String(), "hashtag", "instagram", "a b", true), 400)
	request("POST", monitoringPath, other, origin, monitoringBody(hashtagRule, duplicateProductID.String(), "hashtag", "instagram", "Mini", true), 404)
	hashtag := request("POST", monitoringPath, other, origin, monitoringBody(hashtagRule, productID.String(), "hashtag", "instagram", "Mini", true), 201)
	if !strings.Contains(hashtag.Body.String(), `"term":"#mini"`) {
		t.Fatalf("hashtag was not normalized: %s", hashtag.Body)
	}
	request("POST", monitoringPath, other, origin, monitoringBody(hashtagRule, productID.String(), "hashtag", "instagram", "#MINI", true), 200)
	request("POST", monitoringPath, owner, origin, monitoringBody(duplicateRule, productID.String(), "hashtag", "instagram", "#MINI", true), 409)
	request("POST", monitoringPath, owner, origin, monitoringBody(duplicateRule, productID.String(), "hashtag", "youtube", "#MINI", true), 201)
	request("POST", monitoringPath, owner, origin, monitoringBody(keywordRule, "", "keyword", "x", " Serum    Mini ", true), 201)
	request("POST", monitoringPath, owner, origin, monitoringBody(accountRule, "", "account", "tiktok", "Luma.Official", true), 201)
	accountPath := monitoringPath + "/" + accountRule.String()
	request("PATCH", accountPath, owner, origin, monitoringBody(accountRule, "", "account", "tiktok", "@Luma.Official", false), 200)
	request("PATCH", accountPath, owner, origin, monitoringBody(accountRule, "", "account", "tiktok", "@Luma.Official", true), 409)
	request("DELETE", accountPath+"?revision=2", owner, origin, "", 204)
	var accountVersions int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM monitoring_rule_revisions WHERE workspace_id = $1 AND rule_id = $2", id, accountRule).Scan(&accountVersions); err != nil || accountVersions != 3 {
		t.Fatalf("expected three monitoring revisions, got %d: %v", accountVersions, err)
	}

	var profile, peerA, peerB pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid(), gen_random_uuid(), gen_random_uuid()").Scan(&profile, &peerA, &peerB); err != nil {
		t.Fatal(err)
	}
	competitorPath := "/" + id.String() + "/competitors"
	peerPath := competitorPath + "/" + profile.String() + "/products"
	comparisonPath := productPath + "/comparison"
	profileBody := `{"id":"` + profile.String() + `","name":"Nara","kind":"brand"}`
	request("GET", competitorPath, stranger, origin, "", 404)
	request("POST", competitorPath, other, origin, profileBody, 201)
	request("POST", competitorPath, other, origin, profileBody, 200)
	for index, peer := range []pgtype.UUID{peerA, peerB} {
		name := []string{"Nara Serum", "Nara Serum Mini"}[index]
		request("POST", peerPath, other, origin, `{"id":"`+peer.String()+`","name":"`+name+`","category":"Face Care"}`, 201)
	}
	compareBody := func(peer pgtype.UUID, revision string) string {
		return `{"competitor_product_id":"` + peer.String() + `","revision":` + revision + `}`
	}
	request("PUT", comparisonPath, owner, origin, compareBody(duplicateProductID, "0"), 404)
	request("PUT", comparisonPath, other, origin, compareBody(peerA, "0"), 204)
	request("PUT", comparisonPath, owner, origin, compareBody(peerB, "0"), 409)
	tmp := request("GET", comparisonPath+"?competitor_product_id="+peerB.String(), other, origin, "", 200)
	if !strings.Contains(tmp.Body.String(), `"default_competitor_product_id":"`+peerA.String()+`"`) ||
		!strings.Contains(tmp.Body.String(), `"name":"Nara Serum Mini"`) {
		t.Fatalf("temporary comparator changed the default or returned the wrong product: %s", tmp.Body)
	}
	saved := request("GET", comparisonPath, owner, origin, "", 200)
	if !strings.Contains(saved.Body.String(), `"name":"Nara Serum"`) {
		t.Fatalf("default comparator did not persist: %s", saved.Body)
	}
	var observationID pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT gen_random_uuid()").Scan(&observationID); err != nil {
		t.Fatal(err)
	}
	benchmarkListings := "/" + id.String() + "/benchmark-listings"
	observation := `{"id":"` + observationID.String() + `","kind":"peer","product_id":"` + peerA.String() +
		`","observed_at":"2025-01-10T10:00:00+07:00","marketplace":"shopee","variant":"Mini","source_url":"https://example.test/listing/123","normal_price":"40000","promo_price":"30000","packaging":{"amount_per_unit":"10.0","unit":"ml","units_per_pack":1,"concentration":"EdP","tester":false}}`
	request("POST", benchmarkListings, stranger, origin, observation, 404)
	request("POST", benchmarkListings, other, "https://example.test", observation, 403)
	request("POST", benchmarkListings, other, origin, strings.Replace(observation, "30000", "50000", 1), 400)
	request("POST", benchmarkListings, other, origin, strings.Replace(observation, peerA.String(), productID.String(), 1), 404)
	request("POST", benchmarkListings, other, origin, observation, 201)
	request("POST", benchmarkListings, other, origin, observation, 200)
	request("POST", benchmarkListings, owner, origin, strings.Replace(observation, "30000", "29000", 1), 409)
	var listingAmount string
	if err := pool.QueryRow(ctx, `SELECT evidence->'packaging'->>'amount_per_unit'
		FROM benchmark_listing_observations WHERE workspace_id=$1 AND id=$2`, id, observationID).Scan(&listingAmount); err != nil || listingAmount != "10" {
		t.Fatalf("benchmark listing did not normalize its packaging: %q, %v", listingAmount, err)
	}

	targetsPath := monitoringPath + "/" + keywordRule.String() + "/competitor-targets"
	profileTarget := `{"competitor_id":"` + profile.String() + `"}`
	productTarget := `{"competitor_id":"` + profile.String() + `","competitor_product_id":"` + peerA.String() + `"}`
	targetsPayload := `{"revision":1,"targets":[` + profileTarget + "," + productTarget + `]}`
	request("PUT", targetsPath, stranger, origin, targetsPayload, 404)
	request("PUT", targetsPath, owner, "https://example.test", targetsPayload, 403)
	request("PUT", targetsPath, owner, origin, `{"revision":1,"targets":[`+profileTarget+","+profileTarget+`]}`, 400)
	request("PUT", targetsPath, other, origin, targetsPayload, 204)
	request("PUT", targetsPath, owner, origin, targetsPayload, 409)
	withTargets := request("GET", monitoringPath, owner, origin, "", 200)
	if !strings.Contains(withTargets.Body.String(), `"competitor_name":"Nara"`) ||
		!strings.Contains(withTargets.Body.String(), `"product_name":"Nara Serum"`) {
		t.Fatalf("monitoring did not return both competitor scopes: %s", withTargets.Body)
	}
	request("DELETE", peerPath+"/"+peerA.String()+"?revision=1", owner, origin, "", 204)
	request("PUT", targetsPath, owner, origin, `{"revision":2,"targets":[`+productTarget+`]}`, 404)
	inactiveTarget := request("GET", monitoringPath, owner, origin, "", 200)
	if !strings.Contains(inactiveTarget.Body.String(), `"available":false`) {
		t.Fatalf("archived product should be unavailable as a monitoring target: %s", inactiveTarget.Body)
	}
	request("PUT", targetsPath, owner, origin, `{"revision":2,"targets":[`+profileTarget+`]}`, 204)
	var historicalTargets int
	if err := pool.QueryRow(ctx, "SELECT jsonb_array_length(snapshot->'competitor_targets') FROM monitoring_rule_revisions WHERE workspace_id = $1 AND rule_id = $2 AND revision = 2",
		id, keywordRule).Scan(&historicalTargets); err != nil || historicalTargets != 2 {
		t.Fatalf("expected prior revision to retain two targets, got %d: %v", historicalTargets, err)
	}
	archivedComparison := request("GET", comparisonPath, owner, origin, "", 200)
	if !strings.Contains(archivedComparison.Body.String(), `"default_status":"archived"`) || !strings.Contains(archivedComparison.Body.String(), `"selected":null`) {
		t.Fatalf("archived comparator should require replacement: %s", archivedComparison.Body)
	}
	request("PUT", comparisonPath, owner, origin, compareBody(peerB, "1"), 204)
	var firstComparator pgtype.UUID
	if err := pool.QueryRow(ctx, "SELECT competitor_product_id FROM catalog_comparison_revisions WHERE workspace_id = $1 AND product_id = $2 AND revision = 1",
		id, productID).Scan(&firstComparator); err != nil || firstComparator != peerA {
		t.Fatalf("original comparison lost its revision: %s, %v", firstComparator.String(), err)
	}

	request("PATCH", editorPath, owner, origin, `{"role":"viewer"}`, 204)
	request("GET", comparisonPath+"?competitor_product_id="+peerB.String(), other, origin, "", 200)
	request("PUT", comparisonPath, other, origin, compareBody(peerB, "2"), 403)
	request("PUT", targetsPath, other, origin, `{"revision":3,"targets":[]}`, 403)
	request("GET", productsPath, other, origin, "", 200)
	request("GET", monitoringPath, other, origin, "", 200)
	request("DELETE", monitoringPath+"/"+keywordRule.String()+"?revision=1", other, origin, "", 403)
	request("PATCH", productPath, other, origin, renameBody, 403)
	request("DELETE", productPath+"?revision=1", owner, origin, "", 409)
	request("DELETE", productPath+"?revision=2", owner, origin, "", 204)
	request("GET", productPath+"/variants", other, origin, "", 404)
	activeRules := request("GET", monitoringPath, owner, origin, "", 200)
	var remainingRules []monitoringRule
	if err := json.Unmarshal(activeRules.Body.Bytes(), &remainingRules); err != nil || len(remainingRules) != 1 || remainingRules[0].ID != keywordRule {
		t.Fatalf("product archive must archive only its own monitoring rules: %s, %v", activeRules.Body, err)
	}
	var cascadeArchived bool
	if err := pool.QueryRow(ctx, "SELECT archived_at IS NOT NULL FROM catalog_listings WHERE workspace_id = $1 AND id = $2", id, listingB).Scan(&cascadeArchived); err != nil || !cascadeArchived {
		t.Fatalf("product archive must also retire its active listing: %v, %v", cascadeArchived, err)
	}
	request("GET", storesPath, other, origin, "", 200)
	request("POST", storesPath, other, origin, storePayload(catalogID), 403)
	request("PATCH", storesPath+"/"+secondCatalogID.String(), other, origin, `{"status":"paused","revision":1}`, 403)
	viewerWorkspace := request("GET", "/"+id.String(), other, origin, "", 200)
	if !strings.Contains(viewerWorkspace.Body.String(), `"role":"viewer"`) {
		t.Fatalf("role change was not applied: %s", viewerWorkspace.Body)
	}

	newID := func(sql string, args ...any) pgtype.UUID {
		t.Helper()
		var result pgtype.UUID
		if err := pool.QueryRow(ctx, sql, args...).Scan(&result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	const storeSQL = "INSERT INTO store_connections (workspace_id, platform, name) VALUES ($1, 'shopee', $2) RETURNING id"
	const taskSQL = "INSERT INTO conversation_tasks (workspace_id, store_id, assignee_id, status) VALUES ($1, $2, $3, 'assigned') RETURNING id"
	storeA := newID(storeSQL, id, "Store A")
	storeB := newID(storeSQL, id, "Store B")
	anotherWorkspace := newID("INSERT INTO workspaces (name, dataset_mode) VALUES ('Other tenant', 'actual') RETURNING id")
	t.Cleanup(func() {
		if _, err := pool.Exec(context.Background(), "DELETE FROM workspaces WHERE id = $1", anotherWorkspace); err != nil {
			t.Error(err)
		}
	})
	foreignStore := newID(storeSQL, anotherWorkspace, "Foreign Store")
	taskA := newID(taskSQL, id, storeA, editorID)
	taskB := newID(taskSQL, id, storeB, editorID)
	otherAssignee := newID(taskSQL, id, storeA, ownerID)

	grantPath := editorPath + "/store-grants/"
	taskPath := "/" + id.String() + "/assigned-tasks/"
	storeGrant := grantPath + storeA.String()
	request("PUT", grantPath+foreignStore.String(), owner, origin, "", 404)
	request("GET", "/"+id.String(), other, origin, "", 200)
	request("PUT", storeGrant, other, origin, "", 403)
	request("GET", taskPath+taskA.String(), other, origin, "", 404)
	request("PUT", storeGrant, owner, origin, "", 204)
	request("PUT", storeGrant, owner, origin, "", 204)
	request("GET", taskPath+taskA.String(), other, origin, "", 200)
	request("GET", taskPath+taskB.String(), other, origin, "", 404)
	request("GET", taskPath+otherAssignee.String(), other, origin, "", 404)
	request("GET", "/"+anotherWorkspace.String()+"/assigned-tasks/"+taskA.String(), other, origin, "", 404)
	request("GET", "/"+id.String(), other, origin, "", 404)
	request("GET", membersPath, other, origin, "", 404)

	request("DELETE", storeGrant, owner, origin, "", 204)
	request("GET", taskPath+taskA.String(), other, origin, "", 404)
	var status string
	if err := pool.QueryRow(ctx, "SELECT status FROM conversation_tasks WHERE workspace_id = $1 AND id = $2", id, taskA).Scan(&status); err != nil || status != "needs_reassignment" {
		t.Fatalf("revocation should flag the assigned task, got %q: %v", status, err)
	}
	request("PUT", storeGrant, owner, origin, "", 204)
	request("GET", taskPath+taskA.String(), other, origin, "", 404)
	freshTask := newID(taskSQL, id, storeA, editorID)
	request("GET", taskPath+freshTask.String(), other, origin, "", 200)
	request("PUT", grantPath+storeB.String(), owner, origin, "", 204)
	request("GET", taskPath+taskB.String(), other, origin, "", 200)
	request("DELETE", storesPath+"/"+storeB.String()+"?revision=1", owner, origin, "", 204)
	request("GET", taskPath+taskB.String(), other, origin, "", 404)
	request("PUT", grantPath+storeB.String(), owner, origin, "", 404)
	request("DELETE", editorPath, owner, origin, "", 204)
	request("GET", taskPath+freshTask.String(), other, origin, "", 404)
	request("GET", "/"+id.String(), other, origin, "", 404)
	request("PATCH", editorPath, owner, origin, `{"role":"editor"}`, 404)
	active := request("GET", membersPath, owner, origin, "", 200)
	members = nil
	if err := json.Unmarshal(active.Body.Bytes(), &members); err != nil || len(members) != 1 || members[0].UserID != ownerID {
		t.Fatalf("revoked member still listed: %s, %v", active.Body, err)
	}

}
