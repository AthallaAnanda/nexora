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

func TestListingChecksUseAttributedQuestionsAndImmutableCatalog(t *testing.T) {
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
		VALUES ('listing-checks-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Listing checks fixture','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'editor')`, workspace, actor)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Luma') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,brand_id,id,name,category)
		VALUES ($1,$2,gen_random_uuid(),'Parfum Mini','Beauty') RETURNING id`, workspace, brand)
	variant := id(`INSERT INTO catalog_variants(workspace_id,product_id,id,name,packaging)
		VALUES ($1,$2,gen_random_uuid(),'Mini','{"amount_per_unit":"10","unit":"ml","units_per_pack":1,"concentration":"EdP","tester":false}') RETURNING id`, workspace, product)
	storeA := id(`INSERT INTO store_connections(workspace_id,id,name,platform)
		VALUES ($1,gen_random_uuid(),'Toko A','shopee') RETURNING id`, workspace)
	storeB := id(`INSERT INTO store_connections(workspace_id,id,name,platform)
		VALUES ($1,gen_random_uuid(),'Toko B','shopee') RETURNING id`, workspace)
	tiktok := id(`INSERT INTO store_connections(workspace_id,id,name,platform)
		VALUES ($1,gen_random_uuid(),'Toko TikTok','tiktok_shop') RETURNING id`, workspace)
	tokopedia := id(`INSERT INTO store_connections(workspace_id,id,name,platform)
		VALUES ($1,gen_random_uuid(),'Toko Tokopedia','tokopedia') RETURNING id`, workspace)
	exec(`INSERT INTO catalog_listings(workspace_id,id,product_id,store_id,variant_id,sku,external_listing_id)
		VALUES ($1,gen_random_uuid(),$2,$3,$5,'MINI','12'),($1,gen_random_uuid(),$2,$4,$5,'MINI','12'),
		       ($1,gen_random_uuid(),$2,$4,$5,'SINGLE','13'),($1,gen_random_uuid(),$2,$6,$5,'MINI','listing-tiktok'),
		       ($1,gen_random_uuid(),$2,$7,$5,'MINI','12')`, workspace, product, storeA, storeB, variant, tiktok, tokopedia)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,status,synced_at)
		SELECT $1,p,'shopee',p,$2,'ready',now() FROM unnest(ARRAY['a-review','a-catalog','b-review']) p`, workspace, actor)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,status,synced_at)
		SELECT $1,p,channel,p,$2,'ready',now()
		FROM (VALUES ('tts-catalog','tiktok_shop'),('tts-review','tiktok_shop'),('toped-catalog','tokopedia'),('toped-review','tokopedia')) x(p,channel)`, workspace, actor)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		SELECT $1::uuid,profile,1,'reviews',ref,'2026-01-12'::timestamptz,jsonb_build_object(
			'published_at','2026-01-10T12:00:00Z','source_listing_id',listing_id,'hidden',false,'text',body)
		FROM (VALUES
		  ('a-review','101','12','Isinya berapa ml?'),
		  ('a-review','102','12','Ukuran berapa ya? Pakainya gimana?'),
		  ('a-review','103','12','Aromanya enak.'),
		  ('a-review','104','12','Dipakai kapan? Komposisinya apa saja?'),
		  ('a-review','105','12','Mengandung apa?'),
		  ('b-review','201','12','Berapa ml ini?'),
		  ('b-review','202','12','Ukuran apa saja?'),
		  ('b-review','203','13','Isinya berapa?'),
		  ('b-review','204','12','Bagaimana cara pakainya?'),
		  ('b-review','205','12','Dipakai berapa kali?')
		) review(profile,ref,listing_id,body)
		UNION ALL
		SELECT $1,'a-catalog',1,'catalog','12','2026-01-12','{
			"item_status":"NORMAL","item_name":"Parfum Mini EdP","description":"Isi botol 10,0 ml. Semprot, pada pakaian. Aroma minyak mawarwood.",
			"item_sku":"MINI","has_model":false,
			"attribute_list":[
				{"original_attribute_name":"Volume","attribute_value_list":[{"original_value_name":"10","value_unit":"ml"}]},
				{"original_attribute_name":"Cara Pakai","attribute_value_list":[{"original_value_name":"Semprot pada pakaian"}]},
				{"original_attribute_name":"Komposisi","attribute_value_list":[{"original_value_name":"Minyak mawar"}]}
			]}'::jsonb`, workspace)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		SELECT $1::uuid,profile,1,'reviews',ref,'2026-01-12'::timestamptz,jsonb_build_object(
			'published_at','2026-01-10T12:00:00Z','source_listing_id',listing_id,'hidden',false,'text',body)
		FROM (VALUES
			('tts-review','301','listing-tiktok','Isinya berapa ml?'),
			('tts-review','302','listing-tiktok','Berapa ml ya?'),
			('toped-review','401','12','Pakainya gimana?'),
			('toped-review','402','12','Dipakai kapan?'),
			('toped-review','403','999','Berapa ml isinya?'),
			('toped-review','404','999','Ukuran berapa?')
		) review(profile,ref,listing_id,body)
		UNION ALL SELECT $1,'tts-catalog',1,'product_content','999','2026-01-12','{
			"marketplace":"tiktok_shop","channel_present":true,"status":"ACTIVATE","title":"Parfum TikTok",
			"description_text":"Isi botol 10 ml.","skus":[{"seller_sku":"MINI"}]}'::jsonb
		UNION ALL SELECT $1,'toped-catalog',1,'product_content','999','2026-01-12','{
			"marketplace":"tokopedia","channel_present":true,"status":"ACTIVATE","title":"Parfum Tokopedia",
			"description_text":"Aroma floral.","skus":[{"seller_sku":"MINI"}],
			"attributes":[{"name":"Cara Pakai","values":[{"name":"Semprot pada pakaian"}]}]}'::jsonb`, workspace)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status)
		VALUES ($1,gen_random_uuid(),$2,'simulated','business','2026-01-01','2026-01-31','Asia/Jakarta','completed') RETURNING id`, workspace, actor)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	tag, err := tx.Exec(ctx, CaptureSQL, workspace, run, []SocialProfile{})
	if err != nil || tag.RowsAffected() != 16 {
		t.Fatalf("captured %d reviews (%v)", tag.RowsAffected(), err)
	}
	exec(`UPDATE analysis_runs SET inputs=jsonb_build_object('evidence_count',$3::bigint) WHERE workspace_id=$1 AND id=$2`, workspace, run, tag.RowsAffected())
	tag, err = tx.Exec(ctx, CaptureListingChecksSQL, workspace, run, []CommerceProfile{
		{ID: "a-review", Binding: "a-review", Account: "shop-a", Stream: "reviews", StoreID: storeA.String()},
		{ID: "a-catalog", Binding: "a-catalog", Account: "shop-a", Stream: "catalog"},
		{ID: "b-review", Binding: "b-review", Account: "shop-b", Stream: "reviews", StoreID: storeB.String()},
		{ID: "tts-review", Binding: "tts-review", Stream: "reviews"},
		{ID: "toped-review", Binding: "toped-review", Stream: "reviews"},
		{ID: "tts-catalog", Binding: "tts-catalog", Account: "tts-shop", Stream: "product_content", StoreID: tiktok.String(),
			ListingReference: "listing-tiktok", ListingReviewProfile: "tts-review", ListingReviewBinding: "tts-review", PartnerProductID: "999"},
		{ID: "toped-catalog", Binding: "toped-catalog", Account: "toped-shop", Stream: "product_content", StoreID: tokopedia.String(),
			ListingReference: "12", ListingReviewProfile: "toped-review", ListingReviewBinding: "toped-review", PartnerProductID: "999"},
	})
	if err != nil || tag.RowsAffected() != 7 {
		t.Fatalf("captured %d checks (%v)", tag.RowsAffected(), err)
	}
	type check struct {
		Store          string `json:"store_name"`
		Count          int    `json:"question_count"`
		Listing        string `json:"listing_reference"`
		Platform       string
		Topic          string
		Recommendation string
		Title          *string
		Attributes     []struct{ Name, Value string }
		Samples        []struct{ Reference, Body string }
	}
	read := func(after int64) (map[string]check, error) {
		t.Helper()
		var payload json.RawMessage
		if err := tx.QueryRow(ctx, ListingChecksSQL, workspace, run, product, after).Scan(&payload); err != nil {
			return nil, err
		}
		var page struct{ Records []check }
		if err := json.Unmarshal(payload, &page); err != nil {
			return nil, err
		}
		checks := map[string]check{}
		for _, row := range page.Records {
			checks[row.Store+"/"+row.Topic] = row
		}
		return checks, nil
	}
	checks, err := read(0)
	a, b := checks["Toko A/size"], checks["Toko B/size"]
	if err != nil || len(checks) != 7 || a.Count != 2 || a.Recommendation != "test_title" ||
		a.Title == nil || *a.Title != "Parfum Mini EdP" || len(a.Attributes) != 3 || a.Attributes[0].Value != "10 ml" ||
		len(a.Samples) != 2 || a.Samples[0].Body != "Isinya berapa ml?" ||
		b.Count != 2 || b.Recommendation != "manual_review" || b.Title != nil || len(b.Samples) != 2 {
		t.Fatalf("unexpected checks: %+v (%v)", checks, err)
	}
	usage, composition, manualUsage := checks["Toko A/usage"], checks["Toko A/composition"], checks["Toko B/usage"]
	if usage.Count != 2 || usage.Recommendation != "attribute_in_description" ||
		len(usage.Samples) != 2 || usage.Samples[0].Reference != "102" || usage.Samples[1].Reference != "104" ||
		composition.Count != 2 || composition.Recommendation != "review_description" ||
		len(composition.Samples) != 2 || composition.Samples[0].Reference != "104" || composition.Samples[1].Reference != "105" ||
		manualUsage.Count != 2 || manualUsage.Recommendation != "manual_review" || manualUsage.Title != nil {
		t.Fatalf("unexpected topic grouping and recommendations: %+v", checks)
	}
	tts, toped := checks["Toko TikTok/size"], checks["Toko Tokopedia/usage"]
	if tts.Platform != "tiktok_shop" || tts.Listing != "listing-tiktok" || tts.Count != 2 || tts.Recommendation != "test_title" ||
		tts.Title == nil || *tts.Title != "Parfum TikTok" ||
		toped.Platform != "tokopedia" || toped.Listing != "12" || toped.Count != 2 || toped.Recommendation != "review_description" ||
		toped.Title == nil || *toped.Title != "Parfum Tokopedia" || len(toped.Attributes) != 1 || toped.Attributes[0].Value != "Semprot pada pakaian" ||
		len(toped.Samples) != 2 || toped.Samples[0].Reference != "401" {
		t.Fatalf("unexpected Partner Center mapping: %+v and %+v", tts, toped)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE analysis_listing_checks SET content_reference=NULL WHERE workspace_id=$1 AND run_id=$2 AND platform='shopee'`, workspace, run)
	exec(`UPDATE source_records SET payload=payload || '{"item_name":"Parfum Mini 10 ml","description":"Minyak mawar"}',revision=2
		WHERE workspace_id=$1 AND profile='a-catalog'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	checks, err = read(0)
	if err != nil || checks["Toko A/size"].Recommendation != "test_title" ||
		checks["Toko A/composition"].Recommendation != "review_description" {
		t.Fatalf("live content changed a historical check: %+v (%v)", checks, err)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET authorization_blocked=true WHERE workspace_id=$1 AND profile='a-catalog'`, workspace)
	exec(`INSERT INTO source_record_revisions(workspace_id,profile,generation,stream,source_id,revision,cycle_id,source_updated_at,payload)
		VALUES ($1,'toped-catalog',1,'product_content','999',2,gen_random_uuid(),'2026-01-13','{"marketplace":"tokopedia","channel_present":false}')`, workspace)
	exec(`UPDATE source_records SET revision=3,source_updated_at='2026-01-14' WHERE workspace_id=$1 AND profile='toped-catalog'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	checks, err = read(0)
	if err != nil || len(checks) != 3 || checks["Toko B/size"].Recommendation != "manual_review" ||
		checks["Toko B/usage"].Recommendation != "manual_review" || checks["Toko TikTok/size"].Recommendation != "test_title" {
		t.Fatalf("revoked listing content stayed accessible: %+v (%v)", checks, err)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET authorization_blocked=true WHERE workspace_id=$1 AND profile='b-review'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if _, err := read(0); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("run with revoked review evidence stayed accessible: %v", err)
	}
}
