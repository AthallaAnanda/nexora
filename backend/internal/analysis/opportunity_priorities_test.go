package analysis

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"reflect"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestOpportunityPrioritiesRankEvidenceAndKeepOverridesScoped(t *testing.T) {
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
		VALUES ('opportunity-priority-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Priority fixture','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'editor')`, workspace, actor)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Luma') RETURNING id`, workspace)
	store := id(`INSERT INTO store_connections(workspace_id,id,platform,name)
		VALUES ($1,gen_random_uuid(),'website','Toko A') RETURNING id`, workspace)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-08','2026-01-14','Asia/Jakarta','completed',
		       '{"opportunity_catalog_version":"catalog-review-v1"}') RETURNING id`, workspace, actor)
	products := make(map[string]pgtype.UUID)
	for _, name := range []string{"Dua sumber", "Satu utas", "Upaya rendah", "Bukti terbaru", "Upaya tinggi", "Dipantau"} {
		p := id(`INSERT INTO catalog_products(workspace_id,brand_id,id,name,category)
			VALUES ($1,$2,gen_random_uuid(),$3,'Parfum') RETURNING id`, workspace, brand, name)
		products[name] = p
		if name != "Dua sumber" {
			v := id(`INSERT INTO catalog_variants(workspace_id,product_id,id,name,packaging)
				VALUES ($1,$2,gen_random_uuid(),'Mini','{"amount_per_unit":"10","unit":"ml","units_per_pack":1,"concentration":"EdP","tester":false}')
				RETURNING id`, workspace, p)
			exec(`INSERT INTO catalog_listings(workspace_id,id,product_id,store_id,variant_id,sku)
				VALUES ($1,gen_random_uuid(),$2,$3,$4,$5)`, workspace, p, store, v, name)
		}
	}
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,active,authorized_by)
		VALUES ($1,'tiktok','sumber-a',true,$2),($1,'tiktok','sumber-b',true,$2)`, workspace, actor)
	insertMention := func(name, source, thread, day string, demand bool) {
		t.Helper()
		var labels []string
		if demand {
			labels = []string{"demand-mini"}
		}
		exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,
			     reference,happened_on,body,product_id,thread_reference,intelligence_labels)
			VALUES ($1,$2,'mention','tiktok',$3,1,1,gen_random_uuid()::text,$4::text::date,'Butuh mini',$5,$6,$7)`,
			workspace, run, source, day, products[name], thread, labels)
	}
	insertMention("Dua sumber", "sumber-a", "pertama", "2026-01-10", true)
	insertMention("Dua sumber", "sumber-b", "pertama", "2026-01-10", true)
	insertMention("Dua sumber", "sumber-b", "kedua", "2026-01-09", true)
	insertMention("Dua sumber", "sumber-b", "lain", "2026-01-13", false)
	insertMention("Satu utas", "sumber-a", "tunggal", "2026-01-12", true)
	insertMention("Satu utas", "sumber-b", "tunggal", "2026-01-12", true)
	insertMention("Upaya rendah", "sumber-a", "rendah", "2026-01-09", true)
	insertMention("Bukti terbaru", "sumber-a", "baru", "2026-01-11", true)
	insertMention("Upaya tinggi", "sumber-a", "tinggi", "2026-01-12", true)
	insertMention("Dipantau", "sumber-a", "pantau", "2026-01-12", true)
	exec(`UPDATE analysis_runs a SET inputs=inputs || jsonb_build_object(
		'evidence_count',(SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=$1 AND e.run_id=$2))
		WHERE a.workspace_id=$1 AND a.id=$2`, workspace, run)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	exec("SELECT set_config('nexora.user_id',$1,true)", actor.String())
	exec(CaptureBenchmarkCatalogSQL, workspace, run)
	exec(CaptureOpportunityStoresSQL, workspace, run, []OpportunityCatalogProfile{})
	exec(CaptureOpportunityListingsSQL, workspace, run)
	event := func(name, action, effort, reason, filters string) {
		t.Helper()
		exec(`INSERT INTO analysis_opportunity_events (workspace_id,run_id,id,product_id,amount_ml,action,reason,filters,actor_id,effort)
			VALUES ($1,$2,gen_random_uuid(),$3,10,$4,$5,$6::jsonb,$7,nullif($8,''))`,
			workspace, run, products[name], action, reason, []byte(filters), actor, effort)
	}
	event("Dua sumber", "confirm_catalog", "", "Toko sudah diperiksa.", "{}")
	event("Dua sumber", "save_candidate", "high", "Perlu sampel.", "{}")
	event("Satu utas", "save_candidate", "low", "Pemeriksaan judul.", "{}")
	event("Upaya rendah", "save_candidate", "low", "Judul saja.", "{}")
	event("Bukti terbaru", "save_candidate", "low", "Judul saja.", "{}")
	event("Upaya tinggi", "save_candidate", "high", "Perlu riset tambahan.", "{}")
	event("Dipantau", "monitor", "", "Tunggu bukti lain.", "{}")
	type item struct {
		Name         string `json:"product_name"`
		Bucket       string
		Status       string
		Effort       string
		Sources      int `json:"independent_sources"`
		SampleCount  int `json:"sample_count"`
		DemandCount  int `json:"demand_count"`
		Concentrated bool
		Override     string `json:"override_reason"`
	}
	read := func() []item {
		t.Helper()
		var raw json.RawMessage
		var data struct{ Items []item }
		if err := tx.QueryRow(ctx, OpportunityPrioritiesSQL, workspace, run).Scan(&raw); err != nil || json.Unmarshal(raw, &data) != nil {
			t.Fatalf("priority list %s (%v)", raw, err)
		}
		return data.Items
	}
	names := func(items []item, bucket string) []string {
		var list []string
		for _, entry := range items {
			if entry.Bucket == bucket {
				list = append(list, entry.Name)
			}
		}
		return list
	}
	initial := read()
	expected := []string{"Dua sumber", "Bukti terbaru", "Upaya rendah", "Upaya tinggi"}
	if !reflect.DeepEqual(names(initial, "ready"), expected) || !reflect.DeepEqual(names(initial, "monitor"), []string{"Satu utas", "Dipantau"}) ||
		initial[0].Sources != 2 || initial[0].SampleCount != 4 || initial[0].DemandCount != 3 || initial[0].Status != "complete-no-match" {
		t.Fatalf("unexpected ranking or sample: %+v", initial)
	}
	for _, entry := range initial {
		if entry.Name == "Satu utas" && (!entry.Concentrated || entry.Sources != 1) {
			t.Fatalf("shared thread counted as independent: %+v", entry)
		}
	}
	event("Upaya tinggi", "prioritize", "", "Tenggat tim.", "{}")
	manual := read()
	if manual[0].Name != "Upaya tinggi" || manual[0].Override != "Tenggat tim." {
		t.Fatalf("manual priority reason was lost: %+v", manual)
	}
	event("Upaya tinggi", "restore_priority", "", "Kembali ke urutan awal.", "{}")
	if got := names(read(), "ready"); !reflect.DeepEqual(got, expected) {
		t.Fatalf("automatic ordering was not restored: %v", got)
	}
	// The old candidate keeps its full sample while this saved scope excludes its only independent thread.
	event("Dua sumber", "save_candidate", "low", "Uji sensitivitas.", `{"exclude_thread":"kedua","exclude_thread_platform":"tiktok"}`)
	if got := names(read(), "monitor"); !reflect.DeepEqual(got, []string{"Satu utas", "Dipantau", "Dua sumber"}) {
		t.Fatalf("saved exclusion did not change the scoped ranking: %v", got)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE social_csv_sources SET active=false WHERE workspace_id=$1 AND account='sumber-b'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	var raw json.RawMessage
	if err := tx.QueryRow(ctx, OpportunityPrioritiesSQL, workspace, run).Scan(&raw); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("priority list still accessible after evidence withdrawal: %v", err)
	}
}
