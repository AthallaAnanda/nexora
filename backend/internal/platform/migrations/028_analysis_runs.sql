DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_analysis') THEN
        CREATE ROLE nexora_analysis NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END $$;
GRANT USAGE ON SCHEMA public TO nexora_analysis;

CREATE FUNCTION analysis_workspace() RETURNS uuid LANGUAGE sql STABLE
    RETURN nullif(current_setting('nexora.analysis_workspace_id', true), '')::uuid;

CREATE TABLE analysis_runs (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    request_number bigint GENERATED ALWAYS AS IDENTITY,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    dataset_mode text NOT NULL CHECK (dataset_mode IN ('actual','simulated')),
    scope text NOT NULL CHECK (scope IN ('market','business','combined')),
    from_date date NOT NULL,
    through_date date NOT NULL CHECK (through_date >= from_date),
    timezone text NOT NULL,
    model_version text NOT NULL DEFAULT 'deterministic-sql-v1',
    inputs jsonb NOT NULL DEFAULT '{}',
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed','cancelled')),
    result jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    PRIMARY KEY (workspace_id,id)
);
CREATE INDEX analysis_runs_scope_latest ON analysis_runs (workspace_id,scope,request_number DESC);

CREATE TABLE analysis_evidence (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    id bigint GENERATED ALWAYS AS IDENTITY,
    kind text NOT NULL CHECK (kind IN ('sale','review','mention')),
    platform text NOT NULL,
    source_key text NOT NULL,
    source_generation bigint NOT NULL,
    source_revision bigint NOT NULL,
    reference text NOT NULL,
    happened_on date NOT NULL,
    store_id uuid,
    store_name text,
    product_id uuid,
    product_name text,
    listing_id uuid,
    listing_revision bigint,
    sku text,
    units integer,
    rating integer,
    body text,
    source_url text,
    matched_rules jsonb,
    PRIMARY KEY (workspace_id,run_id,id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX analysis_evidence_run_filter ON analysis_evidence (workspace_id,run_id,kind,product_id,store_id,id);

DO $$
DECLARE relation text;
BEGIN
    FOREACH relation IN ARRAY ARRAY['store_connections','catalog_products','catalog_listings',
        'catalog_listing_revisions','monitoring_rules','sales_csv_sources','sales_row_revisions',
        'sales_dataset_revisions','social_csv_sources','social_csv_imports','social_csv_records',
        'source_connections','source_records','workspace_memberships']
    LOOP
        EXECUTE format('GRANT SELECT ON %I TO nexora_analysis', relation);
        EXECUTE format('CREATE POLICY analysis_read ON %I FOR SELECT TO nexora_analysis USING (workspace_id = analysis_workspace())', relation);
    END LOOP;
END $$;

ALTER TABLE analysis_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE analysis_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_evidence FORCE ROW LEVEL SECURITY;
CREATE POLICY analysis_run_scope ON analysis_runs TO nexora_analysis
    USING (workspace_id = analysis_workspace()) WITH CHECK (workspace_id = analysis_workspace());
CREATE POLICY analysis_write_evidence ON analysis_evidence FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id = analysis_workspace());

-- An immutable snapshot is readable only while its original grant generation remains active.
CREATE POLICY analysis_visible_evidence ON analysis_evidence FOR SELECT TO nexora_analysis USING (
    workspace_id = analysis_workspace() AND CASE kind
    WHEN 'sale' THEN EXISTS (
        SELECT 1 FROM sales_csv_sources g JOIN store_connections s
        ON s.workspace_id = g.workspace_id AND s.id = g.store_id
        WHERE g.workspace_id = analysis_evidence.workspace_id AND g.store_id = analysis_evidence.store_id
          AND g.revision = source_generation AND g.active AND s.status = 'active')
    WHEN 'mention' THEN EXISTS (
        SELECT 1 FROM social_csv_sources g WHERE g.workspace_id = analysis_evidence.workspace_id
          AND g.platform = analysis_evidence.platform AND g.account = source_key
          AND g.generation = source_generation AND g.active)
    WHEN 'review' THEN EXISTS (
        SELECT 1 FROM source_connections g JOIN source_records r
          ON r.workspace_id = g.workspace_id AND r.profile = g.profile AND r.generation = g.generation
        WHERE g.workspace_id = analysis_evidence.workspace_id AND g.platform = analysis_evidence.platform
          AND g.profile = source_key AND g.generation = source_generation AND g.active
          AND r.stream = 'reviews' AND r.source_id = reference AND r.payload->>'hidden' = 'false')
    ELSE false END
);
GRANT SELECT, INSERT, UPDATE ON analysis_runs TO nexora_analysis;
GRANT SELECT, INSERT ON analysis_evidence TO nexora_analysis;
GRANT SELECT ON workspaces TO nexora_analysis;
CREATE POLICY analysis_workspace_read ON workspaces FOR SELECT TO nexora_analysis USING (id=analysis_workspace());
