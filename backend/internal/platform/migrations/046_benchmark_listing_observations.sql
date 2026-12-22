CREATE TABLE benchmark_listing_observations (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('own','peer')),
    product_id uuid NOT NULL,
    dataset_mode text NOT NULL CHECK (dataset_mode IN ('actual','simulated')),
    observed_at timestamptz NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    evidence jsonb NOT NULL,
    PRIMARY KEY (workspace_id,id)
);
CREATE INDEX benchmark_listing_observations_capture_idx
    ON benchmark_listing_observations (workspace_id,dataset_mode,observed_at);
ALTER TABLE benchmark_listing_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE benchmark_listing_observations FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON benchmark_listing_observations TO nexora_store_catalog;
GRANT SELECT ON benchmark_listing_observations TO nexora_analysis;
CREATE POLICY benchmark_listing_catalog_scope ON benchmark_listing_observations TO nexora_store_catalog
    USING (workspace_id=nullif(current_setting('nexora.catalog_workspace_id',true),'')::uuid)
    WITH CHECK (workspace_id=nullif(current_setting('nexora.catalog_workspace_id',true),'')::uuid);
CREATE POLICY benchmark_listing_analysis_scope ON benchmark_listing_observations FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
GRANT SELECT (id,dataset_mode) ON workspaces TO nexora_store_catalog;
CREATE POLICY benchmark_listing_workspace_scope ON workspaces FOR SELECT TO nexora_store_catalog
    USING (id=nullif(current_setting('nexora.catalog_workspace_id',true),'')::uuid);

CREATE TABLE analysis_benchmark_listings (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    observation_id uuid NOT NULL,
    observed_date date NOT NULL,
    PRIMARY KEY (workspace_id,run_id,observation_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id,observation_id) REFERENCES benchmark_listing_observations(workspace_id,id) ON DELETE CASCADE
);
ALTER TABLE analysis_benchmark_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_benchmark_listings FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON analysis_benchmark_listings TO nexora_analysis;
CREATE POLICY analysis_benchmark_listing_scope ON analysis_benchmark_listings TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());
