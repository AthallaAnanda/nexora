package connectors

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/rivertype"
)

func TestReviewFeedRejectsUnscopedRecords(t *testing.T) {
	tests := []struct{ name, marketplace, account, listing, visibility, id string }{
		{"wrong marketplace", "tiktok_shop", "catalog", "listing", `false`, "r1"},
		{"wrong account", "tokopedia", "other", "listing", `false`, "r1"},
		{"missing listing", "tokopedia", "catalog", "", `false`, "r1"},
		{"missing visibility", "tokopedia", "catalog", "listing", `null`, "r1"},
		{"mismatched identity", "tokopedia", "catalog", "listing", `false`, "r2"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				fmt.Fprintf(w, `{"account":%q,"records":[{"stream":"reviews","source_id":"r1","source_updated_at":"2026-12-02T10:00:00Z","payload":{"marketplace":%q,"source_review_id":%q,"source_listing_id":%q,"published_at":"2026-12-01T10:00:00Z","hidden":%s}}],"next_checkpoint":"checkpoint"}`, tc.account, tc.marketplace, tc.id, tc.listing, tc.visibility)
			}))
			defer server.Close()
			base, _ := url.Parse(server.URL)
			feed, err := makeFeed(profileConfig{Adapter: "marketplace_reviews", Platform: "tokopedia", Account: "catalog", Streams: []string{"reviews"}}, base, "fixture")
			if err != nil {
				t.Fatal(err)
			}
			page, err := feed.Fetch(context.Background(), "", "")
			failure, ok := err.(*feedError)
			if !ok || failure.code != "INVALID_PROVIDER_RESPONSE" || page.NextCheckpoint != "" || len(page.Records) != 0 {
				t.Fatalf("invalid feed advanced: %+v %v", page, err)
			}
		})
	}
}

func TestMarketplaceReviewProfileWithoutCredentials(t *testing.T) {
	t.Setenv("TEST_REVIEW_WITHOUT_TOKEN", "")
	registry, err := LoadRegistry(`[{"workspace_id":"00000000-0000-4000-8000-000000000001","id":"reviews","adapter":"marketplace_reviews","platform":"tiktok_shop","account":"seller","endpoint":"http://127.0.0.1:19011/reviews","token_env":"TEST_REVIEW_WITHOUT_TOKEN","streams":["reviews"]}]`)
	if err != nil {
		t.Fatal(err)
	}
	var workspace pgtype.UUID
	_ = workspace.Scan("00000000-0000-4000-8000-000000000001")
	if profile, ok := registry.Lookup(workspace, "reviews"); !ok || profile.Ready() {
		t.Fatalf("expected a provisioned profile waiting for credentials: %+v", profile)
	}
}

func TestMarketplaceReviewPreservesMissingRating(t *testing.T) {
	record := Record{Stream: "reviews", SourceID: "1", SourceUpdatedAt: time.Date(2026, 12, 3, 0, 0, 0, 0, time.UTC),
		Payload: json.RawMessage(`{"marketplace":"tokopedia","source_review_id":"1","source_listing_id":"2","published_at":"2026-12-02T07:00:00+07:00","hidden":false,"rating":0,"text":"text only","verified_purchase":false}`)}
	if err := normalizeMarketplaceReview(&record, "tokopedia"); err != nil {
		t.Fatal(err)
	}
	payload := string(record.Payload)
	if strings.Contains(payload, `"rating"`) || !strings.Contains(payload, `"text":"text only"`) ||
		!strings.Contains(payload, `"published_at":"2026-12-02T00:00:00Z"`) || !strings.Contains(payload, `"verified_purchase":false`) {
		t.Fatalf("unexpected review projection: %s", payload)
	}
}

