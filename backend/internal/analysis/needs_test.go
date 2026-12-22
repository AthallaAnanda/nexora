package analysis

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestNeedsSeparatesDemandAndSatisfactionAndDeduplicatesOverlap(t *testing.T) {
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
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(context.Background())
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	id := func(query string, args ...any) pgtype.UUID {
		t.Helper()
		var result pgtype.UUID
		if err := tx.QueryRow(ctx, query, args...).Scan(&result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	actor := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('needs-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Parfum Mini','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'editor')`, workspace, actor)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Luma') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,brand_id,id,name,category)
		VALUES ($1,$2,gen_random_uuid(),'Parfum Mini','Parfum') RETURNING id`, workspace, brand)
	variant := id(`INSERT INTO catalog_variants(workspace_id,product_id,id,name) VALUES ($1,$2,gen_random_uuid(),'Mini') RETURNING id`, workspace, product)
	store := id(`INSERT INTO store_connections(workspace_id,id,platform,name) VALUES ($1,gen_random_uuid(),'shopee','Toko A') RETURNING id`, workspace)
	exec(`INSERT INTO catalog_listings(workspace_id,id,product_id,store_id,variant_id,sku,external_listing_id)
		VALUES ($1,gen_random_uuid(),$2,$3,$4,'M10','shopee-mini')`, workspace, product, store, variant)
	rule := id(`INSERT INTO monitoring_rules(workspace_id,id,brand_id,product_id,kind,platform,term)
		VALUES ($1,gen_random_uuid(),$2,$3,'keyword','x','parfum') RETURNING id`, workspace, brand, product)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,synced_at)
		VALUES ($1,'needs-social','x','x-binding',$2,now()),($1,'needs-reviews','shopee','shopee-binding',$2,now())`, workspace, actor)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		SELECT $1::uuid,'needs-social',1,'posts',n::text,'2026-01-12'::timestamptz,jsonb_build_object(
			'created_at',CASE WHEN n=301 THEN '2026-01-05T12:00:00Z' ELSE '2026-01-10T12:00:00Z' END,
			'conversation_id',CASE WHEN n<=100 THEN '777' ELSE NULL END,
			'text',CASE
				WHEN n=1 THEN 'Ada yg mini ga kak? Parfum ini mau coba dulu buat dibawa traveling.'
				WHEN n<=24 OR n BETWEEN 101 AND 112 OR n=301 THEN 'Butuh ukuran mini parfum.'
				WHEN n=299 THEN 'Nggak butuh ukuran mini parfum.'
				WHEN n=300 THEN 'Ada mini di toko parfum.'
				ELSE 'Diskusi parfum.'
			END)
		FROM generate_series(1,301) n
		UNION ALL
		SELECT $1,'needs-reviews',1,'reviews',n::text,'2026-01-12'::timestamptz,jsonb_build_object(
			'published_at','2026-01-10T12:00:00Z','source_listing_id','shopee-mini','hidden',false,'rating',5,
			'text',CASE WHEN n<=48 THEN 'Ukurannya pas.' WHEN n<=52 THEN 'Ukurannya standar.'
				WHEN n<=60 THEN 'Ukurannya terlalu kecil.' WHEN n=61 THEN 'Ukurannya pas, tapi ukurannya terlalu kecil.'
				ELSE 'Pengiriman cepat.' END)
		FROM generate_series(1,100) n`, workspace)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','combined','2026-01-08','2026-01-14','Asia/Jakarta','completed',
			'{"evidence_count":401,"intelligence_version":"id-needs-v1","discovery_store_count":1}') RETURNING id`, workspace, actor)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	captured, err := tx.Exec(ctx, CaptureSQL, workspace, run, []SocialProfile{
		{ID: "needs-social", Binding: "x-binding", Adapter: "x", Streams: []string{"posts"}},
	})
	if err != nil || captured.RowsAffected() != 401 {
		t.Fatalf("captured %d records: %v", captured.RowsAffected(), err)
	}
	exec(CaptureBenchmarkCatalogSQL, workspace, run)

	type reviewCounts struct{ Total, Classified, Positive, Neutral, Negative, Conflicting int }
	type result struct {
		Mentions struct{ Total, Labeled, Overlap, Mini int }
		Reviews  *reviewCounts
		Segments []struct {
			ID, Quote string
			Count     int
		}
	}
	read := func(productID, excluded, excludedPlatform string) result {
		t.Helper()
		var raw json.RawMessage
		var got result
		err := tx.QueryRow(ctx, NeedsSQL, workspace, run, productID, "x", rule.String(), excluded, excludedPlatform, "shopee").Scan(&raw)
		if err != nil || json.Unmarshal(raw, &got) != nil {
			t.Fatalf("read needs: %s (%v)", raw, err)
		}
		return got
	}
	got := read(product.String(), "", "")
	if got.Mentions.Total != 300 || got.Mentions.Mini != 36 || got.Mentions.Labeled != 1 || got.Mentions.Overlap != 1 ||
		got.Reviews == nil || *got.Reviews != (reviewCounts{100, 60, 48, 4, 8, 1}) ||
		len(got.Segments) != 4 || got.Segments[0].Count != 1 || got.Segments[1].Count != 1 || got.Segments[0].Quote != got.Segments[1].Quote {
		t.Fatalf("unexpected counts: %+v, review counts: %+v", got, got.Reviews)
	}
	adjusted := read(product.String(), "777", "x")
	if adjusted.Mentions.Total != 200 || adjusted.Mentions.Mini != 12 || adjusted.Reviews == nil || *adjusted.Reviews != *got.Reviews {
		t.Fatalf("excluding a conversation changed the wrong sample: %+v", adjusted)
	}
	if all := read("", "", ""); all.Reviews != nil || all.Mentions.Mini != 36 {
		t.Fatalf("unexpected marketplace sample without a product: %+v", all)
	}
	checkEvidence := func(kind, platform, aspect string, expected int, scope *TrendEvidenceFilter) {
		t.Helper()
		var raw json.RawMessage
		err := tx.QueryRow(ctx, EvidenceSQL, workspace, run, kind, product.String(), "", "", "", "", int64(0),
			"", "", "", platform, "", "latest", aspect, false, "", "", 1, nil, scope, nil).Scan(&raw)
		var page struct{ Total int }
		if err != nil || json.Unmarshal(raw, &page) != nil || page.Total != expected {
			t.Fatalf("evidence for %s differs from the sample: %s (%v)", aspect, raw, err)
		}
	}
	checkEvidence("mention", "x", "demand-mini", 12, &TrendEvidenceFilter{Rule: rule.String(), ExcludeThread: "777", ExcludePlatform: "x"})
	checkEvidence("mention", "x", "need-overlap", 1, nil)
	checkEvidence("review", "shopee", "size-negative", 8, nil)
	checkEvidence("review", "shopee", "size-conflict", 1, nil)
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE analysis_evidence SET intelligence_labels=NULL WHERE workspace_id=$1 AND run_id=$2 AND kind='review'`, workspace, run)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	noLabels := read(product.String(), "", "")
	if noLabels.Mentions.Mini != 36 || noLabels.Reviews == nil || noLabels.Reviews.Classified != 0 || noLabels.Reviews.Total != 100 {
		t.Fatalf("removing aspect labels erased demand or inflated satisfaction: %+v", noLabels)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET authorization_blocked=true WHERE workspace_id=$1 AND profile='needs-reviews'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	var raw json.RawMessage
	if err := tx.QueryRow(ctx, NeedsSQL, workspace, run, product.String(), "", "", "", "", "").Scan(&raw); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("run remained visible after source authorization was revoked: %v", err)
	}
}
