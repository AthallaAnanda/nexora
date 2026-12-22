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

func TestBenchmarkKeepsAttributionCoverageAndDefaultInSnapshot(t *testing.T) {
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
		VALUES ('benchmark-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Benchmark fixture','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'editor')`, workspace, actor)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Luma') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,brand_id,id,name,category)
		VALUES ($1,$2,gen_random_uuid(),'Serum sendiri','Beauty') RETURNING id`, workspace, brand)
	rival := id(`INSERT INTO catalog_competitors(workspace_id,id,name,kind)
		VALUES ($1,gen_random_uuid(),'Rival','brand') RETURNING id`, workspace)
	peer := id(`INSERT INTO catalog_competitor_products(workspace_id,id,competitor_id,name,category,revision)
		VALUES ($1,gen_random_uuid(),$2,'Serum rival','beauty',3) RETURNING id`, workspace, rival)
	alternate := id(`INSERT INTO catalog_competitor_products(workspace_id,id,competitor_id,name,category)
		VALUES ($1,gen_random_uuid(),$2,'Rival Plus','Beauty') RETURNING id`, workspace, rival)
	exec(`INSERT INTO catalog_product_comparisons(workspace_id,product_id,competitor_product_id,competitor_product_revision)
		VALUES ($1,$2,$3,3)`, workspace, product, peer)
	exec(`INSERT INTO monitoring_rules(workspace_id,id,brand_id,product_id,kind,platform,term)
		VALUES ($1,gen_random_uuid(),$2,$3,'keyword','x','serum luma'),
		       ($1,gen_random_uuid(),$2,NULL,'keyword','x','serum rival'),
		       ($1,gen_random_uuid(),$2,NULL,'keyword','x','rival plus'),
		       ($1,gen_random_uuid(),$2,NULL,'keyword','x','brand rival')`, workspace, brand, product)
	exec(`INSERT INTO monitoring_competitor_targets(workspace_id,rule_id,competitor_id,competitor_product_id)
		SELECT workspace_id,id,$2,CASE term WHEN 'serum rival' THEN $3::uuid WHEN 'rival plus' THEN $4::uuid END
		FROM monitoring_rules WHERE workspace_id=$1 AND term<>'serum luma'`, workspace, rival, peer, alternate)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,synced_at)
		VALUES ($1,'main','x','main-binding',$2,now()),($1,'alternate','x','alternate-binding',$2,now())`, workspace, actor)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		SELECT $1::uuid,profile,1,'posts',ref,'2026-01-12'::timestamptz,jsonb_build_object(
			'created_at',published,'text',body)
		FROM (VALUES
			('main','101','2026-01-10T12:00:00Z','Serum Luma teksturnya ringan.'),
			('main','102','2026-01-10T12:00:00Z','Serum Rival tutupnya bocor.'),
			('main','103','2026-01-10T12:00:00Z','Serum Rival teksturnya ringan, tapi kemasan bocor.'),
			('main','104','2026-01-10T12:00:00Z','Serum Luma dan Serum Rival, kemasan bocor.'),
			('main','105','2026-01-10T12:00:00Z','Brand Rival punya promo.'),
			('main','106','2026-01-06T12:00:00Z','Serum Rival teksturnya ringan.'),
			('alternate','107','2026-01-10T12:00:00Z','Rival Plus teksturnya ringan.')
		) fixture(profile,ref,published,body)`, workspace)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-08','2026-01-14','Asia/Jakarta','completed') RETURNING id`, workspace, actor)
	exec(`INSERT INTO benchmark_listing_observations(workspace_id,id,kind,product_id,dataset_mode,observed_at,evidence)
		SELECT $1::uuid,gen_random_uuid(),side,product_id,mode,observed,jsonb_build_object(
			'marketplace','shopee','source_reference',source,'variant',variant,'normal_price',price,'packaging',NULL)
		FROM (VALUES
			('own',$2::uuid,'simulated','2026-01-10T12:00:00Z'::timestamptz,'own-ref','10 ml','35000'),
			('own',$2::uuid,'simulated','2026-01-10T11:00:00Z'::timestamptz,'own-ref','10 ml','9000'),
			('own',$2::uuid,'simulated','2026-01-09T11:00:00Z'::timestamptz,'own-ref','10 ml','32000'),
			('peer',$3::uuid,'simulated','2026-01-07T17:00:00Z'::timestamptz,'peer-ref','10 ml','40000'),
			('peer',$3::uuid,'simulated','2026-01-14T17:00:00Z'::timestamptz,'peer-ref','10 ml','1'),
			('peer',$3::uuid,'actual','2026-01-10T12:00:00Z'::timestamptz,'peer-ref','10 ml','2'),
			('peer',$4::uuid,'simulated','2026-01-10T12:00:00Z'::timestamptz,'plus-ref','2 × 10 ml','45000')
		) fixture(side,product_id,mode,observed,source,variant,price)`, workspace, product, peer, alternate)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	tag, err := tx.Exec(ctx, CaptureSQL, workspace, run, []SocialProfile{
		{ID: "main", Binding: "main-binding", Adapter: "x", Streams: []string{"posts"}},
		{ID: "alternate", Binding: "alternate-binding", Adapter: "x", Streams: []string{"posts"}},
	})
	if err != nil || tag.RowsAffected() != 7 {
		t.Fatalf("captured %d mentions (%v)", tag.RowsAffected(), err)
	}
	exec(`UPDATE analysis_runs SET inputs=jsonb_build_object('evidence_count',7) WHERE workspace_id=$1 AND id=$2`, workspace, run)
	exec(CaptureBenchmarkCatalogSQL, workspace, run)
	exec(CaptureBenchmarkListingsSQL, workspace, run)
	type metrics struct {
		Mentions, Positive, Negative, Mixed int
		Themes                              []struct {
			Aspect   string
			Mentions int
		}
	}
	type listing struct {
		Price string `json:"normal_price"`
		Date  string `json:"observed_date"`
	}
	type result struct {
		Comparable    bool
		SharedSources int `json:"shared_sources"`
		Peer          struct {
			ID       string `json:"product_id"`
			Name     string
			Revision int
		}
		OwnMetrics   metrics   `json:"own_metrics"`
		PeerMetrics  metrics   `json:"peer_metrics"`
		OwnListings  []listing `json:"own_listings"`
		PeerListings []listing `json:"peer_listings"`
	}
	read := func(selected pgtype.UUID) result {
		t.Helper()
		var raw json.RawMessage
		var data result
		if err := tx.QueryRow(ctx, BenchmarkSQL, workspace, run, product, selected, "").Scan(&raw); err != nil || json.Unmarshal(raw, &data) != nil {
			t.Fatalf("load benchmark: %s (%v)", raw, err)
		}
		return data
	}
	current := read(pgtype.UUID{})
	if !current.Comparable || current.SharedSources != 1 || current.Peer.ID != peer.String() ||
		current.Peer.Revision != 3 || current.OwnMetrics.Mentions != 1 || current.OwnMetrics.Positive != 1 ||
		current.PeerMetrics.Mentions != 2 || current.PeerMetrics.Negative != 1 || current.PeerMetrics.Mixed != 1 ||
		len(current.PeerMetrics.Themes) != 2 || current.PeerMetrics.Themes[0].Aspect != "packaging-leak" ||
		current.PeerMetrics.Themes[0].Mentions != 2 {
		t.Fatalf("unexpected benchmark counts or attribution: %+v", current)
	}
	if len(current.OwnListings) != 2 || current.OwnListings[0].Price != "35000" ||
		current.OwnListings[1] != (listing{Price: "32000", Date: "2026-01-09"}) ||
		len(current.PeerListings) != 1 || current.PeerListings[0] != (listing{Price: "40000", Date: "2026-01-08"}) {
		t.Fatalf("snapshot did not isolate latest observations, date boundaries and dataset mode: %+v", current)
	}
	temporary := read(alternate)
	if temporary.Comparable || temporary.SharedSources != 0 || temporary.Peer.ID != alternate.String() ||
		temporary.PeerMetrics.Mentions != 1 || read(pgtype.UUID{}).Peer.ID != peer.String() ||
		len(temporary.PeerListings) != 1 || temporary.PeerListings[0].Price != "45000" {
		t.Fatalf("temporary comparator changed default or ignored source mismatch: %+v", temporary)
	}

	var raw json.RawMessage
	err = tx.QueryRow(ctx, EvidenceSQL, workspace, run, "mention", "", "", "", "", "", int64(0), "", "", "", "x", "", "latest", "packaging-leak", false,
		"", "", 1, nil, nil, BenchmarkEvidenceFilter{CompetitorProduct: peer.String()}).Scan(&raw)
	var evidence struct {
		Total   int
		Records []struct{ Reference string }
	}
	if err != nil || json.Unmarshal(raw, &evidence) != nil || evidence.Total != 2 || len(evidence.Records) != 2 {
		t.Fatalf("competitor theme counts differ from evidence: %s (%v)", raw, err)
	}
	for _, item := range evidence.Records {
		if item.Reference != "102" && item.Reference != "103" {
			t.Fatalf("ambiguous or unrelated competitor evidence: %+v", evidence)
		}
	}
	err = tx.QueryRow(ctx, EvidenceSQL, workspace, run, "mention", product.String(), "", "", "", "", int64(0), "", "", "", "x", "", "latest", "", false,
		"", "", 1, nil, nil, BenchmarkEvidenceFilter{OwnProduct: true}).Scan(&raw)
	if err != nil || json.Unmarshal(raw, &evidence) != nil || evidence.Total != 1 || len(evidence.Records) != 1 || evidence.Records[0].Reference != "101" {
		t.Fatalf("own product count differs from evidence: %s (%v)", raw, err)
	}

	exec("SET LOCAL ROLE NONE")
	exec(`INSERT INTO benchmark_listing_observations (workspace_id,id,kind,product_id,dataset_mode,observed_at,evidence)
		VALUES ($1,gen_random_uuid(),'peer',$2,'simulated','2026-01-10T12:00:00Z',
			'{"marketplace":"shopee","source_reference":"peer-ref","variant":"10 ml","normal_price":"999"}')`, workspace, peer)
	exec(`UPDATE catalog_product_comparisons SET competitor_product_id=$3,competitor_product_revision=1,revision=2
		WHERE workspace_id=$1 AND product_id=$2`, workspace, product, alternate)
	exec(`UPDATE catalog_competitor_products SET archived_at=now(),revision=4,name='Rival baru' WHERE workspace_id=$1 AND id=$2`, workspace, peer)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	pinned := read(pgtype.UUID{})
	if pinned.Peer.ID != peer.String() || pinned.Peer.Name != "Serum rival" || pinned.Peer.Revision != 3 ||
		len(pinned.PeerListings) != 1 || pinned.PeerListings[0].Price != "40000" {
		t.Fatalf("catalog changes altered the benchmark snapshot: %+v", pinned)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET authorization_blocked=true WHERE workspace_id=$1 AND profile='main'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if err := tx.QueryRow(ctx, BenchmarkSQL, workspace, run, product, nil, "").Scan(&raw); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("benchmark remained accessible after revocation: %v", err)
	}
}
