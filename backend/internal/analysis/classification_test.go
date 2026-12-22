package analysis

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/rivertype"
)

func TestClassificationBatchesResumeAndPublishOnce(t *testing.T) {
	dsn := os.Getenv("NEXORA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires migrated PostgreSQL")
	}
	ctx := t.Context()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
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
	actor := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('classifier-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	defer exec("DELETE FROM identity_users WHERE id=$1", actor)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Classifier fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'owner')`, workspace, actor)
	exec(`INSERT INTO social_csv_sources (workspace_id,platform,account,active,authorized_by) VALUES ($1,'x','private-source',true,$2)`, workspace, actor)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-08','2026-01-14','Asia/Jakarta','completed','{"evidence_count":16}') RETURNING id`, workspace, actor)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,happened_on,body)
		SELECT $1,$2,'mention','x','private-source',1,1,'private-ref-'||n,
			CASE WHEN n=16 THEN date '2026-01-04' ELSE date '2026-01-10' END,
			CASE WHEN n=13 THEN 'Bagus tapi wanginya cepat hilang.' WHEN n=14 THEN repeat('a',4001)
				WHEN n=15 THEN E' \t' WHEN n=16 THEN 'private-history' ELSE 'Nggak bocor kok.' END
		FROM generate_series(1,16) n ORDER BY n`, workspace, run)
	exec(`INSERT INTO analysis_classification_jobs(workspace_id,run_id,actor_id,model,prompt_version,taxonomy_version,configuration,candidates,eligible)
		VALUES ($1,$2,$3,'fixture-model',$4,$5,$6,15,13)`, workspace, run, actor, ClassificationPromptVersion,
		ClassificationTaxonomyVersion, ClassificationConfiguration())

	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		call := calls.Add(1)
		var request struct {
			Model string
			Input string
			Store *bool
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if request.Model != "fixture-model" || request.Store == nil || *request.Store || strings.Contains(request.Input, "private-") {
			t.Errorf("overbroad batch payload: %s", request.Input)
		}
		var input []map[string]any
		if err := json.Unmarshal([]byte(request.Input), &input); err != nil {
			t.Error(err)
		}
		if (call == 1 && len(input) != 12) || (call > 1 && len(input) != 1) {
			t.Errorf("unexpected batch size %d for call %d", len(input), call)
		}
		type output struct {
			Index int `json:"index"`
			ClassificationLabels
		}
		records := make([]output, 0, len(input))
		for index := len(input) - 1; index >= 0; index-- {
			if len(input[index]) != 3 || input[index]["kind"] != "mention" || input[index]["index"] != float64(index) {
				t.Errorf("unexpected model record: %+v", input[index])
			}
			sentiment := "positive"
			if call == 2 {
				sentiment = "outside-taxonomy"
			} else if input[index]["text"] == "Bagus tapi wanginya cepat hilang." {
				sentiment = "unclassified"
			}
			records = append(records, output{index, ClassificationLabels{sentiment, []string{"packaging"}, []string{"leak"}, []string{}}})
		}
		labels, _ := json.Marshal(map[string]any{"records": records})
		fmt.Fprintf(w, `{"status":"completed","output":[{"type":"message","role":"assistant","content":[{"type":"output_text","text":%s}]}]}`, mustJSONText(t, string(labels)))
	}))
	defer server.Close()
	classifier := NewClassifier("fixture-key", "fixture-model")
	classifier.provider.endpoint = server.URL
	worker := &ClassificationWorker{Pool: pool, Classifier: classifier}
	job := &river.Job[ClassificationArgs]{JobRow: &rivertype.JobRow{Attempt: 1, MaxAttempts: 3},
		Args: ClassificationArgs{WorkspaceID: workspace, RunID: run, Execution: 1}}
	var snooze *rivertype.JobSnoozeError
	if err := worker.Work(ctx, job); !errors.As(err, &snooze) {
		t.Fatalf("expected first batch to snooze, got %v", err)
	}
	state := func(wantStatus string, wantProcessed int, wantFailure string) {
		t.Helper()
		var status, failure string
		var processed, stored int
		err := pool.QueryRow(ctx, `SELECT status,processed,coalesce(failure_code,''),(
			SELECT count(*) FROM analysis_classification_labels l WHERE l.workspace_id=j.workspace_id AND l.run_id=j.run_id)
			FROM analysis_classification_jobs j WHERE workspace_id=$1 AND run_id=$2`, workspace, run).
			Scan(&status, &processed, &failure, &stored)
		if err != nil || status != wantStatus || processed != wantProcessed || stored != wantProcessed || failure != wantFailure {
			t.Fatalf("job state=%s/%d/%s, labels=%d, err=%v", status, processed, failure, stored, err)
		}
	}
	state("running", 12, "")
	job.Attempt = job.MaxAttempts
	if err := worker.Work(ctx, job); err == nil {
		t.Fatal("invalid model output was accepted")
	}
	state("failed", 12, "provider_unavailable")
	exec(`UPDATE analysis_classification_jobs SET status='queued',execution=2,failure_code=NULL,finished_at=NULL WHERE workspace_id=$1 AND run_id=$2`,
		workspace, run)
	if err := worker.Work(ctx, job); err != nil || calls.Load() != 2 {
		t.Fatalf("stale job invoked provider: %v", err)
	}
	job.Args.Execution = 2
	if err := worker.Work(ctx, job); err != nil {
		t.Fatal(err)
	}
	state("completed", 13, "")
	if err := worker.Work(ctx, job); err != nil || calls.Load() != 3 {
		t.Fatalf("completed job invoked provider: %v", err)
	}
	var unclassified int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM analysis_classification_labels
		WHERE workspace_id=$1 AND run_id=$2 AND sentiment='unclassified'`, workspace, run).Scan(&unclassified); err != nil || unclassified != 1 {
		t.Fatalf("expected explicit abstention, count=%d err=%v", unclassified, err)
	}
}

