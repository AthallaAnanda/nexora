package analysis

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPurchaseCohortsDeduplicateOrdersAndKeepStoresSeparate(t *testing.T) {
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
	userSQL := `INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('purchase-cohort-fixture',gen_random_uuid()::text,'','') RETURNING id`
	owner, editor := id(userSQL), id(userSQL)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Purchase cohorts','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'owner'),($1,$3,'editor')`, workspace, owner, editor)
	storeSQL := `INSERT INTO store_connections(workspace_id,id,platform,name) VALUES ($1,gen_random_uuid(),'shopee',$2) RETURNING id`
	storeA, storeB := id(storeSQL, workspace, "Toko A"), id(storeSQL, workspace, "Toko B")
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,synced_at)
		SELECT $1,profile,'shopee',profile||'-binding',$2,now()
		FROM unnest(ARRAY['native-a','native-a-shadow','native-b','identity-a','identity-b']) profile`, workspace, owner)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		SELECT $1::uuid,'native-a',1,'orders',n::text,'2026-01-11'::timestamptz,jsonb_build_object(
			'create_time',extract(epoch FROM CASE WHEN n=59 THEN '2026-01-15'::timestamptz ELSE '2026-01-10'::timestamptz END)::bigint,
			'order_status',CASE WHEN n=58 THEN 'CANCELLED' ELSE 'COMPLETED' END,'item_list','[]'::jsonb)
		FROM generate_series(1,59) n
		UNION ALL
		SELECT $1,'native-a-shadow',1,'orders','1','2026-01-11',jsonb_build_object(
			'create_time',1768003200,'order_status','COMPLETED','item_list','[]'::jsonb)
		UNION ALL
		SELECT $1,'native-b',1,'orders','1','2026-01-11',jsonb_build_object(
			'create_time',1768003200,'order_status','COMPLETED','item_list','[]'::jsonb)`, workspace)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		SELECT $1::uuid,'identity-a',1,'purchase_identity',n::text,'2026-01-11'::timestamptz,jsonb_build_object(
			'platform','shopee','hidden',false,'customer_ref',CASE WHEN n=56 THEN 'cust_second_fixture_456' ELSE 'cust_repeat_fixture_123' END)
		FROM generate_series(1,59) n WHERE n<>57
		UNION ALL
		SELECT $1,'identity-b',1,'purchase_identity','1','2026-01-11',
			'{"platform":"shopee","hidden":false,"customer_ref":"cust_repeat_fixture_123"}'`, workspace)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status)
		VALUES ($1,gen_random_uuid(),$2,'simulated','business','2026-01-08','2026-01-14','Asia/Jakarta','completed') RETURNING id`, workspace, editor)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	exec("SELECT set_config('nexora.user_id',$1,true)", editor.String())
	exec(CaptureCommerceSQL, workspace, run, []CommerceProfile{
		{ID: "native-a", Binding: "native-a-binding", Account: "account-a", Stream: "orders", StoreID: storeA.String()},
		{ID: "native-a-shadow", Binding: "native-a-shadow-binding", Account: "account-a", Stream: "orders", StoreID: storeA.String()},
		{ID: "native-b", Binding: "native-b-binding", Account: "account-b", Stream: "orders", StoreID: storeB.String()},
		{ID: "identity-a", Binding: "identity-a-binding", Account: "account-a", Stream: "purchase_identity", OrderProfile: "native-a"},
		{ID: "identity-b", Binding: "identity-b-binding", Account: "account-b", Stream: "purchase_identity", OrderProfile: "native-b"},
	})
	var raw json.RawMessage
	if err := tx.QueryRow(ctx, PurchaseCohortsSQL, workspace, run, storeA, "native-a", "repeat", int64(0)).Scan(&raw); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("editor should not see order-level cohorts: %v", err)
	}
	exec("SELECT set_config('nexora.user_id',$1,true)", owner.String())
	type cohort struct {
		Eligible int `json:"eligible_orders"`
		Linked   int `json:"linked_orders"`
		People   int `json:"customers"`
		Single   int `json:"single_order_customers"`
		Repeat   int `json:"repeat_customers"`
		Orders   int `json:"repeat_orders"`
	}
	type result struct {
		Ready   bool
		Cohorts []cohort
		Orders  []struct {
			Reference string `json:"order_reference"`
			Group     int    `json:"customer_group"`
		}
		Next *int64 `json:"next,string"`
	}
	read := func(store pgtype.UUID, profile, segment string, after int64) result {
		t.Helper()
		var got result
		err := tx.QueryRow(ctx, PurchaseCohortsSQL, workspace, run, store, profile, segment, after).Scan(&raw)
		if err != nil || json.Unmarshal(raw, &got) != nil || strings.Contains(string(raw), "cust_") {
			t.Fatalf("unexpected purchase cohorts: %s (%v)", raw, err)
		}
		return got
	}
	first := read(storeA, "native-a", "repeat", 0)
	if !first.Ready || len(first.Cohorts) != 2 || first.Cohorts[0] != (cohort{57, 56, 2, 1, 1, 55}) ||
		first.Cohorts[1] != (cohort{1, 1, 1, 1, 0, 0}) || len(first.Orders) != 50 || first.Next == nil {
		t.Fatalf("unexpected dedupe, source scope, coverage or cursor: %+v", first)
	}
	second := read(storeA, "native-a", "repeat", *first.Next)
	if len(second.Orders) != 5 || second.Next != nil || second.Orders[0].Group != first.Orders[0].Group {
		t.Fatalf("repeated buyer evidence differs across pages: %+v", second)
	}
	single := read(storeB, "native-b", "single", 0)
	if len(single.Orders) != 1 || single.Orders[0].Reference != "1" {
		t.Fatalf("evidence from the second store: %+v", single)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_records SET payload='{"platform":"shopee","hidden":true}',revision=2
		WHERE workspace_id=$1 AND profile='identity-a' AND source_id='1'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if err := tx.QueryRow(ctx, PurchaseCohortsSQL, workspace, run, storeA, "native-a", "repeat", int64(0)).Scan(&raw); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("snapshot exposed withdrawn linkage: %v", err)
	}
}
