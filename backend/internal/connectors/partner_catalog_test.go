package connectors

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/rivertype"
)

func TestPartnerCatalogKeepsMarketplaceStatusAndWithdrawalsScoped(t *testing.T) {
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
	actor := id("INSERT INTO identity_users(issuer,subject,email,display_name) VALUES('catalog-test',gen_random_uuid()::text,'','') RETURNING id")
	defer exec("DELETE FROM identity_users WHERE id=$1", actor)
	workspace := id("INSERT INTO workspaces(name,dataset_mode) VALUES('Partner catalog test','simulated') RETURNING id")
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	// An older checkpoint exercises catch-up after a long outage.
	checkpoint := time.Now().UTC().AddDate(0, 0, -15).Truncate(time.Second)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		if r.URL.Path != "/product/202502/products/search" || r.Method != http.MethodPost ||
			query.Get("shop_cipher") != "seller" || query.Get("page_size") != "100" ||
			query.Get("sign") == "" || r.Header.Get("x-tts-access-token") != "fixture-token" {
			t.Error("expected a signed Partner Center catalog request")
		}
		var filter struct {
			Status string `json:"status"`
			Start  *int64 `json:"update_time_ge"`
			End    int64  `json:"update_time_le"`
		}
		if err := json.NewDecoder(r.Body).Decode(&filter); err != nil || filter.Status != "ALL" || filter.End <= 0 {
			t.Errorf("invalid catalog filter: %+v %v", filter, err)
		}
		switch {
		case filter.Start != nil:
			if *filter.Start != checkpoint.Add(-time.Minute).Unix() {
				t.Errorf("start = %d, expected checkpoint overlap", *filter.Start)
			}
			fmt.Fprintf(w, `{"code":0,"data":{"products":[{"id":"101","title":"Serum","status":"ACTIVATE","skus":[{"id":"sku-1","seller_sku":"SERUM"}],"update_time":%d}]}}`, filter.End-20)
		case query.Get("page_token") == "next":
			fmt.Fprint(w, `{"code":0,"data":{"products":[{"id":"103","status":"DELETED","update_time":1700000000}]}}`)
		default:
			fmt.Fprint(w, `{"code":0,"data":{"next_page_token":"next","products":[{"id":"101","title":"Serum","status":"ACTIVATE","skus":[{"id":"sku-1","seller_sku":"SERUM","price":{"currency":"IDR","tax_exclusive_price":"9000"}}],"integrated_platform_statuses":[{"platform":"TOKOPEDIA","status":"PLATFORM_DEACTIVATED"}],"update_time":1700000000},{"id":"102","title":"Only Tokopedia","integrated_platform_statuses":[{"platform":"TOKOPEDIA","status":"ACTIVATE"}],"update_time":1700000000}]}}`)
		}
	}))
	defer server.Close()
	t.Setenv("TEST_CATALOG_TOKEN", "fixture-token")
	t.Setenv("TEST_CATALOG_KEY", "fixture-key")
	config := func(platform string) string {
		return fmt.Sprintf(`{"workspace_id":%q,"id":%q,"adapter":"tiktok_shop","platform":%q,"account":"seller","partner_id":"app","endpoint":%q,"token_env":"TEST_CATALOG_TOKEN","signing_key_env":"TEST_CATALOG_KEY","streams":["catalog"]}`, workspace.String(), platform, platform, server.URL)
	}
	registry, err := LoadRegistry("[" + config("tiktok_shop") + "," + config("tokopedia") + "]")
	if err != nil {
		t.Fatal(err)
	}
	worker := Worker{Pool: pool, Registry: registry}
	run := func(profile Profile) {
		t.Helper()
		var cycle pgtype.UUID
		if err := pool.QueryRow(ctx, `UPDATE source_connections SET status='queued',cycle_id=gen_random_uuid(),cursor='',cycle_pages=0
			WHERE workspace_id=$1 AND profile=$2 RETURNING cycle_id`, workspace, profile.ID).Scan(&cycle); err != nil {
			t.Fatal(err)
		}
		job := river.Job[SyncArgs]{JobRow: &rivertype.JobRow{Attempt: 1, MaxAttempts: 1},
			Args: SyncArgs{WorkspaceID: workspace, Profile: profile.ID, Generation: 1, CycleID: cycle}}
		if err := worker.Work(ctx, &job); err != nil {
			t.Fatal(err)
		}
		var status string
		if err := pool.QueryRow(ctx, "SELECT status FROM source_connections WHERE workspace_id=$1 AND profile=$2", workspace, profile.ID).Scan(&status); err != nil || status != "ready" {
			t.Fatalf("catalog did not publish: %s %v", status, err)
		}
	}
	read := func(profile string) map[string]map[string]any {
		t.Helper()
		rows, err := pool.Query(ctx, "SELECT source_id,payload FROM source_records WHERE workspace_id=$1 AND profile=$2 AND stream='catalog'", workspace, profile)
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		records := map[string]map[string]any{}
		for rows.Next() {
			var key string
			var payload []byte
			if err := rows.Scan(&key, &payload); err != nil {
				t.Fatal(err)
			}
			var fields map[string]any
			if err := json.Unmarshal(payload, &fields); err != nil {
				t.Fatal(err)
			}
			records[key] = fields
		}
		if err := rows.Err(); err != nil {
			t.Fatal(err)
		}
		return records
	}
	for _, profile := range registry.List(workspace) {
		exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by) VALUES($1,$2,$3,$4,$5)`,
			workspace, profile.ID, profile.Platform, profile.Binding, actor)
		run(profile)
	}
	tiktok := read("tiktok_shop")
	toko := read("tokopedia")
	skus := []any{map[string]any{"id": "sku-1", "seller_sku": "SERUM"}}
	if len(tiktok) != 2 || tiktok["101"]["status"] != "ACTIVATE" || tiktok["103"]["status"] != "DELETED" ||
		len(toko) != 2 || toko["101"]["status"] != "PLATFORM_DEACTIVATED" || toko["102"]["status"] != "ACTIVATE" ||
		toko["101"]["channel_present"] != true || !reflect.DeepEqual(toko["101"]["skus"], skus) {
		t.Fatalf("unexpected catalog by channel: TikTok Shop %+v, Tokopedia %+v", tiktok, toko)
	}
	exec("UPDATE source_connections SET checkpoint=$3 WHERE workspace_id=$1 AND profile=$2", workspace, "tokopedia", checkpoint.Format(time.RFC3339))
	profile, _ := registry.Lookup(workspace, "tokopedia")
	run(profile)
	toko = read("tokopedia")
	want := map[string]any{"marketplace": "tokopedia", "partner_product_id": "101", "channel_present": false}
	if !reflect.DeepEqual(toko["101"], want) || len(toko) != 2 || !reflect.DeepEqual(tiktok, read("tiktok_shop")) {
		t.Fatalf("withdrawal crossed scope or exposed fields: %+v", toko)
	}
}
