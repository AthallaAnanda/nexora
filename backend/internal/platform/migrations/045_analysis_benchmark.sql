ALTER TABLE analysis_evidence
    ADD COLUMN benchmark_competitor_product_id uuid CHECK (benchmark_competitor_product_id IS NULL OR kind='mention'),
    ADD COLUMN benchmark_has_competitor_target boolean NOT NULL DEFAULT false
        CHECK (NOT benchmark_has_competitor_target OR kind='mention');

CREATE TABLE analysis_benchmark_catalog (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('own','peer')),
    product_id uuid NOT NULL,
    name text NOT NULL,
    category text NOT NULL,
    revision bigint NOT NULL,
    brand_name text NOT NULL,
    default_peer_id uuid,
    default_status text CHECK (default_status IN ('active','archived','not_configured')),
    PRIMARY KEY (workspace_id,run_id,kind,product_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE analysis_benchmark_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_benchmark_catalog FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON analysis_benchmark_catalog TO nexora_analysis;
CREATE POLICY analysis_benchmark_catalog_scope ON analysis_benchmark_catalog TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());

DO $$
DECLARE relation text;
BEGIN
    FOREACH relation IN ARRAY ARRAY['catalog_competitors','catalog_competitor_products',
        'catalog_product_comparisons','monitoring_competitor_targets','catalog_brands']
    LOOP
        EXECUTE format('GRANT SELECT ON %I TO nexora_analysis', relation);
        EXECUTE format('CREATE POLICY analysis_read ON %I FOR SELECT TO nexora_analysis USING (workspace_id=analysis_workspace())', relation);
    END LOOP;
END $$;
