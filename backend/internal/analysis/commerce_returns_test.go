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

func TestShopeeCaseItemsRequireUniqueOrderLine(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("NEXORA_TEST_DATABASE_URL is required")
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
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	id := func(sql string, args ...any) pgtype.UUID {
		t.Helper()
		var result pgtype.UUID
		if err := tx.QueryRow(ctx, sql, args...).Scan(&result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	actor := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('shopee-case-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	editor := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('shopee-case-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Shopee case fixture','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'owner'),($1,$3,'editor')`, workspace, actor, editor)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,status,synced_at)
		VALUES ($1,'orders','shopee','orders-binding',$2,'ready',now()),
		       ($1,'returns','shopee','returns-binding',$2,'ready',now()),
		       ($1,'ledger','shopee','ledger-binding',$2,'ready',now()),
		       ($1,'foreign-ledger','shopee','foreign-binding',$2,'ready',now())`, workspace, actor)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload) VALUES
		($1,'orders',1,'orders','order-1','2026-01-08','{"order_sn":"order-1","create_time":1767787200,"order_status":"COMPLETED","item_list":[
			{"order_item_id":11,"item_id":12,"model_id":3,"model_sku":"REG","model_quantity_purchased":2},
			{"order_item_id":12,"item_id":12,"model_id":7,"model_sku":"MINI","model_quantity_purchased":1},
			{"order_item_id":13,"item_id":12,"model_id":7,"model_sku":"MINI","model_quantity_purchased":1}]}'),
		($1,'orders',1,'orders','order-2','2026-01-08','{"order_sn":"order-2","create_time":1767787200,"order_status":"CANCELLED","item_list":[
			{"order_item_id":21,"item_id":12,"model_id":3,"model_sku":"REG","model_quantity_purchased":2}]}'),
		($1,'returns',1,'returns','case-1',now(),'{"return_sn":"case-1","order_sn":"order-1","status":"REQUESTED","currency":"IDR","item":[
			{"item_id":12,"model_id":3,"variation_sku":"REG","amount":1,"refund_amount":5000.50},
			{"item_id":12,"model_id":7,"variation_sku":"MINI","amount":1},
			{"item_id":12,"item_sku":"REG"},
			{"item_id":12,"model_id":3,"variation_sku":"WRONG"}]}'),
		($1,'returns',1,'returns','case-delivered',now(),'{"return_sn":"case-delivered","order_sn":"order-1","status":"ACCEPTED","return_delivered_at":1767873600,"item":[{"item_id":12,"model_id":3,"variation_sku":"REG","amount":1}]}'),
		($1,'returns',1,'returns','refund-only',now(),'{"return_sn":"refund-only","order_sn":"order-1","status":"REFUND_PAID","needs_logistics":false}'),
		($1,'ledger',1,'reconciliation','order-1','2026-01-12','{"platform":"shopee","hidden":false,"as_of":"2026-01-11T00:00:00Z","items":[
			{"line_id":"11","sku":"REG","ordered_quantity":2,"fulfilled_quantity":2,"physical_returned_quantity":1,"evidence_reference":"receipt-1"},
			{"line_id":"12","sku":"WRONG","ordered_quantity":1,"fulfilled_quantity":1,"physical_returned_quantity":1,"evidence_reference":"wrong-sku"},
			{"line_id":"13","sku":"MINI","ordered_quantity":2,"fulfilled_quantity":2,"physical_returned_quantity":0,"evidence_reference":"wrong-quantity"}]}'),
		($1,'ledger',1,'reconciliation','order-2','2026-01-12','{"platform":"shopee","hidden":false,"as_of":"2026-01-11T00:00:00Z","items":[
			{"line_id":"21","sku":"REG","ordered_quantity":2,"fulfilled_quantity":2,"physical_returned_quantity":1,"evidence_reference":"cancelled-order"}]}'),
		($1,'foreign-ledger',1,'reconciliation','order-1','2026-01-13','{"platform":"shopee","hidden":false,"as_of":"2026-01-11T00:00:00Z","items":[
			{"line_id":"11","sku":"REG","ordered_quantity":2,"fulfilled_quantity":2,"physical_returned_quantity":0,"evidence_reference":"another-shop"}]}')`, workspace)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status)
		VALUES ($1,gen_random_uuid(),$2,'simulated','business','2026-01-01','2026-01-31','Asia/Jakarta','completed') RETURNING id`, workspace, editor)
	exec(`SELECT set_config('nexora.user_id',$1,true)`, editor.String())
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	tag, err := tx.Exec(ctx, CaptureCommerceSQL, workspace, run, []CommerceProfile{
		{ID: "orders", Binding: "orders-binding", Account: "shop", Stream: "orders"},
		{ID: "returns", Binding: "returns-binding", Account: "shop", Stream: "returns"},
		{ID: "ledger", Binding: "ledger-binding", Account: "shop", Stream: "reconciliation", OrderProfile: "orders"},
		{ID: "foreign-ledger", Binding: "foreign-binding", Account: "foreign-shop", Stream: "reconciliation", OrderProfile: "other-orders"},
	})
	if err != nil || tag.RowsAffected() != 5 {
		t.Fatalf("capture rows=%d (%v)", tag.RowsAffected(), err)
	}
	var visibleProofs int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM analysis_order_reconciliation WHERE workspace_id=$1 AND run_id=$2`, workspace, run).Scan(&visibleProofs); err != nil || visibleProofs != 0 {
		t.Fatalf("editor read %d order reconciliation rows (%v)", visibleProofs, err)
	}
	exec(`SELECT set_config('nexora.user_id',$1,true)`, actor.String())
	var data []byte
	if err := tx.QueryRow(ctx, `SELECT case_items FROM analysis_commerce_evidence
		WHERE workspace_id=$1 AND run_id=$2 AND stream='returns' AND reference='case-1'`, workspace, run).Scan(&data); err != nil {
		t.Fatal(err)
	}
	var items []struct {
		Linked    bool
		OrderLine string `json:"order_line_id"`
		Quantity  *int   `json:"requested_quantity"`
		Amount    string `json:"refund_amount"`
	}
	if err := json.Unmarshal(data, &items); err != nil || len(items) != 4 ||
		!items[0].Linked || items[0].OrderLine != "11" || items[0].Quantity == nil || *items[0].Quantity != 1 ||
		items[0].Amount != "5000.50" || items[1].Linked || items[2].Linked || items[3].Linked {
		t.Fatalf("unexpected unique, ambiguous, missing and conflicting item matches: %s (%v)", data, err)
	}
	exec(`UPDATE analysis_runs SET inputs=jsonb_build_object('commerce_count',$3::bigint) WHERE workspace_id=$1 AND id=$2`, workspace, run, tag.RowsAffected())
	read := func(view string, after int64) []byte {
		t.Helper()
		var data []byte
		if err := tx.QueryRow(ctx, CommerceSQL, workspace, run, view, after, nil, nil).Scan(&data); err != nil {
			t.Fatal(err)
		}
		return data
	}
	type commercePage struct {
		Cases     int `json:"cases"`
		Delivered int `json:"delivered_return_cases"`
		NetUnits  struct {
			Units        *string    `json:"units"`
			CoveredUnits *string    `json:"covered_units"`
			Lines        int        `json:"lines"`
			CoveredLines int        `json:"covered_lines"`
			Missing      int        `json:"orders_without_lines"`
			Earliest     *time.Time `json:"earliest_cutoff"`
			Latest       *time.Time `json:"latest_cutoff"`
		} `json:"net_units"`
		Records []struct {
			Reference string
			Delivery  *time.Time `json:"return_delivered_at"`
			Items     []struct {
				Net      *int `json:"net_quantity"`
				Evidence *struct {
					Fulfilled int    `json:"fulfilled_quantity"`
					Returned  int    `json:"physical_returned_quantity"`
					Reference string `json:"evidence_reference"`
				} `json:"reconciliation"`
			} `json:"order_items"`
		}
	}
	data = read("delivered", 0)
	var delivery commercePage
	if err := json.Unmarshal(data, &delivery); err != nil || delivery.Cases != 3 || delivery.Delivered != 1 ||
		len(delivery.Records) != 1 || delivery.Records[0].Reference != "case-delivered" ||
		delivery.Records[0].Delivery == nil || delivery.Records[0].Delivery.Unix() != 1767873600 {
		t.Fatalf("unexpected delivery projection: %s (%v)", data, err)
	}
	data = read("orders", 0)
	var orders commercePage
	if err := json.Unmarshal(data, &orders); err != nil || len(orders.Records) != 2 {
		t.Fatalf("unexpected net units projection: %s (%v)", data, err)
	}
	net := orders.NetUnits
	cutoff := time.Date(2026, time.January, 11, 0, 0, 0, 0, time.UTC)
	if net.Units != nil || net.CoveredUnits == nil || *net.CoveredUnits != "1" || net.Lines != 4 || net.CoveredLines != 2 ||
		net.Missing != 0 || net.Earliest == nil || net.Latest == nil || !net.Earliest.Equal(cutoff) || !net.Latest.Equal(cutoff) {
		t.Fatalf("unexpected partial net coverage: %s", data)
	}
	dataAfter := read("orders", 1<<63-1)
	var end commercePage
	if err := json.Unmarshal(dataAfter, &end); err != nil || len(end.Records) != 0 || end.NetUnits.CoveredUnits == nil ||
		*end.NetUnits.CoveredUnits != "1" || end.NetUnits.Lines != 4 || end.NetUnits.CoveredLines != 2 ||
		delivery.NetUnits.CoveredUnits == nil || *delivery.NetUnits.CoveredUnits != "1" || delivery.NetUnits.Lines != 4 {
		t.Fatalf("pagination or delivered filter changed scope coverage: %s (%v)", dataAfter, err)
	}
	for _, record := range orders.Records {
		if record.Reference == "order-2" {
			if len(record.Items) != 1 || record.Items[0].Net == nil || *record.Items[0].Net != 0 {
				t.Fatalf("cancelled order without zero net units: %+v", record)
			}
		} else {
			if record.Reference != "order-1" || len(record.Items) != 3 || record.Items[0].Net == nil || *record.Items[0].Net != 1 ||
				record.Items[1].Net != nil || record.Items[2].Net != nil {
				t.Fatalf("unexpected reconciliation matches: %+v", record)
			}
			proof := record.Items[0].Evidence
			if proof == nil || proof.Reference != "receipt-1" || proof.Fulfilled != 2 || proof.Returned != 1 {
				t.Fatalf("unexpected item reconciliation evidence: %+v", proof)
			}
		}
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET authorization_blocked=true WHERE workspace_id=$1 AND profile='ledger'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	data = read("orders", 0)
	orders = commercePage{}
	if err := json.Unmarshal(data, &orders); err != nil || len(orders.Records) != 2 {
		t.Fatalf("ledger revocation hid native order evidence: %s (%v)", data, err)
	}
	net = orders.NetUnits
	if net.Units != nil || net.CoveredUnits == nil || *net.CoveredUnits != "0" ||
		net.Lines != 4 || net.CoveredLines != 1 || net.Earliest != nil || net.Latest != nil {
		t.Fatalf("revoked ledger contributed to aggregate coverage: %s", data)
	}
	for _, record := range orders.Records {
		if record.Reference == "order-1" && (len(record.Items) != 3 || record.Items[0].Net != nil || record.Items[0].Evidence != nil) {
			t.Fatalf("revoked ledger evidence stayed visible: %+v", record)
		}
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET authorization_blocked=false WHERE workspace_id=$1 AND profile='ledger'`, workspace)
	exec(`INSERT INTO source_record_revisions(workspace_id,profile,generation,stream,source_id,revision,cycle_id,source_updated_at,payload)
		VALUES ($1,'ledger',1,'reconciliation','order-1',2,gen_random_uuid(),'2026-01-13','{"platform":"shopee","hidden":true}')`, workspace)
	exec(`UPDATE source_records SET revision=3,source_updated_at='2026-01-14'
		WHERE workspace_id=$1 AND profile='ledger' AND stream='reconciliation' AND source_id='order-1'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM analysis_order_reconciliation WHERE workspace_id=$1 AND run_id=$2`, workspace, run).Scan(&visibleProofs); err != nil || visibleProofs != 0 {
		t.Fatalf("previously withdrawn proof visible after republication: %d (%v)", visibleProofs, err)
	}
}