func TestMarketplaceReviewsPublishChannelsIndependently(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires migrated PostgreSQL")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	id := func(sql string) pgtype.UUID {
		t.Helper()
		var result pgtype.UUID
		if err := pool.QueryRow(ctx, sql).Scan(&result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	actor := id("INSERT INTO identity_users (issuer, subject, email, display_name) VALUES ('review-test', gen_random_uuid()::text, '', '') RETURNING id")
	defer exec("DELETE FROM identity_users WHERE id = $1", actor)
	workspace := id("INSERT INTO workspaces (name, dataset_mode) VALUES ('Marketplace review feed test', 'simulated') RETURNING id")
	defer exec("DELETE FROM workspaces WHERE id = $1", workspace)
	var rejectTokopedia atomic.Bool
	checkpoint := func(profile string) (status, cursor string) {
		t.Helper()
		err := pool.QueryRow(ctx, "SELECT status, checkpoint FROM source_connections WHERE workspace_id=$1 AND profile=$2", workspace, profile).Scan(&status, &cursor)
		if err != nil {
			t.Fatal(err)
		}
		return status, cursor
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		account := r.URL.Query().Get("account")
		platform := strings.TrimPrefix(account, "seller-")
		if r.Header.Get("Authorization") != "Bearer fixture" || r.URL.Query().Get("streams") != "reviews" ||
			(platform != "tiktok_shop" && platform != "tokopedia") {
			t.Error("unexpected feed request")
			w.WriteHeader(400)
			return
		}
		write := func(next, checkpoint string, records ...Record) {
			_ = json.NewEncoder(w).Encode(Page{Account: account, Records: records, NextCursor: next, NextCheckpoint: checkpoint})
		}
		record := func(day int, platform string, hidden bool, rating int) Record {
			return Record{
				Stream: "reviews", SourceID: "review-1", SourceUpdatedAt: time.Date(2026, 12, day, 10, 0, 0, 0, time.UTC),
				Payload: json.RawMessage(fmt.Sprintf(`{"marketplace":%q,"source_review_id":"review-1","source_listing_id":"listing-1","published_at":"2026-12-01T10:00:00Z","hidden":%t,"rating":%d,"text":"source text","variant_id":"sku-1","reviewer_visibility":"masked","buyer_name":"private","reviewer_profile":{"url":"private"}}`, platform, hidden, rating)),
			}
		}
		switch r.URL.Query().Get("checkpoint") {
		case "":
			write("", "first", record(1, platform, false, 5))
		case "first":
			if r.URL.Query().Get("cursor") == "" {
				write("next", "", record(3, platform, true, 2))
				return
			}
			var revision int
			if err := pool.QueryRow(ctx, "SELECT revision FROM source_records WHERE workspace_id=$1 AND profile=$2 AND source_id='review-1'", workspace, platform).Scan(&revision); err != nil || revision != 1 {
				t.Errorf("new page appeared before publication: revision=%d, error=%v", revision, err)
			}
			if rejectTokopedia.Load() && platform == "tokopedia" {
				write("", "second", record(2, "tiktok_shop", false, 4))
				return
			}
			write("", "second", record(2, platform, false, 0))
		default:
			t.Error("unexpected checkpoint")
			w.WriteHeader(400)
		}
	}))
	defer server.Close()

	t.Setenv("TEST_MARKETPLACE_REVIEW_TOKEN", "fixture")
	config := func(platform string) string {
		return fmt.Sprintf(`{"workspace_id":%q,"id":%q,"adapter":"marketplace_reviews","platform":%q,"account":%q,"endpoint":%q,"token_env":"TEST_MARKETPLACE_REVIEW_TOKEN","streams":["reviews"]}`,
			workspace.String(), platform, platform, "seller-"+platform, server.URL)
	}
	registry, err := LoadRegistry("[" + config("tiktok_shop") + "," + config("tokopedia") + "]")
	if err != nil {
		t.Fatal(err)
	}
	worker := Worker{Pool: pool, Registry: registry}
	run := func(profile Profile) {
		t.Helper()
		var generation int64
		var cycle pgtype.UUID
		err := pool.QueryRow(ctx, `UPDATE source_connections SET status='queued', cycle_id=gen_random_uuid(), cursor='', cycle_pages=0
			WHERE workspace_id=$1 AND profile=$2 RETURNING generation, cycle_id`, workspace, profile.ID).Scan(&generation, &cycle)
		if err != nil {
			t.Fatal(err)
		}
		job := river.Job[SyncArgs]{JobRow: &rivertype.JobRow{Attempt: 1, MaxAttempts: 1},
			Args: SyncArgs{WorkspaceID: workspace, Profile: profile.ID, Generation: generation, CycleID: cycle}}
		if err := worker.Work(ctx, &job); err != nil {
			t.Fatal(err)
		}
	}
	assertRecord := func(profile string, revision int, hidden bool) {
		t.Helper()
		var payload []byte
		var actualRevision int
		if err := pool.QueryRow(ctx, "SELECT revision,payload FROM source_records WHERE workspace_id=$1 AND profile=$2 AND source_id='review-1'", workspace, profile).Scan(&actualRevision, &payload); err != nil {
			t.Fatal(err)
		}
		var fields map[string]any
		if err := json.Unmarshal(payload, &fields); err != nil {
			t.Fatal(err)
		}
		if actualRevision != revision || fields["marketplace"] != profile || fields["hidden"] != hidden || strings.Contains(string(payload), "private") {
			t.Fatalf("unexpected published revision %d: %s", actualRevision, payload)
		}
		if hidden && (fields["text"] != nil || fields["rating"] != nil || fields["variant_id"] != nil || fields["reviewer_visibility"] != nil) {
			t.Fatalf("hidden review exposed optional fields: %s", payload)
		}
	}
	for _, profile := range registry.List(workspace) {
		exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by) VALUES($1,$2,$3,$4,$5)`,
			workspace, profile.ID, profile.Platform, profile.Binding, actor)
		run(profile)
		assertRecord(profile.ID, 1, false)
	}
	tiktok, _ := registry.Lookup(workspace, "tiktok_shop")
	tokopedia, _ := registry.Lookup(workspace, "tokopedia")
	run(tiktok)
	assertRecord(tiktok.ID, 2, true)
	rejectTokopedia.Store(true)
	run(tokopedia)
	if status, cp := checkpoint(tokopedia.ID); status != "failed" || cp != "first" {
		t.Fatalf("invalid channel changed checkpoint: %s %s", status, cp)
	}
	assertRecord(tokopedia.ID, 1, false)
	// A queued cycle clears the staging rows left by the invalid attempt.
	exec("DELETE FROM source_cycle_records WHERE workspace_id=$1 AND profile=$2", workspace, tokopedia.ID)
	rejectTokopedia.Store(false)
	run(tokopedia)
	assertRecord(tokopedia.ID, 2, true)
	if status, cp := checkpoint(tokopedia.ID); status != "ready" || cp != "second" {
		t.Fatalf("valid retry did not advance checkpoint: %s %s", status, cp)
	}

	exec("UPDATE source_connections SET active=false, status='disconnected' WHERE workspace_id=$1 AND profile=$2", workspace, tokopedia.ID)
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	var visible int
	if err := tx.QueryRow(ctx, "SELECT count(*) FROM source_records WHERE workspace_id=$1 AND stream='reviews'", workspace).Scan(&visible); err != nil || visible != 1 {
		t.Fatalf("revocation leaves %d visible reviews, error=%v", visible, err)
	}
}
