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
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"
	"github.com/riverqueue/river/rivertype"

	"nexora/internal/analysis"
	"nexora/internal/connectors"
	"nexora/internal/platform/platformdb"
)

func TestMarketplaceEvidenceUsesCurrentAuthorizedRecords(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires migrated PostgreSQL")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	q := platformdb.New(pool)
	id := func(sql string, args ...any) pgtype.UUID {
		t.Helper()
		var result pgtype.UUID
		if err := pool.QueryRow(ctx, sql, args...).Scan(&result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	actor := id("INSERT INTO identity_users (issuer, subject, email, display_name) VALUES ('evidence-test', gen_random_uuid()::text, '', '') RETURNING id")
	defer exec("DELETE FROM identity_users WHERE id = $1", actor)
	workspace := id("INSERT INTO workspaces (name, dataset_mode) VALUES ('Evidence test', 'simulated') RETURNING id")
	defer exec("DELETE FROM workspaces WHERE id = $1", workspace)
	otherWorkspace := id("INSERT INTO workspaces (name, dataset_mode) VALUES ('Other evidence test', 'simulated') RETURNING id")
	defer exec("DELETE FROM workspaces WHERE id = $1", otherWorkspace)
	exec("INSERT INTO workspace_memberships (workspace_id, user_id, role) VALUES ($1, $2, 'owner')", workspace, actor)
	store := id(`INSERT INTO store_connections(workspace_id,name,platform)
		VALUES ($1,'Tokopedia utama','tokopedia') RETURNING id`, workspace)
	otherStore := id(`INSERT INTO store_connections(workspace_id,name,platform)
		VALUES ($1,'Tokopedia lain','tokopedia') RETURNING id`, workspace)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name)
		VALUES ($1,gen_random_uuid(),'Fixture') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,brand_id,id,name,category)
		VALUES ($1,$2,gen_random_uuid(),'Serum awal','Beauty') RETURNING id`, workspace, brand)
	variant := id(`INSERT INTO catalog_variants(workspace_id,product_id,id,name)
		VALUES ($1,$2,gen_random_uuid(),'Regular') RETURNING id`, workspace, product)
	listing := id(`INSERT INTO catalog_listings(workspace_id,id,product_id,store_id,variant_id,sku,external_listing_id)
		VALUES ($1,gen_random_uuid(),$2,$3,$4,'SERUM','p') RETURNING id`, workspace, product, store, variant)
	exec(`INSERT INTO catalog_listings(workspace_id,id,product_id,store_id,variant_id,sku,external_listing_id)
		VALUES ($1,gen_random_uuid(),$2,$3,$4,'OTHER-SKU','p')`, workspace, product, otherStore, variant)
	token := randomToken()
	if err := q.CreateSession(ctx, platformdb.CreateSessionParams{UserID: actor, TokenHash: digest(token), ExpiresAt: expiresIn(time.Hour)}); err != nil {
		t.Fatal(err)
	}
	config := func(profile, account, stream string) string {
		storeID := ""
		if profile == "orders" {
			storeID = store.String()
		}
		return fmt.Sprintf(`{"workspace_id":%q,"id":%q,"catalog_store_id":%q,"adapter":"tiktok_shop","platform":"tokopedia","account":%q,"partner_id":"app","token_env":"TEST_ORDER_EVIDENCE_TOKEN","signing_key_env":"TEST_ORDER_EVIDENCE_SIGN","streams":[%q]}`,
			workspace.String(), profile, storeID, account, stream)
	}
	registry, err := connectors.LoadRegistry("[" + strings.Join([]string{config("orders", "seller", "orders"),
		config("returns", "seller", "returns"), config("other-returns", "other", "returns"), config("replica-orders", "seller", "orders")}, ",") + "]")
	if err != nil {
		t.Fatal(err)
	}
	for _, profile := range registry.List(workspace) {
		exec("INSERT INTO source_connections (workspace_id, profile, platform, binding, authorized_by, status, synced_at) VALUES ($1, $2, 'tokopedia', $3, $4, 'ready', now())",
			workspace, profile.ID, profile.Binding, actor)
	}
	record := func(profile string, generation int, stream, id, data string) {
		exec("INSERT INTO source_records (workspace_id, profile, generation, stream, source_id, source_updated_at, payload) VALUES ($1, $2, $3, $4, $5, now(), $6)",
			workspace, profile, generation, stream, id, data)
	}
	record("orders", 1, "orders", "101", `{"id":"101","create_time":1767787200,"buyer":"private","status":"DELIVERED","commerce_platform":"TOKOPEDIA","line_items":[{"id":"line-1","product_id":"p","sku_id":"sku-id","seller_sku":"SERUM","display_status":"CANCELLED"},{"id":"line-2","product_id":"different-listing","sku_id":"sku-id","seller_sku":"SERUM","display_status":"DELIVERED"}]}`)
	record("returns", 1, "returns", "valid", `{"return_id":"valid","order_id":"101","commerce_platform":"TOKOPEDIA","return_status":"RETURN_OR_REFUND_REQUEST_COMPLETE","return_type":"REFUND","refund_amount":{"currency":"IDR","refund_total":"5000.50"},"return_line_items":[{"order_line_item_id":"line-2"},{"return_line_item_id":"r-1","order_line_item_id":"line-1","sku_id":"sku-id","refund_amount":{"currency":"IDR","refund_total":"1000.25"}},{"return_line_item_id":"wrong-sku","order_line_item_id":"line-1","sku_id":"wrong"},{"return_line_item_id":"sub-line","order_line_item_id":"line-1","sub_order_line_item_id":"bundle-child"}]}`)
	record("returns", 2, "returns", "different-generation", `{"return_id":"different-generation","order_id":"101","commerce_platform":"TOKOPEDIA"}`)
	record("other-returns", 1, "returns", "different-seller", `{"return_id":"different-seller","order_id":"101","commerce_platform":"TOKOPEDIA"}`)
	record("replica-orders", 1, "orders", "101", `{"id":"101","create_time":1767787200,"status":"DELIVERED","commerce_platform":"TOKOPEDIA"}`)
	record("orders", 1, "orders", "102", `{"id":"102","create_time":1767787200,"status":"CANCELLED","commerce_platform":"TOKOPEDIA"}`)
	record("orders", 1, "orders", "103", `{"id":"103","status":"DELIVERED","commerce_platform":"TOKOPEDIA"}`)
	record("orders", 1, "orders", "104", `{"id":"104","create_time":1767787200,"commerce_platform":"TOKOPEDIA","line_items":[{"id":"line-3","product_id":"p","seller_sku":"OTHER-SKU"}]}`)
	exec(`UPDATE source_records SET source_updated_at=now()-interval '1 day'
		WHERE workspace_id=$1 AND profile='replica-orders'`, workspace)
	jobs, err := river.NewClient(riverpgxv5.New(pool), &river.Config{})
	if err != nil {
		t.Fatal(err)
	}
	const origin = "http://127.0.0.1:5173"
	router := (&Handler{pool: pool, queries: q, sources: registry, jobs: jobs, origin: origin}).WorkspaceRoutes()
	runID := id("SELECT gen_random_uuid()")
	runPath := "/" + workspace.String() + "/analysis-runs"
	start := httptest.NewRequest(http.MethodPost, runPath, strings.NewReader(fmt.Sprintf(
		`{"id":%q,"scope":"combined","from_date":"2026-01-01","through_date":"2026-01-31"}`, runID.String())))
	start.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
	start.Header.Set("Origin", origin)
	accepted := httptest.NewRecorder()
	router.ServeHTTP(accepted, start)
	if accepted.Code != http.StatusAccepted {
		t.Fatalf("create run = %d %s", accepted.Code, accepted.Body)
	}
	worker := &analysis.Worker{Pool: pool}
	if err := worker.Work(ctx, &river.Job[analysis.Args]{
		Args: analysis.Args{WorkspaceID: workspace, RunID: runID}, JobRow: &rivertype.JobRow{MaxAttempts: 3, Attempt: 1},
	}); err != nil {
		t.Fatal(err)
	}
	commerce := func(view string, code int) string {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, runPath+"/"+runID.String()+"/commerce?view="+view, nil)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != code || res.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("commerce = %d, %s, %s", res.Code, res.Header(), res.Body)
		}
		return res.Body.String()
	}
	type commerceResult struct {
		State                    string
		Orders, Cancelled, Cases int
		OrdersWithStatus         int `json:"orders_with_status"`
		NetUnits                 struct {
			Units        *string `json:"units"`
			CoveredUnits *string `json:"covered_units"`
			Lines        int     `json:"lines"`
			CoveredLines int     `json:"covered_lines"`
			Missing      int     `json:"orders_without_lines"`
		} `json:"net_units"`
		Records []struct {
			Reference    string
			RefundAmount *string `json:"refund_amount"`
			StoreName    string  `json:"store_name"`
			Items        []struct {
				ProductID   string `json:"product_id"`
				ProductName string `json:"product_name"`
				Revision    int    `json:"listing_revision"`
				SKU         string
			} `json:"order_items"`
			CaseItems []struct {
				CaseLineID   string `json:"case_line_id"`
				OrderLineID  string `json:"order_line_id"`
				Linked       bool
				ProductID    string `json:"product_id"`
				Revision     int    `json:"listing_revision"`
				RefundAmount string `json:"refund_amount"`
			} `json:"case_items"`
		}
	}
	body := commerce("orders", http.StatusOK)
	var snapshot commerceResult
	if err := json.Unmarshal([]byte(body), &snapshot); err != nil || snapshot.State != "available" ||
		snapshot.Orders != 3 || snapshot.OrdersWithStatus != 2 || snapshot.Cancelled != 1 || snapshot.Cases != 1 ||
		snapshot.NetUnits.Units != nil || snapshot.NetUnits.CoveredUnits == nil || *snapshot.NetUnits.CoveredUnits != "0" ||
		snapshot.NetUnits.Lines != 3 || snapshot.NetUnits.CoveredLines != 1 || snapshot.NetUnits.Missing != 1 ||
		len(snapshot.Records) != 3 || strings.Contains(body, "private") {
		t.Fatalf("unexpected commerce snapshot: %s (%v)", body, err)
	}
	index := map[string]int{}
	for i, row := range snapshot.Records {
		index[row.Reference] = i
	}
	mappedOrder := snapshot.Records[index["101"]]
	otherOrder := snapshot.Records[index["104"]]
	if mappedOrder.Reference != "101" || mappedOrder.StoreName != "Tokopedia utama" || len(mappedOrder.Items) != 2 ||
		mappedOrder.Items[0].ProductID != product.String() || mappedOrder.Items[0].Revision != 1 ||
		mappedOrder.Items[1].ProductID != "" || otherOrder.Reference != "104" ||
		len(otherOrder.Items) != 1 || otherOrder.Items[0].ProductID != "" {
		t.Fatalf("unexpected order line mappings: %s", body)
	}

	exec(`UPDATE catalog_products SET name='Serum baru',revision=2 WHERE workspace_id=$1 AND id=$2`, workspace, product)
	exec(`UPDATE catalog_listings SET sku='NEW-SKU',revision=2 WHERE workspace_id=$1 AND id=$2`, workspace, listing)
	body = commerce("orders&product="+product.String(), http.StatusOK)
	if err := json.Unmarshal([]byte(body), &snapshot); err != nil || snapshot.Orders != 1 || len(snapshot.Records) != 1 ||
		snapshot.NetUnits.Units == nil || *snapshot.NetUnits.Units != "0" || snapshot.NetUnits.Lines != 1 ||
		snapshot.NetUnits.CoveredLines != 1 || snapshot.NetUnits.Missing != 0 ||
		len(snapshot.Records[0].Items) != 1 || snapshot.Records[0].Items[0].ProductName != "Serum awal" ||
		snapshot.Records[0].Items[0].SKU != "SERUM" || snapshot.Records[0].Items[0].Revision != 1 {
		t.Fatalf("product filter did not preserve the capture mapping: %s (%v)", body, err)
	}
	if body := commerce("orders&store="+otherStore.String(), http.StatusOK); !strings.Contains(body, `"state":"unavailable"`) {
		t.Fatalf("order attributed to an unrelated store: %s", body)
	}
	body = commerce("cases&store="+store.String(), http.StatusOK)
	if err := json.Unmarshal([]byte(body), &snapshot); err != nil || snapshot.Cases != 1 ||
		snapshot.NetUnits.Units != nil || snapshot.NetUnits.Lines != 3 ||
		snapshot.NetUnits.CoveredLines != 1 || snapshot.NetUnits.Missing != 1 ||
		len(snapshot.Records) != 1 || snapshot.Records[0].StoreName != "Tokopedia utama" {
		t.Fatalf("case did not retain its parent order store: %s (%v)", body, err)
	}
	exec(`UPDATE source_records SET payload=jsonb_set(payload,'{status}','"DELIVERED"'),revision=2
		WHERE workspace_id=$1 AND profile='orders' AND source_id='102'`, workspace)
	body = commerce("cancelled", http.StatusOK)
	if err := json.Unmarshal([]byte(body), &snapshot); err != nil || len(snapshot.Records) != 1 || snapshot.Records[0].Reference != "102" {
		t.Fatalf("cancellation snapshot switched to live data: %s (%v)", body, err)
	}
	body = commerce("cases", http.StatusOK)
	if err := json.Unmarshal([]byte(body), &snapshot); err != nil || len(snapshot.Records) != 1 ||
		snapshot.Records[0].Reference != "valid" || (snapshot.Records[0].RefundAmount == nil || *snapshot.Records[0].RefundAmount != "5000.50") {
		t.Fatalf("unexpected case snapshot: %s (%v)", body, err)
	}

	items := snapshot.Records[0].CaseItems
	if len(items) != 4 || !items[0].Linked || items[0].ProductID != "" || items[0].OrderLineID != "line-2" ||
		!items[1].Linked || items[1].ProductID != product.String() || items[1].Revision != 1 ||
		items[1].RefundAmount != "1000.25" || items[2].Linked || items[3].Linked {
		t.Fatalf("unexpected case item mappings: %+v", items)
	}
	body = commerce("cases&product="+product.String(), http.StatusOK)
	if err := json.Unmarshal([]byte(body), &snapshot); err != nil || snapshot.Cases != 1 ||
		len(snapshot.Records) != 1 || snapshot.Records[0].RefundAmount != nil ||
		len(snapshot.Records[0].CaseItems) != 1 || snapshot.Records[0].CaseItems[0].CaseLineID != "r-1" ||
		snapshot.Records[0].CaseItems[0].RefundAmount != "1000.25" {
		t.Fatalf("product scope returned unrelated items or a case-wide amount: %s (%v)", body, err)
	}

	request := func(workspace pgtype.UUID, code int) []byte {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, "/"+workspace.String()+"/source-connections/orders/order-evidence?order_id=101", nil)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != code || res.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("response = %d, %s, %s", res.Code, res.Header(), res.Body)
		}
		return res.Body.Bytes()
	}
	read := func() connectors.MarketplaceOrderEvidence {
		t.Helper()
		var evidence connectors.MarketplaceOrderEvidence
		if err := json.Unmarshal(request(workspace, http.StatusOK), &evidence); err != nil {
			t.Fatal(err)
		}
		return evidence
	}
	evidence := read()
	if len(evidence.Items) != 2 || evidence.Items[0].NetQuantity == nil || *evidence.Items[0].NetQuantity != 0 || evidence.Items[1].NetQuantity != nil ||
		len(evidence.Returns) != 1 || evidence.Returns[0].ID != "valid" || evidence.Returns[0].RefundAmount != "5000.50" ||
		len(evidence.Returns[0].Items) != 4 || evidence.Returns[0].Items[0].OrderLineID != "line-2" {
		t.Fatalf("unexpected evidence %+v", evidence)
	}
	request(otherWorkspace, http.StatusNotFound)
	for _, role := range []string{"viewer", "editor"} {
		exec("UPDATE workspace_memberships SET role = $3 WHERE workspace_id = $1 AND user_id = $2", workspace, actor, role)
		request(workspace, http.StatusForbidden)
		commerce("orders", http.StatusForbidden)
	}
	exec("UPDATE workspace_memberships SET role = 'owner' WHERE workspace_id = $1 AND user_id = $2", workspace, actor)
	exec("UPDATE source_connections SET active = false, status = 'disconnected' WHERE workspace_id = $1 AND profile = 'returns'", workspace)
	if state := commerce("orders", http.StatusOK); !strings.Contains(state, `"state":"access_revoked"`) || strings.Contains(state, `"records"`) {
		t.Fatalf("revoked snapshot remains visible: %s", state)
	}
	if evidence = read(); len(evidence.Returns) != 0 {
		t.Fatalf("revoked returns are still visible: %+v", evidence.Returns)
	}
	exec("UPDATE source_connections SET active = false, status = 'disconnected' WHERE workspace_id = $1 AND profile = 'orders'", workspace)
	request(workspace, http.StatusNotFound)
}
