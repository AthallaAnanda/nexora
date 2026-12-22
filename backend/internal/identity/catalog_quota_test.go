package identity

import (
	"context"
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

func TestCatalogQuotaConcurrentActivation(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires a migrated PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	id := func(query string) pgtype.UUID {
		t.Helper()
		var id pgtype.UUID
		if err := pool.QueryRow(ctx, query).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	owner := id("INSERT INTO identity_users (issuer, subject, email, display_name) VALUES ('quota-test', gen_random_uuid()::text, '', '') RETURNING id")
	workspace := id("INSERT INTO workspaces (name, dataset_mode) VALUES ('Quota test', 'simulated') RETURNING id")
	defer func() {
		for _, item := range []struct {
			sql string
			id  pgtype.UUID
		}{
			{"DELETE FROM workspaces WHERE id = $1", workspace},
			{"DELETE FROM identity_users WHERE id = $1", owner},
		} {
			if _, err := pool.Exec(context.Background(), item.sql, item.id); err != nil {
				t.Error(err)
			}
		}
	}()
	if _, err := pool.Exec(ctx, "INSERT INTO workspace_memberships VALUES ($1, $2, 'owner', NULL, false)", workspace, owner); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, "INSERT INTO workspace_catalog_limits VALUES ($1, 'stores', 1), ($1, 'monitoring_terms', 1)", workspace); err != nil {
		t.Fatal(err)
	}
	var brand pgtype.UUID
	if err := pool.QueryRow(ctx, "INSERT INTO catalog_brands VALUES ($1, gen_random_uuid(), 'Luma') RETURNING id", workspace).Scan(&brand); err != nil {
		t.Fatal(err)
	}

	q := platformdb.New(pool)
	token := randomToken()
	if err := q.CreateSession(ctx, platformdb.CreateSessionParams{TokenHash: digest(token), UserID: owner, ExpiresAt: expiresIn(time.Hour)}); err != nil {
		t.Fatal(err)
	}
	const origin = "http://127.0.0.1:5173"
	router := (&Handler{pool: pool, queries: q, origin: origin}).WorkspaceRoutes()
	workspacePath := "/" + workspace.String()
	request := func(method, path, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, workspacePath+path, strings.NewReader(body)).WithContext(ctx)
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		return res
	}
	require := func(res *httptest.ResponseRecorder, code int) {
		t.Helper()
		if res.Code != code {
			t.Fatalf("got HTTP %d, expected %d: %s", res.Code, code, res.Body)
		}
	}
	newStore := func(name string) string {
		return fmt.Sprintf(`{"id":%q,"name":%q,"platform":"shopee"}`, id("SELECT gen_random_uuid()").String(), name)
	}

	results := make(chan *httptest.ResponseRecorder, 2)
	payloadA, payloadB := newStore("Store A"), newStore("Store B")
	go func() { results <- request(http.MethodPost, "/stores", payloadA) }()
	go func() { results <- request(http.MethodPost, "/stores", payloadB) }()
	var winner catalogStore
	for range 2 {
		result := <-results
		switch result.Code {
		case http.StatusCreated:
			if winner.ID.Valid || json.Unmarshal(result.Body.Bytes(), &winner) != nil {
				t.Fatalf("expected one created store: %s", result.Body)
			}
		case http.StatusConflict:
			if !strings.Contains(result.Body.String(), `"code":"QUOTA_EXCEEDED"`) || !strings.Contains(result.Body.String(), `"used":1`) {
				t.Fatalf("expected quota conflict with current usage, got %s", result.Body)
			}
		default:
			t.Fatalf("unexpected catalog status %d: %s", result.Code, result.Body)
		}
	}
	if !winner.ID.Valid {
		t.Fatal("neither concurrent request created a store")
	}
	editPath := "/stores/" + winner.ID.String()
	require(request(http.MethodPatch, editPath, `{"revision":1,"status":"paused"}`), 200)
	require(request(http.MethodPost, "/stores", newStore("Replacement")), 201)
	require(request(http.MethodPatch, editPath, `{"revision":2,"status":"active"}`), 409)
	require(request(http.MethodPatch, editPath, `{"revision":2,"name":"Paused store"}`), 200)

	rule := func(platform, term, kind string) string {
		return fmt.Sprintf(`{"id":%q,"brand_id":%q,"kind":%q,"platform":%q,"term":%q,"active":true}`,
			id("SELECT gen_random_uuid()").String(), brand.String(), kind, platform, term)
	}
	require(request(http.MethodPost, "/monitoring-rules", rule("x", "Serum A", "keyword")), 201)
	require(request(http.MethodPost, "/monitoring-rules", rule("instagram", " SERUM   A ", "keyword")), 201)
	require(request(http.MethodPost, "/monitoring-rules", rule("instagram", "#SerumA", "hashtag")), 409)
	usage := request(http.MethodGet, "/catalog-usage", "")
	require(usage, 200)
	for _, expected := range []string{
		`{"unit":"monitoring_terms","used":1,"limit":1}`,
		`{"unit":"stores","used":1,"limit":1}`,
		`{"unit":"brands","used":1,"limit":null}`,
	} {
		if !strings.Contains(usage.Body.String(), expected) {
			t.Fatalf("missing usage %s in %s", expected, usage.Body)
		}
	}
}