func mustJSONText(t *testing.T, text string) []byte {
	t.Helper()
	value, err := json.Marshal(text)
	if err != nil {
		t.Error(err)
	}
	return value
}

func TestSentimentEvaluationCountsAbstentionAsMiss(t *testing.T) {
	var gold []SentimentGold
	var predictions []SentimentPrediction
	for index := range 60 {
		id := fmt.Sprint(index)
		label := sentimentLabels[index/20]
		prediction := label
		switch index {
		case 0:
			prediction = "unclassified"
		case 20:
			prediction = "neutral"
		}
		gold = append(gold, SentimentGold{ID: id, Sentiment: label})
		predictions = append(predictions, SentimentPrediction{ID: id, Sentiment: prediction})
	}
	report, err := EvaluateSentiment(gold, predictions)
	wantF1 := (38.0/39 + 38.0/39 + 40.0/41) / 3
	if err != nil || !report.Passed || math.Abs(report.MacroF1-wantF1) > 1e-12 ||
		report.ConfusionMatrix["positive"]["unclassified"] != 1 ||
		report.ConfusionMatrix["negative"]["neutral"] != 1 || len(report.Errors) != 2 {
		t.Fatalf("unexpected evaluation: %+v (%v)", report, err)
	}
	for index := range predictions {
		predictions[index].Sentiment = "unclassified"
	}
	report, err = EvaluateSentiment(gold, predictions)
	if err != nil || report.Passed || report.MacroF1 != 0 {
		t.Fatalf("all abstentions should fail: %+v (%v)", report, err)
	}
	if _, err := EvaluateSentiment(gold[:59], predictions[:59]); err == nil {
		t.Fatal("undersized gold was accepted")
	}
	predictions[0].ID = "foreign"
	if _, err := EvaluateSentiment(gold, predictions); err == nil {
		t.Fatal("mismatched ID was accepted")
	}
}
