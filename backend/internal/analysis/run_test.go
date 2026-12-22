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

	"nexora/internal/platform/platformdb"
)

func TestStage5SerumFixture(t *testing.T) {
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
		var value pgtype.UUID
		if err := tx.QueryRow(ctx, sql, args...).Scan(&value); err != nil {
			t.Fatal(err)
		}
		return value
	}
	actor := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('fixture',gen_random_uuid()::text,'fixture@example.test','Fixture') RETURNING id`)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Analysis fixture','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'owner')`, workspace, actor)
	brand := id(`INSERT INTO catalog_brands(workspace_id,id,name) VALUES ($1,gen_random_uuid(),'Fixture') RETURNING id`, workspace)
	product := id(`INSERT INTO catalog_products(workspace_id,brand_id,id,name,category)
		VALUES ($1,$2,gen_random_uuid(),'Serum A','Beauty') RETURNING id`, workspace, brand)
	variant := id(`INSERT INTO catalog_variants(workspace_id,product_id,id,name)
		VALUES ($1,$2,gen_random_uuid(),'Regular') RETURNING id`, workspace, product)
	for _, channel := range []struct {
		platform string
		units    int
	}{{"shopee", 20}, {"tiktok_shop", 15}} {
		store := id(`INSERT INTO store_connections(workspace_id,id,name,platform)
			VALUES ($1,gen_random_uuid(),$2,$2) RETURNING id`, workspace, channel.platform)
		exec(`INSERT INTO sales_csv_sources (workspace_id,store_id,authorized_by,active) VALUES ($1,$2,$3,true)`, workspace, store, actor)
		exec(`INSERT INTO catalog_listings(workspace_id,id,product_id,store_id,variant_id,sku,external_listing_id)
			SELECT $1,gen_random_uuid(),$2,$3,$4,'sku-'||n,'listing-'||n FROM generate_series(1,2)n`, workspace, product, store, variant)
		for range 2 {
			importID := id(`INSERT INTO sales_imports(workspace_id,store_id,source_revision,platform,timezone,from_date,through_date,sha256,byte_size,status,created_by)
				VALUES ($1,$2,1,$3,'Asia/Jakarta','2026-01-01','2026-01-10',md5(gen_random_uuid()::text)||md5(gen_random_uuid()::text),100,'confirmed',$4)
				RETURNING id`, workspace, store, channel.platform, actor)
			exec(`WITH revision AS (
				INSERT INTO sales_dataset_revisions(workspace_id,store_id,source_revision,import_id,dataset_mode,confirmed_by,
					added_rows,updated_rows,duplicate_rows,rejected_rows,unmapped_rows)
				VALUES ($1,$2,1,$3,'simulated',$4,2,0,0,0,0) RETURNING revision
			)
			INSERT INTO sales_row_revisions(workspace_id,store_id,source_revision,source_row_id,dataset_revision,source_line,business_date,sku,units_sold,listing_id,listing_revision)
			SELECT $1,$2,1,l.sku,r.revision,2,'2026-01-08',l.sku,$5,l.id,l.revision
			FROM revision r CROSS JOIN catalog_listings l WHERE l.workspace_id=$1 AND l.store_id=$2`, workspace, store, importID, actor, channel.units)
		}
	}
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by)
		VALUES ($1,'fixture-reviews','shopee','fixture',$2)`, workspace, actor)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		SELECT $1,'fixture-reviews',1,'reviews',n::text,'2026-01-08',
			jsonb_build_object('hidden',n=12,'published_at','2026-01-07T12:00:00Z','source_listing_id','listing-1','text',CASE WHEN n=1 THEN 'Beli karena murah, tapi botol bocor.' END,'rating',CASE WHEN n<=8 THEN 4 ELSE 3 END)
		FROM generate_series(1,12)n`, workspace)
	exec(`INSERT INTO monitoring_rules(workspace_id,id,brand_id,product_id,kind,platform,term)
		VALUES ($1,gen_random_uuid(),$2,$3,'keyword','x','serum'),($1,gen_random_uuid(),$2,$3,'hashtag','x','#serum')`, workspace, brand, product)
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,active,authorized_by) VALUES ($1,'x','fixture',true,$2)`, workspace, actor)
	social := id(`INSERT INTO social_csv_imports(workspace_id,platform,account,generation,digest,report,mode,confirmed_at)
		VALUES ($1,'x','fixture',1,'fixture','{}','simulated',now()) RETURNING id`, workspace)
	exec(`INSERT INTO social_csv_records(workspace_id,platform,account,generation,source_id,import_id,record)
		SELECT $1,'x','fixture',1,n::text,$2,jsonb_build_object('published_at',
			CASE WHEN n<=20 THEN '2025-12-24T12:00:00Z' ELSE '2026-01-07T12:00:00Z' END,
			'content_type',CASE WHEN n IN (21,24,25,26) THEN 'reply' WHEN n IN (22,27) THEN 'comment' ELSE 'post' END,
			'parent_id',CASE n WHEN 21 THEN '22' WHEN 22 THEN '23' WHEN 24 THEN '99'
				WHEN 25 THEN '26' WHEN 26 THEN '25' WHEN 27 THEN '20' END,
			'text',CASE WHEN n=21 THEN 'Serum #serum teksturnya ringan, tapi tutup bocor. Mau retur.'
			            WHEN n=25 THEN 'Serum #serum botol tidak bocor dan teksturnya tidak ringan.'
			            WHEN n=26 THEN 'Serum #serum mau varian mini. Mau varian travel.'
			            WHEN n=1 OR n BETWEEN 22 AND 24 THEN 'Serum #serum tutup bocor'
			            ELSE 'Serum #serum' END)
		FROM generate_series(1,40)n`, workspace, social)
	run := id(`INSERT INTO analysis_runs (workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status)
		VALUES ($1,gen_random_uuid(),$2,'simulated','combined','2026-01-01','2026-01-10','Asia/Jakarta','running') RETURNING id`, workspace, actor)

	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	tag, err := tx.Exec(ctx, CaptureSQL, workspace, run, []SocialProfile{})
	if err != nil || tag.RowsAffected() != 55 {
		t.Fatalf("capture rows=%d, error=%v", tag.RowsAffected(), err)
	}
	exec(`UPDATE analysis_runs SET inputs=jsonb_build_object('evidence_count',$3::bigint,'voice_version','id-phrase-rules-v1') WHERE workspace_id=$1 AND id=$2`, workspace, run, tag.RowsAffected())
	exec(aggregateSQL, workspace, run, 1)
	exec(`UPDATE analysis_runs SET status='completed' WHERE workspace_id=$1 AND id=$2`, workspace, run)
	var raw []byte
	if err := tx.QueryRow(ctx, `SELECT result FROM analysis_runs WHERE workspace_id=$1 AND id=$2`, workspace, run).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var result struct {
		Totals struct {
			Units        int
			Reviews      int
			Rating       float64 `json:"average_rating"`
			Mentions     int
			Previous     int `json:"previous_mentions"`
			CurrentLeak  int `json:"cap_leak_mentions"`
			PreviousLeak int `json:"previous_cap_leak_mentions"`
		}
		Voice struct {
			Version string
			Samples []struct{ Mentions, Reviews int }
			Themes  []struct {
				Aspect            string
				Mentions, Reviews int
			}
		}
		Stores []struct {
			Platform string
			Units    int
		}
	}
	if err := json.Unmarshal(raw, &result); err != nil {
		t.Fatal(err)
	}
	total := result.Totals
	if total.Units != 70 || total.Reviews != 11 || total.Rating != 3.7 || total.Mentions != 20 || total.Previous != 20 || total.CurrentLeak != 4 || total.PreviousLeak != 1 {
		t.Fatalf("unexpected totals: %s", raw)
	}
	if len(result.Stores) != 2 || result.Stores[0].Platform != "shopee" || result.Stores[0].Units != 40 || result.Stores[1].Units != 30 {
		t.Fatalf("unexpected split: %s", raw)
	}
	if result.Voice.Version != "id-phrase-rules-v1" || len(result.Voice.Samples) != 1 ||
		result.Voice.Samples[0].Mentions != 20 || result.Voice.Samples[0].Reviews != 1 {
		t.Fatalf("unexpected voice denominators: %+v", result.Voice)
	}
	wantThemes := map[string][2]int{
		"packaging-leak": {4, 1}, "texture-praise": {1, 0}, "return-intent": {1, 0},
		"variant-request": {1, 0}, "price-motivation": {0, 1},
	}
	for _, theme := range result.Voice.Themes {
		if want, ok := wantThemes[theme.Aspect]; !ok || want != [2]int{theme.Mentions, theme.Reviews} {
			t.Fatalf("unexpected theme %+v", theme)
		}
		delete(wantThemes, theme.Aspect)
	}
	if len(wantThemes) != 0 {
		t.Fatalf("missing themes: %v", wantThemes)
	}
	var aspectEvidence struct {
		Total   int
		Records []struct {
			Body    string
			Aspects []string `json:"voice_aspects"`
		}
	}
	err = tx.QueryRow(ctx, EvidenceSQL, workspace, run, "mention", product.String(), "", "", "", "", int64(0), "", "", "", "", "", "latest", "texture-praise", false, "", "", 1, nil, nil, nil).Scan(&raw)
	if err != nil || json.Unmarshal(raw, &aspectEvidence) != nil || aspectEvidence.Total != 1 ||
		len(aspectEvidence.Records) != 1 || len(aspectEvidence.Records[0].Aspects) != 3 ||
		aspectEvidence.Records[0].Body != "Serum #serum teksturnya ringan, tapi tutup bocor. Mau retur." {
		t.Fatalf("unexpected mixed-aspect evidence: %s (%v)", raw, err)
	}
	type evidencePage struct {
		Total   int
		Next    *int64
		Ratings map[string]int `json:"rating_distribution"`
		Records []struct {
			ID        int64
			Reference string
			Rating    *int
			Account   string `json:"source_account"`
			Parent    string `json:"parent_reference"`
		}
	}
	queryEvidence := func(kind, period, rating, platform, content, sort string, cursor int64) (evidencePage, error) {
		t.Helper()
		var page evidencePage
		var payload []byte
		err := tx.QueryRow(ctx, EvidenceSQL, workspace, run, kind, "", "", period, "", "", cursor, "", rating, "", platform, content, sort, "", false, "", "", 1, nil, nil, nil).Scan(&payload)
		if err == nil {
			err = json.Unmarshal(payload, &page)
		}
		return page, err
	}
	socialPage, err := queryEvidence("mention", "", "", "x", "reply", "latest", 0)
	if err != nil || socialPage.Total != 4 || len(socialPage.Records) != 4 || socialPage.Records[0].Account != "fixture" {
		t.Fatalf("unexpected social evidence: %+v (%v)", socialPage, err)
	}
	type threadEvidence struct {
		Total   int
		Threads struct {
			Linked, Mentions, Total int
			Items                   []struct {
				Reference string `json:"thread_reference"`
				Mentions  int
			}
		}
		Records []struct {
			Reference string
			Thread    *string `json:"thread_reference"`
		}
	}
	readThreadEvidence := func(thread, platform, period string, page int) threadEvidence {
		t.Helper()
		var result threadEvidence
		err := tx.QueryRow(ctx, EvidenceSQL, workspace, run, "mention", "", "", period, "", "", int64(0),
			"", "", "", "x", "", "latest", "", false, thread, platform, page, nil, nil, nil).Scan(&raw)
		if err != nil || json.Unmarshal(raw, &result) != nil {
			t.Fatalf("could not load thread evidence: %s (%v)", raw, err)
		}
		return result
	}
	cluster := readThreadEvidence("23", "x", "", 1)
	if cluster.Total != 3 || len(cluster.Records) != 3 || cluster.Threads.Mentions != 20 || cluster.Threads.Linked != 17 ||
		cluster.Threads.Total != 15 || len(cluster.Threads.Items) != 5 ||
		cluster.Threads.Items[0].Reference != "23" || cluster.Threads.Items[0].Mentions != 3 {
		t.Fatalf("unexpected thread drill-down: %+v", cluster)
	}
	for _, record := range cluster.Records {
		if record.Thread == nil || *record.Thread != "23" {
			t.Fatalf("thread drill-down included an unrelated row: %+v", record)
		}
	}
	secondThreads := readThreadEvidence("", "", "", 2)
	if len(secondThreads.Threads.Items) != 5 || secondThreads.Threads.Items[0].Reference == "23" || secondThreads.Total != 20 {
		t.Fatalf("summary pagination changed the evidence scope: %+v", secondThreads)
	}
	previousThread := readThreadEvidence("20", "x", "previous", 1)
	if previousThread.Total != 1 || previousThread.Threads.Mentions != 20 || previousThread.Records[0].Reference != "20" {
		t.Fatalf("previous-period thread returned the wrong evidence: %+v", previousThread)
	}
	if otherPlatform := readThreadEvidence("23", "youtube", "", 1); otherPlatform.Total != 0 {
		t.Fatalf("thread leaked across platforms: %+v", otherPlatform)
	}
	reviewPage, err := queryEvidence("review", "", "4", "shopee", "", "rating-high", 0)
	if err != nil || reviewPage.Total != 8 || reviewPage.Ratings["3"] != 0 || reviewPage.Ratings["4"] != 8 {
		t.Fatalf("unexpected review evidence: %+v (%v)", reviewPage, err)
	}
	for _, order := range []struct {
		sort        string
		first, last int
	}{{"rating-high", 4, 3}, {"rating-low", 3, 4}} {
		page, err := queryEvidence("review", "", "", "", "", order.sort, 0)
		if err != nil || len(page.Records) != 11 {
			t.Fatalf("review sort %s returned %d rows (%v)", order.sort, len(page.Records), err)
		}
		first, last := page.Records[0].Rating, page.Records[10].Rating
		if first == nil || last == nil || *first != order.first || *last != order.last {
			t.Fatalf("unexpected rating order for %s: %+v", order.sort, page.Records)
		}
	}
	first, err := queryEvidence("", "all", "", "", "", "latest", 0)
	if err != nil || first.Total != 55 || len(first.Records) != 50 || first.Next == nil {
		t.Fatalf("first evidence page has %d/%d records, cursor %v (%v)", len(first.Records), first.Total, first.Next, err)
	}
	second, err := queryEvidence("", "all", "", "", "", "latest", *first.Next)
	if err != nil || len(second.Records) != 5 || second.Next != nil {
		t.Fatalf("second evidence page has %d records, cursor %v (%v)", len(second.Records), second.Next, err)
	}
	seen := map[int64]bool{}
	for _, row := range append(first.Records, second.Records...) {
		if seen[row.ID] {
			t.Fatalf("evidence %d repeated across pages", row.ID)
		}
		seen[row.ID] = true
	}
	if !t.Run("published connector mentions and access", func(t *testing.T) {
		testConnectorMentions(t, ctx, tx, workspace, actor, brand, product)
	}) {
		return
	}
	exec("SET LOCAL ROLE NONE")
	exec("UPDATE social_csv_sources SET active=false WHERE workspace_id=$1", workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	var visible int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM analysis_evidence WHERE workspace_id=$1 AND run_id=$2`, workspace, run).Scan(&visible); err != nil || visible != 15 {
		t.Fatalf("visible evidence after revocation: %d (%v)", visible, err)
	}
	if _, err := queryEvidence("review", "", "", "", "", "latest", 0); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("run evidence stayed available after revocation: %v", err)
	}
	other := id("SELECT gen_random_uuid()")
	if err := SetScope(ctx, tx, other); err != nil {
		t.Fatal(err)
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM analysis_evidence WHERE workspace_id=$1`, workspace).Scan(&visible); err != nil || visible != 0 {
		t.Fatalf("another workspace saw %d rows: %v", visible, err)
	}
}

func testConnectorMentions(t *testing.T, ctx context.Context, tx pgx.Tx, workspace, actor, brand, product pgtype.UUID) {
	t.Helper()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec("SET LOCAL ROLE NONE")
	exec(`INSERT INTO monitoring_rules(workspace_id,id,brand_id,product_id,kind,platform,term)
		SELECT $1,gen_random_uuid(),$2,$3,'keyword',p,'serum' FROM unnest(ARRAY['instagram','youtube','tiktok']) p`, workspace, brand, product)
	exec(`INSERT INTO source_connections(workspace_id,profile,platform,binding,authorized_by,synced_at)
		VALUES ($1,'x-api','x','x-binding',$2,now()), ($1,'instagram-api','instagram','ig-binding',$2,now()),
		       ($1,'youtube-api','youtube','yt-binding',$2,now()), ($1,'tiktok-api','tiktok','tt-binding',$2,now()),
		       ($1,'x-profile','x','xp-binding',$2,now()), ($1,'youtube-profile','youtube','ytp-binding',$2,now()),
		       ($1,'licensed','youtube','licensed-binding',$2,now()),
		       ($1,'other-licensed','youtube','other-licensed-binding',$2,now()),
		       ($1,'reconfigured','x','old-binding',$2,now())`, workspace, actor)
	exec(`INSERT INTO source_records(workspace_id,profile,generation,stream,source_id,source_updated_at,payload)
		VALUES
		($1,'x-api',1,'posts','21','2026-01-08','{"created_at":"2026-01-07T12:00:00Z","text":"Serum #serum from X","author_id":"123","conversation_id":"20","referenced_tweets":[{"type":"replied_to","id":"19"}],"public_metrics":{"like_count":0,"reply_count":3}}'),
		($1,'x-api',1,'posts','301','2026-01-08','{"created_at":"2026-01-07T12:00:00Z","text":"Serum with likes","public_metrics":{"like_count":4}}'),
		($1,'x-api',1,'posts','302','2026-01-08','{"created_at":"not a date","text":"Serum malformed"}'),
		($1,'x-api',1,'posts','303','2026-01-08','{"created_at":"2026-01-07T12:00:00Z","text":"Off-topic"}'),
		($1,'reconfigured',1,'posts','307','2026-01-08','{"created_at":"2026-01-07T12:00:00Z","text":"Serum obsolete binding"}'),
		($1,'instagram-api',1,'hashtags','308','2026-01-08','{"media":{"timestamp":"2026-01-07T12:00:00+0000","caption":"Serum caption","permalink":"https://www.instagram.com/p/allowed/","like_count":1}}'),
		($1,'youtube-api',1,'search','abcdefghijk','2026-01-08','{"snippet":{"publishedAt":"2026-01-07T12:00:00Z","channelId":"channel-1","title":"Serum title","description":"description"},"statistics":{"viewCount":"6"}}'),
		($1,'youtube-api',1,'replies','comment-1','2026-01-08','{"published_at":"2026-01-07T12:00:00Z","video_id":"abcdefghijk","parent_id":"comment-0","author_channel_id":"UCabcdefghijklmnopqrstuv","text":"Serum reply","like_count":7}'),
		($1,'youtube-profile',1,'profiles','UCabcdefghijklmnopqrstuv','2026-01-08','{"snippet":{"title":"YouTube commenter"},"statistics":{"subscriberCount":"5","hiddenSubscriberCount":false}}'),
		($1,'x-profile',1,'profiles','123','2026-01-08','{"name":"X author","username":"serumfan","protected":false,"public_metrics":{"followers_count":0}}'),
		($1,'licensed',1,'posts','abcdefghijk','2026-01-07','{"platform":"youtube","hidden":false,"published_at":"2026-01-06T12:00:00Z","text":"Serum licensed duplicate","creator_id":"duplicate-loser"}'),
		($1,'licensed',1,'comments','parent-2','2026-01-08','{"platform":"youtube","hidden":false,"published_at":"2026-01-07T12:00:00Z","text":"Serum licensed comment","parent_id":"abcdefghijk","thread_id":"abcdefghijk","metrics":{"followers":0},"creator_id":"creator-1"}'),
		($1,'licensed',1,'replies','reply-2','2026-01-08','{"platform":"youtube","hidden":false,"published_at":"2026-01-07T12:00:00Z","text":"Serum licensed reply","source_account":"channel-2","source_url":"https://www.youtube.com/watch?v=abcdefghijk","parent_id":"parent-2","thread_id":"abcdefghijk","metrics":{"followers":12},"creator_id":"creator-1","campaign_id":"launch"}'),
		($1,'licensed',1,'replies','reply-hidden','2026-01-08','{"platform":"youtube","hidden":true}'),
		($1,'other-licensed',1,'posts','previous-promo','2025-12-30','{"platform":"youtube","hidden":false,"published_at":"2025-12-27T12:00:00Z","text":"Serum in previous period","creator_id":"creator-1","campaign_id":"launch"}'),
		($1,'tiktok-api',1,'posts','309','2026-01-08',jsonb_build_object('create_time',extract(epoch from timestamptz '2026-01-07 12:00:00Z')::bigint,'video_description','Serum caption','share_count',0,'share_url','https://www.tiktok.com/@demo/video/309?tracking=1'))`, workspace)
	var connectorRun pgtype.UUID
	if err := tx.QueryRow(ctx, `INSERT INTO analysis_runs (workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-01','2026-01-10','Asia/Jakarta','running') RETURNING id`, workspace, actor).Scan(&connectorRun); err != nil {
		t.Fatal(err)
	}
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	profiles := []SocialProfile{
		{ID: "x-api", Binding: "x-binding", Adapter: "x", Streams: []string{"posts"}},
		{ID: "reconfigured", Binding: "new-binding", Adapter: "x", Streams: []string{"posts"}},
		{ID: "instagram-api", Binding: "ig-binding", Adapter: "instagram_hashtag", Streams: []string{"hashtags"}},
		{ID: "youtube-api", Binding: "yt-binding", Adapter: "youtube", Streams: []string{"search", "replies"}},
		{ID: "x-profile", Binding: "xp-binding", Adapter: "x_profile", Streams: []string{"profiles"}},
		{ID: "youtube-profile", Binding: "ytp-binding", Adapter: "youtube", Streams: []string{"profiles"}},
		{ID: "tiktok-api", Binding: "tt-binding", Adapter: "tiktok_display", Streams: []string{"posts"}},
		{ID: "licensed", Binding: "licensed-binding", Adapter: "licensed_social", Streams: []string{"posts", "comments", "replies"}},
		{ID: "other-licensed", Binding: "other-licensed-binding", Adapter: "licensed_social", Streams: []string{"posts"}},
	}
	tag, err := tx.Exec(ctx, CaptureSQL, workspace, connectorRun, profiles)
	if err != nil || tag.RowsAffected() != 48 {
		t.Fatalf("capture rows=%d, error=%v", tag.RowsAffected(), err)
	}
	tagProfiles, err := tx.Exec(ctx, CapturePublicProfilesSQL, workspace, connectorRun, profiles)
	if err != nil || tagProfiles.RowsAffected() != 2 {
		t.Fatalf("captured public profiles=%d, error=%v", tagProfiles.RowsAffected(), err)
	}
	exec(`UPDATE analysis_runs SET inputs=jsonb_build_object('evidence_count',$3::bigint) WHERE workspace_id=$1 AND id=$2`, workspace, connectorRun, tag.RowsAffected())
	exec(aggregateSQL, workspace, connectorRun, 1)
	evidence := func(platform, sort string) (json.RawMessage, error) {
		t.Helper()
		var data json.RawMessage
		err := tx.QueryRow(ctx, EvidenceSQL, workspace, connectorRun, "mention", "", "", "", "", "", int64(0), "", "", "", platform, "", sort, "", false, "", "", 1, (*ContributionFilter)(nil), nil, nil).Scan(&data)
		return data, err
	}
	data, err := evidence("x", "likes")
	type evidencePage struct {
		Total         int
		Contributions *struct {
			Mentions, Linked, Total int
			Items                   []struct {
				Platform, Source, Reference string
				Mentions                    int
			}
		}
		Records []struct {
			Reference         string
			Metrics           map[string]int `json:"social_metrics"`
			Parent            string         `json:"parent_reference"`
			Thread            string         `json:"thread_reference"`
			Account           string         `json:"source_account"`
			URL               string         `json:"source_url"`
			Creator           string         `json:"creator_reference"`
			Campaign          string         `json:"campaign_reference"`
			AttributionSource string         `json:"attribution_source"`
			Profile           *struct {
				Name     string    `json:"display_name"`
				Username string    `json:"username"`
				Observed time.Time `json:"observed_at"`
				Revision int       `json:"source_revision"`
			} `json:"public_profile"`
		}
	}
	var ordered evidencePage
	if err != nil || json.Unmarshal(data, &ordered) != nil || ordered.Total != 21 || len(ordered.Records) != 21 {
		t.Fatalf("unexpected X evidence: %s (%v)", data, err)
	}
	first, second := ordered.Records[0], ordered.Records[1]
	likes, hasLikes := second.Metrics["likes"]
	if first.Reference != "301" || first.Metrics["likes"] != 4 || first.Thread != "" || second.Reference != "21" ||
		!hasLikes || likes != 0 || (second.Parent != "19" || second.Thread != "20") || ordered.Records[2].Metrics != nil ||
		second.Profile == nil || second.Profile.Name != "X author" || second.Profile.Username != "serumfan" ||
		second.Profile.Revision != 1 || second.Profile.Observed.IsZero() || second.Metrics["followers"] != 0 {
		t.Fatalf("unexpected metrics or ordering: %+v", ordered.Records[:3])
	}
	data, err = evidence("youtube", "followers")
	ordered = evidencePage{}
	if err != nil || json.Unmarshal(data, &ordered) != nil || ordered.Total != 4 || len(ordered.Records) != 4 {
		t.Fatalf("unexpected YouTube evidence: %s (%v)", data, err)
	}
	first, second = ordered.Records[0], ordered.Records[1]
	third := ordered.Records[2]
	followers, hasFollowers := third.Metrics["followers"]
	if first.Reference != "reply-2" || first.Metrics["followers"] != 12 || first.Parent != "parent-2" ||
		first.Thread != "abcdefghijk" || first.Account != "channel-2" || first.URL != "https://www.youtube.com/watch?v=abcdefghijk" ||
		second.Reference != "comment-1" || second.Profile == nil || second.Profile.Name != "YouTube commenter" ||
		second.Metrics["followers"] != 5 || second.Metrics["likes"] != 7 || third.Reference != "parent-2" ||
		!hasFollowers || followers != 0 || ordered.Records[3].Profile != nil {
		t.Fatalf("unexpected YouTube context: %+v", ordered.Records)
	}

	contributions := func(period, query string, filter ContributionFilter) evidencePage {
		t.Helper()
		var raw json.RawMessage
		var result evidencePage
		err := tx.QueryRow(ctx, EvidenceSQL, workspace, connectorRun, "mention", "", "", period, query, "", int64(0), "", "", "",
			"youtube", "", "latest", "", false, "", "", 1, &filter, nil, nil).Scan(&raw)
		if err != nil || json.Unmarshal(raw, &result) != nil || result.Contributions == nil {
			t.Fatalf("unexpected attribution response: %s (%v)", raw, err)
		}
		return result
	}
	creators := contributions("all", "", ContributionFilter{Kind: "creator", Page: 1})
	items := creators.Contributions.Items
	if creators.Total != 5 || creators.Contributions.Mentions != 5 || creators.Contributions.Linked != 3 ||
		creators.Contributions.Total != 2 || len(items) != 2 || items[0].Source != "licensed" ||
		items[0].Reference != "creator-1" || items[0].Mentions != 2 || items[1].Source != "other-licensed" || items[1].Mentions != 1 {
		t.Fatalf("creator grouping or denominator differs: %+v", creators.Contributions)
	}
	campaign := contributions("all", "", ContributionFilter{Kind: "campaign", Page: 1, Reference: "launch", Platform: "youtube", Source: "licensed"})
	if campaign.Total != 1 || len(campaign.Records) != 1 || campaign.Records[0].Reference != "reply-2" ||
		campaign.Records[0].Campaign != "launch" || campaign.Records[0].Creator != "creator-1" ||
		campaign.Records[0].AttributionSource != "licensed" || campaign.Contributions.Mentions != 5 || campaign.Contributions.Linked != 2 {
		t.Fatalf("campaign drill-down changed scope or mixed profiles: %+v", campaign)
	}
	filtered := contributions("", "Serum licensed comment", ContributionFilter{Kind: "campaign", Page: 1})
	if filtered.Total != 1 || len(filtered.Records) != 1 || filtered.Contributions.Mentions != 1 || filtered.Contributions.Linked != 0 ||
		filtered.Records[0].Campaign != "" {
		t.Fatalf("unattributed evidence gained a campaign: %+v", filtered)
	}
	next := contributions("all", "", ContributionFilter{Kind: "creator", Page: 2})
	if next.Contributions.Total != 2 || len(next.Contributions.Items) != 0 {
		t.Fatalf("unexpected creator pagination: %+v", next.Contributions)
	}

	assertXProfile := func(wantName string) {
		t.Helper()
		data, err := evidence("x", "likes")
		var current evidencePage
		if err != nil || json.Unmarshal(data, &current) != nil || current.Total != 21 || len(current.Records) < 2 {
			t.Fatalf("profile update changed mention access: %s (%v)", data, err)
		}
		record := current.Records[1]
		followers, hasFollowers := record.Metrics["followers"]
		if wantName == "" {
			if record.Profile != nil || hasFollowers {
				t.Fatalf("unavailable profile remained visible: %+v", record)
			}
		} else if record.Profile == nil || record.Profile.Name != wantName || !hasFollowers || followers != 0 {
			t.Fatalf("captured profile changed: %+v", record)
		}
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_records SET revision=2,payload='{"name":"Renamed","protected":false,"public_metrics":{"followers_count":99}}'
		WHERE workspace_id=$1 AND profile='x-profile'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	assertXProfile("X author")
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET authorization_blocked=true WHERE workspace_id=$1 AND profile='x-profile'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	assertXProfile("")
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE source_connections SET authorization_blocked=false WHERE workspace_id=$1 AND profile='x-profile'`, workspace)
	exec(`INSERT INTO source_record_revisions(workspace_id,profile,generation,stream,source_id,revision,cycle_id,source_updated_at,payload)
		VALUES ($1,'x-profile',1,'profiles','123',3,gen_random_uuid(),'2026-01-09','{"protected":true}')`, workspace)
	exec(`UPDATE source_records SET revision=4 WHERE workspace_id=$1 AND profile='x-profile'`, workspace)
	exec(`UPDATE source_records SET revision=2,payload='{"snippet":{"title":"YouTube commenter"},"statistics":{"hiddenSubscriberCount":true}}'
		WHERE workspace_id=$1 AND profile='youtube-profile'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	assertXProfile("")
	data, err = evidence("youtube", "likes")
	ordered = evidencePage{}
	if err != nil || json.Unmarshal(data, &ordered) != nil || ordered.Total != 4 || len(ordered.Records) != 4 {
		t.Fatalf("profile visibility changed YouTube mentions: %s (%v)", data, err)
	}
	_, hasFollowers = ordered.Records[0].Metrics["followers"]
	if ordered.Records[0].Reference != "comment-1" || ordered.Records[0].Profile != nil || hasFollowers ||
		ordered.Records[0].Metrics["likes"] != 7 {
		t.Fatalf("hidden subscriber data remained visible: %+v", ordered.Records[0])
	}

	exec("SET LOCAL ROLE NONE")
	q := platformdb.New(tx)
	queue := func() platformdb.QueueSourceConnectionRow {
		t.Helper()
		cycle, err := q.QueueSourceConnection(ctx, platformdb.QueueSourceConnectionParams{
			WorkspaceID: workspace, Profile: "x-api", Binding: "x-binding",
		})
		if err != nil {
			t.Fatal(err)
		}
		return cycle
	}
	cycle := queue()
	if err := q.FailSourceCycle(ctx, platformdb.FailSourceCycleParams{
		WorkspaceID: workspace, Profile: "x-api", Generation: cycle.Generation, CycleID: cycle.CycleID,
		ErrorCode: pgtype.Text{String: "AUTHORIZATION_REQUIRED", Valid: true},
	}); err != nil {
		t.Fatal(err)
	}
	queue()
	if err := q.UpdateSourcePage(ctx, platformdb.UpdateSourcePageParams{
		WorkspaceID: workspace, Profile: "x-api", NextCursor: "page-2",
	}); err != nil {
		t.Fatal(err)
	}
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if _, err := evidence("", "latest"); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("snapshot remained readable during an incomplete authorization retry: %v", err)
	}
	exec("SET LOCAL ROLE NONE")
	if err := q.UpdateSourcePage(ctx, platformdb.UpdateSourcePageParams{
		WorkspaceID: workspace, Profile: "x-api", Complete: true, NextCheckpoint: "restored",
	}); err != nil {
		t.Fatal(err)
	}
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if _, err := evidence("", "latest"); err != nil {
		t.Fatalf("successful sync did not restore visibility: %v", err)
	}
	exec("SET LOCAL ROLE NONE")
	if err := q.DisableSourceConnection(ctx, platformdb.DisableSourceConnectionParams{
		WorkspaceID: workspace, Profile: "x-api",
	}); err != nil {
		t.Fatal(err)
	}
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if _, err := evidence("", "latest"); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("snapshot remained readable after disconnect: %v", err)
	}

	exec("SET LOCAL ROLE NONE")
	// Restore the X fixture's grant to isolate the licensed feed's withdrawal.
	exec(`UPDATE source_connections SET active=true,status='ready',revoked_at=NULL WHERE workspace_id=$1 AND profile='x-api'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if _, err := evidence("", "latest"); err != nil {
		t.Fatalf("fixture grant should allow the snapshot: %v", err)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`INSERT INTO source_record_revisions(workspace_id,profile,generation,stream,source_id,revision,cycle_id,source_updated_at,payload)
		VALUES ($1,'licensed',1,'replies','reply-2',2,gen_random_uuid(),'2026-01-09','{"platform":"youtube","hidden":true}')`, workspace)
	exec(`UPDATE source_records SET revision=3, source_updated_at='2026-01-10'
		WHERE workspace_id=$1 AND profile='licensed' AND stream='replies' AND source_id='reply-2'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if _, err := evidence("", "latest"); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("withdrawn snapshot returned after republication: %v", err)
	}
	if err := tx.QueryRow(ctx, EvidenceSQL, workspace, connectorRun, "mention", "", "", "all", "", "", int64(0),
		"", "", "", "youtube", "", "latest", "", false, "", "", 1,
		ContributionFilter{Kind: "campaign", Reference: "launch", Platform: "youtube", Source: "licensed", Page: 1},
		nil,
		nil,
	).Scan(&data); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("withdrawn mention remained accessible through attribution: %v", err)
	}
}
