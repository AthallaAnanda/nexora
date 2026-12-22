package analysis

import (
	"context"
	"encoding/json"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestOpportunityUsesCatalogCoverageAndKeepsScopedMonitorHistory(t *testing.T) {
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
		VALUES ('opportunity-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Opportunity catalog','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'editor')`, workspace, actor)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Luma') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,brand_id,id,name,category)
		VALUES ($1,$2,gen_random_uuid(),'Parfum','Parfum') RETURNING id`, workspace, brand)
	run := func() pgtype.UUID {
		return id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
			VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-08','2026-01-14','Asia/Jakarta','completed',
				'{"evidence_count":0,"opportunity_catalog_version":"catalog-review-v1"}') RETURNING id`, workspace, actor)
	}
	capture := func(runID pgtype.UUID, profiles []OpportunityCatalogProfile) {
		t.Helper()
		if err := SetScope(ctx, tx, workspace); err != nil {
			t.Fatal(err)
		}
		exec("SELECT set_config('nexora.user_id',$1,true)", actor.String())
		exec(CaptureBenchmarkCatalogSQL, workspace, runID)
		exec(CaptureOpportunityStoresSQL, workspace, runID, profiles)
		exec(CaptureOpportunityListingsSQL, workspace, runID)
	}
	type outcome struct {
		Status     string
		CanConfirm bool `json:"can_confirm"`
		Unverified bool `json:"unverified_listings"`
		Stores     []struct {
			Name   string `json:"store_name"`
			Status string
		}
		Listings []struct {
			SKU, Match string
		}
		Events      []struct{ Action, Reason string }
		MonitorList []struct {
			Reason  string
			Filters map[string]string
		} `json:"monitor_list"`
	}
	read := func(runID, productID pgtype.UUID, amount, filters string) outcome {
		t.Helper()
		var raw json.RawMessage
		var got outcome
		err := tx.QueryRow(ctx, OpportunitySQL, workspace, runID, productID, amount, []byte(filters)).Scan(&raw)
		if err != nil || json.Unmarshal(raw, &got) != nil {
			t.Fatalf("read opportunity: %s (%v)", raw, err)
		}
		return got
	}
	withNoStores := run()
	capture(withNoStores, []OpportunityCatalogProfile{})
	if got := read(withNoStores, product, "10", "{}"); got.Status != "not-connected" || got.CanConfirm {
		t.Fatalf("research without stores: %+v", got)
	}
	exec("SET LOCAL ROLE NONE")
	manualStore := id(`INSERT INTO store_connections(workspace_id,id,platform,name)
		VALUES ($1,gen_random_uuid(),'website','Toko Manual') RETURNING id`, workspace)
	importStore := id(`INSERT INTO store_connections(workspace_id,id,platform,name)
		VALUES ($1,gen_random_uuid(),'shopee','Toko Shopee') RETURNING id`, workspace)
	list := func(store pgtype.UUID, name, amount string, pack int, sku, ref string) {
		t.Helper()
		variant := id(`INSERT INTO catalog_variants(workspace_id,product_id,id,name,packaging)
			VALUES ($1,$2,gen_random_uuid(),$3,jsonb_build_object('amount_per_unit',$4::text,'unit','ml',
				'units_per_pack',$5::integer,'concentration','EdP','tester',false)) RETURNING id`, workspace, product, name, amount, pack)
		exec(`INSERT INTO catalog_listings(workspace_id,id,product_id,store_id,variant_id,sku,external_listing_id)
			VALUES ($1,gen_random_uuid(),$2,$3,$4,$5,$6)`, workspace, product, store, variant, sku, ref)
	}
	list(manualStore, "Mini 10 ml", "10", 1, "M10", "manual-mini")
	list(manualStore, "Paket 15 ml", "15", 2, "B15", "manual-bundle")
	list(importStore, "Mini Shopee 10 ml", "10", 1, "S10", "123")
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,status)
		VALUES ($1,'fixture-catalog','shopee','fixture-bind',$2,'failed')`, workspace, actor)
	profiles := []OpportunityCatalogProfile{{Profile: "fixture-catalog", Binding: "fixture-bind", StoreID: importStore.String()}}
	withFailure := run()
	capture(withFailure, profiles)
	if got := read(withFailure, product, "10", "{}"); got.Status != "partial-import" || got.CanConfirm ||
		len(got.Stores) != 2 || got.Stores[1].Name != "Toko Shopee" || got.Stores[1].Status != "failed" || len(got.Listings) != 1 {
		t.Fatalf("failed store should be named while keeping valid mappings: %+v", got)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET status='ready',synced_at=now() WHERE workspace_id=$1 AND profile='fixture-catalog'`, workspace)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		VALUES ($1,'fixture-catalog',1,'catalog','123',now(),'{"item_status":"NORMAL","has_model":false,"item_sku":"S10"}')`, workspace)
	withCatalog := run()
	capture(withCatalog, profiles)
	if got := read(withCatalog, product, "10.0", "{}"); got.Status != "sku-matched" || len(got.Listings) != 2 || got.Listings[1].SKU != "S10" {
		t.Fatalf("expected verified SKUs from both stores: %+v", got)
	}
	if got := read(withCatalog, product, "15", "{}"); got.Status != "ambiguous-pair" || len(got.Listings) != 1 || got.Listings[0].Match != "check" {
		t.Fatalf("bundle was treated as a single unit: %+v", got)
	}
	if got := read(withCatalog, product, "20", "{}"); got.Status != "partial-import" || !got.CanConfirm || len(got.Listings) != 0 {
		t.Fatalf("absence without a completeness confirmation is not a market opportunity: %+v", got)
	}
	event := func(action, reason, filters string) {
		t.Helper()
		exec(`INSERT INTO analysis_opportunity_events (workspace_id,run_id,id,product_id,amount_ml,action,reason,filters,actor_id)
			VALUES ($1,$2,gen_random_uuid(),$3,20,$4,$5,$6::jsonb,$7)`, workspace, withCatalog, product, action, reason, []byte(filters), actor)
	}
	event("confirm_catalog", "Semua listing Parfum pada toko aktif diperiksa.", "{}")
	event("monitor", "Tunggu sampel percakapan baru.", `{"platform":"x"}`)
	if got := read(withCatalog, product, "20", "{}"); got.Status != "complete-no-match" || len(got.Events) != 1 ||
		len(got.MonitorList) != 1 || got.MonitorList[0].Filters["platform"] != "x" {
		t.Fatalf("catalog confirmation or monitor scope was lost: %+v", got)
	}
	if got := read(withCatalog, pgtype.UUID{}, "0", "{}"); len(got.MonitorList) != 1 {
		t.Fatalf("current run did not expose the list across scopes: %+v", got)
	}
	event("resume_review", "Bukti tambahan sudah diperiksa.", `{"platform":"x"}`)
	if got := read(withCatalog, product, "20", `{"platform":"x"}`); len(got.Events) != 3 || len(got.MonitorList) != 0 {
		t.Fatalf("monitoring history after resume: %+v", got)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_records SET payload='{"item_status":"UNLIST"}',revision=2
		WHERE workspace_id=$1 AND profile='fixture-catalog'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if got := read(withCatalog, product, "20", "{}"); got.Status != "partial-import" || !got.Unverified || got.CanConfirm {
		t.Fatalf("withdrawn listing left completeness eligible: %+v", got)
	}
	if got := read(withNoStores, product, "10", "{}"); got.Status != "not-connected" {
		t.Fatalf("historical run drifted when stores were added: %+v", got)
	}
}
