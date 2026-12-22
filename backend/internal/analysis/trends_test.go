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

func TestMarketTrendsRecountsParfumMiniWithoutDominantThread(t *testing.T) {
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
		VALUES ('trend-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Parfum Mini','simulated') RETURNING id`)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'editor')`, workspace, actor)
	exec(`INSERT INTO social_csv_sources(workspace_id,platform,account,active,authorized_by)
		VALUES ($1,'tiktok','parfum-sample',true,$2),($1,'tiktok','new-source',true,$2)`, workspace, actor)
	rule := id(`SELECT gen_random_uuid()`)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-08','2026-01-14','Asia/Jakarta','completed','{"evidence_count":501}') RETURNING id`, workspace, actor)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,happened_on,body,matched_rules,thread_reference)
		SELECT $1::uuid,$2::uuid,'mention','tiktok','parfum-sample',1,1,'previous-'||n,'2026-01-04'::date,
		       CASE WHEN n<=12 THEN 'Minta parfum mini' ELSE 'Parfum untuk hadiah' END,
		       jsonb_build_array(jsonb_build_object('id',$3::uuid,'term','parfum')),'prev-'||n
		FROM generate_series(1,200) n
		UNION ALL
		SELECT $1,$2,'mention','tiktok','parfum-sample',1,1,'current-'||n,'2026-01-10'::date,
		       CASE WHEN n<=24 OR n BETWEEN 101 AND 112 THEN 'Ada parfum mini?' ELSE 'Parfum untuk hadiah' END,
		       jsonb_build_array(jsonb_build_object('id',$3::uuid,'term','parfum')),
		       CASE WHEN n<=100 THEN 'video-v' ELSE 'current-'||n END
		FROM generate_series(1,300) n
		UNION ALL
		SELECT $1,$2,'mention','tiktok','new-source',1,1,'without-thread','2026-01-10','Sampel tanpa utas','[]',NULL`, workspace, run, rule)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	type period struct {
		Mentions int
		Topic    int `json:"topic_mentions"`
	}
	type comparison struct {
		Previous, Current period
		Comparable        bool
	}
	type trends struct {
		PreviousFrom    string `json:"previous_from"`
		PreviousThrough string `json:"previous_through"`
		Observed        comparison
		Without         *comparison `json:"without_dominant"`
		Dominant        *struct {
			Reference string `json:"thread_reference"`
			Mentions  int
			Topic     int `json:"topic_mentions"`
		} `json:"dominant_thread"`
		Rules []struct{ ID, Term string }
	}
	read := func(topic, ruleID string) trends {
		t.Helper()
		var raw json.RawMessage
		var result trends
		err := tx.QueryRow(ctx, TrendsSQL, workspace, run, "", "tiktok", topic, ruleID).Scan(&raw)
		if err != nil || json.Unmarshal(raw, &result) != nil {
			t.Fatalf("could not read trends: %s (%v)", raw, err)
		}
		return result
	}
	result := read("MINI", rule.String())
	if result.PreviousFrom != "2026-01-01" || result.PreviousThrough != "2026-01-07" ||
		!result.Observed.Comparable || result.Observed.Previous != (period{200, 12}) || result.Observed.Current != (period{300, 36}) ||
		result.Dominant == nil || result.Dominant.Reference != "video-v" || result.Dominant.Topic != 24 || result.Dominant.Mentions != 100 ||
		result.Without == nil || !result.Without.Comparable || result.Without.Previous != (period{200, 12}) || result.Without.Current != (period{200, 12}) ||
		len(result.Rules) != 1 || result.Rules[0].ID != rule.String() {
		t.Fatalf("unexpected trend comparison: %+v", result)
	}
	changedScope := read("mini", "")
	if changedScope.Observed.Comparable || changedScope.Observed.Current.Mentions != 301 ||
		changedScope.Without == nil || changedScope.Without.Comparable {
		t.Fatalf("changed source coverage remained comparable: %+v", changedScope)
	}
	noThread := read("tanpa utas", "")
	if noThread.Observed.Current.Topic != 1 || noThread.Dominant != nil || noThread.Without != nil {
		t.Fatalf("missing thread ID yielded an exclusion: %+v", noThread)
	}

	var raw json.RawMessage
	err = tx.QueryRow(ctx, EvidenceSQL, workspace, run, "mention", "", "", "", "", "", int64(0), "", "", "", "tiktok", "", "latest", "", false, "", "", 1, nil,
		TrendEvidenceFilter{Rule: rule.String(), Topic: "mini", ExcludeThread: "video-v", ExcludePlatform: "tiktok"}, nil).Scan(&raw)
	var evidence struct {
		Total   int
		Records []struct{ Reference string }
	}
	if err != nil || json.Unmarshal(raw, &evidence) != nil || evidence.Total != 12 || len(evidence.Records) != 12 {
		t.Fatalf("trend numerator differs from evidence: %s (%v)", raw, err)
	}
	exec("SET LOCAL ROLE NONE")
	exec(`UPDATE social_csv_sources SET active=false WHERE workspace_id=$1 AND account='parfum-sample'`, workspace)
	if err := SetScope(ctx, tx, workspace); err != nil {
		t.Fatal(err)
	}
	if err := tx.QueryRow(ctx, TrendsSQL, workspace, run, "", "tiktok", "mini", rule.String()).Scan(&raw); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("trend remained visible after access was revoked: %v", err)
	}
}
