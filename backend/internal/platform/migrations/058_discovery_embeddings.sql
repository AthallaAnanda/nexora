DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_available_extensions WHERE name='vector')
       AND EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND rolsuper) THEN
        CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
    END IF;
END $$;

CREATE TABLE discovery_embedding_jobs (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    model text NOT NULL,
    version text NOT NULL,
    dimensions integer NOT NULL CHECK (dimensions=512),
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed')),
    execution integer NOT NULL DEFAULT 1 CHECK (execution > 0),
    candidates bigint NOT NULL CHECK (candidates >= 0),
    eligible bigint NOT NULL CHECK (eligible BETWEEN 0 AND candidates),
    processed bigint NOT NULL DEFAULT 0 CHECK (processed BETWEEN 0 AND eligible),
    cursor_id bigint NOT NULL DEFAULT 0,
    failure_code text,
    created_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    PRIMARY KEY (workspace_id,run_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);

CREATE TABLE discovery_embeddings (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    evidence_id bigint NOT NULL,
    embedding real[] NOT NULL CHECK (array_ndims(embedding)=1 AND cardinality(embedding)=512 AND array_position(embedding,NULL) IS NULL),
    PRIMARY KEY (workspace_id,run_id,evidence_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES discovery_embedding_jobs(workspace_id,run_id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id,run_id,evidence_id) REFERENCES analysis_evidence(workspace_id,run_id,id) ON DELETE CASCADE
);

ALTER TABLE discovery_embedding_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE discovery_embedding_jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE discovery_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE discovery_embeddings FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON discovery_embedding_jobs TO nexora_analysis;
GRANT SELECT, INSERT ON discovery_embeddings TO nexora_analysis;
CREATE POLICY discovery_embedding_job_scope ON discovery_embedding_jobs TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());
CREATE POLICY discovery_embedding_scope ON discovery_embeddings TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());

CREATE FUNCTION discovery_pgvector_available() RETURNS boolean
LANGUAGE sql STABLE RETURN EXISTS (
    SELECT 1 FROM pg_extension x JOIN pg_namespace n ON n.oid=x.extnamespace
    WHERE x.extname='vector' AND n.nspname='public'
);

-- Resolve vector operators only when pgvector is enabled so existing PostgreSQL installs can migrate.
CREATE FUNCTION discovery_embedding_scores(workspace uuid, run uuid, query_vector real[], min_similarity double precision)
RETURNS TABLE (evidence_id bigint, similarity double precision)
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
BEGIN
    IF query_vector IS NULL OR cardinality(query_vector)<>512 OR NOT public.discovery_pgvector_available() THEN
        RETURN;
    END IF;
    RETURN QUERY EXECUTE '
        SELECT scores.evidence_id,scores.similarity FROM (
            SELECT v.evidence_id,1-(v.embedding::public.vector OPERATOR(public.<=>) $3::public.vector) AS similarity
            FROM public.discovery_embeddings v
            JOIN public.discovery_embedding_jobs j ON j.workspace_id=v.workspace_id AND j.run_id=v.run_id AND j.status=''completed''
            JOIN public.analysis_evidence e ON e.workspace_id=v.workspace_id AND e.run_id=v.run_id AND e.id=v.evidence_id
            WHERE v.workspace_id=$1 AND v.run_id=$2
        ) scores WHERE scores.similarity >= $4'
    USING workspace,run,query_vector,min_similarity;
END $$;
