package discovery

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"sync/atomic"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/rivertype"
)

func TestEmbeddingWorkerResumesAndPublishesCompleteIndex(t *testing.T) {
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
	var available bool
	if err := pool.QueryRow(ctx, "SELECT discovery_pgvector_available()").Scan(&available); err != nil {
		t.Fatal(err)
	}
	if !available {
		t.Skip("requires pgvector")
	}
	id := func(query string, args ...any) pgtype.UUID {
		t.Helper()
		var result pgtype.UUID
		if err := pool.QueryRow(ctx, query, args...).Scan(&result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}

	actor := id(`INSERT INTO identity_users(issuer,subject,email,display_name)
		VALUES ('embedding-fixture',gen_random_uuid()::text,'','') RETURNING id`)
	defer exec("DELETE FROM identity_users WHERE id=$1", actor)
	workspace := id(`INSERT INTO workspaces(name,dataset_mode) VALUES ('Semantic fixture','simulated') RETURNING id`)
	defer exec("DELETE FROM workspaces WHERE id=$1", workspace)
	exec(`INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES ($1,$2,'owner')`, workspace, actor)
	exec(`INSERT INTO social_csv_sources (workspace_id,platform,account,active,authorized_by) VALUES ($1,'x','private-source',true,$2)`, workspace, actor)
	run := id(`INSERT INTO analysis_runs(workspace_id,id,actor_id,dataset_mode,scope,from_date,through_date,timezone,status,inputs)
		VALUES ($1,gen_random_uuid(),$2,'simulated','market','2026-01-08','2026-01-14','Asia/Jakarta','completed','{"evidence_count":20}') RETURNING id`, workspace, actor)
	exec(`INSERT INTO analysis_evidence(workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,happened_on,body)
		SELECT $1,$2,'mention','x','private-source',1,1,'private-ref-'||n,
			CASE WHEN n=20 THEN date '2026-01-04' ELSE date '2026-01-10' END,
			CASE WHEN n=18 THEN repeat('a',2001) WHEN n=19 THEN ' ' WHEN n=20 THEN 'previous period'
				ELSE 'Ada stok produk '||n END
		FROM generate_series(1,20) n ORDER BY n`, workspace, run)
	exec(`INSERT INTO discovery_embedding_jobs(workspace_id,run_id,actor_id,model,version,dimensions,candidates,eligible)
		VALUES ($1,$2,$3,'fixture-model',$4,$5,19,17)`, workspace, run, actor, EmbeddingVersion, EmbeddingDimensions)

	var calls atomic.Int32
	var bad atomic.Bool
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		call := calls.Add(1)
		var request struct {
			Input      []string
			Model      string
			Dimensions int
			Format     string `json:"encoding_format"`
		}
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&request); err != nil || request.Model != "fixture-model" ||
			request.Dimensions != EmbeddingDimensions || request.Format != "float" || r.Header.Get("Authorization") != "Bearer fixture-key" {
			t.Errorf("bad embedding request, %v", err)
		}
		if (call == 1 && (len(request.Input) != 16 || request.Input[0] != "Ada stok produk 1")) ||
			(call > 1 && (len(request.Input) != 1 || request.Input[0] != "Ada stok produk 17")) {
			t.Errorf("incorrect input scope for request %d", call)
		}
		if bad.Load() {
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		rows := make([]map[string]any, len(request.Input))
		for index := range request.Input {
			vector := make([]float32, EmbeddingDimensions)
			vector[0] = float32(index + 1)
			rows[len(rows)-index-1] = map[string]any{"index": index, "embedding": vector}
		}
		if err := json.NewEncoder(w).Encode(map[string]any{"data": rows}); err != nil {
			t.Error(err)
		}
	}))
	defer server.Close()
	embedder := NewEmbedder("fixture-key", "fixture-model")
	embedder.endpoint = server.URL
	worker := &EmbeddingWorker{Pool: pool, Embedder: embedder}
	job := &river.Job[EmbeddingArgs]{JobRow: &rivertype.JobRow{Attempt: 1, MaxAttempts: 3},
		Args: EmbeddingArgs{WorkspaceID: workspace, RunID: run, Execution: 1}}
	var snooze *rivertype.JobSnoozeError
	if err := worker.Work(ctx, job); !errors.As(err, &snooze) {
		t.Fatalf("expected the first batch to snooze: %v", err)
	}
	state := func(wantStatus string, wantProcessed int, wantFailure string) {
		t.Helper()
		var status, failure string
		var processed, written int
		err := pool.QueryRow(ctx, `SELECT status,processed,coalesce(failure_code,''),(
			SELECT count(*) FROM discovery_embeddings v WHERE v.workspace_id=j.workspace_id AND v.run_id=j.run_id)
			FROM discovery_embedding_jobs j WHERE workspace_id=$1 AND run_id=$2`, workspace, run).
			Scan(&status, &processed, &failure, &written)
		if err != nil || status != wantStatus || processed != wantProcessed || written != wantProcessed || failure != wantFailure {
			t.Fatalf("index state=%s/%d/%s, vectors=%d, err=%v", status, processed, failure, written, err)
		}
	}
	state("running", 16, "")
	bad.Store(true)
	job.Attempt = 3
	if err := worker.Work(ctx, job); err == nil {
		t.Fatal("expected failed provider request")
	}
	state("failed", 16, "provider_unavailable")

	exec(`UPDATE discovery_embedding_jobs SET status='queued',execution=2,failure_code=NULL WHERE workspace_id=$1 AND run_id=$2`, workspace, run)
	if err := worker.Work(ctx, job); err != nil || calls.Load() != 2 {
		t.Fatalf("stale execution contacted the provider: %v", err)
	}
	bad.Store(false)
	job.Args.Execution = 2
	job.Attempt = 1
	if err := worker.Work(ctx, job); err != nil {
		t.Fatal(err)
	}
	state("completed", 17, "")
	var dimension float32
	if err := pool.QueryRow(ctx, `SELECT v.embedding[1] FROM discovery_embeddings v
		JOIN analysis_evidence e ON e.workspace_id=v.workspace_id AND e.run_id=v.run_id AND e.id=v.evidence_id
		WHERE v.workspace_id=$1 AND v.run_id=$2 AND e.reference=$3`, workspace, run, fmt.Sprint("private-ref-", 16)).Scan(&dimension); err != nil ||
		dimension != 16 {
		t.Fatalf("embedding vector must align with provider index: %v %v", dimension, err)
	}
	if err := worker.Work(ctx, job); err != nil || calls.Load() != 3 {
		t.Fatalf("finished execution contacted the provider: %v", err)
	}
}
