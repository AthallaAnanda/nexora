CREATE TABLE analysis_purchase_cohort_orders (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    id bigint GENERATED ALWAYS AS IDENTITY,
    store_id uuid NOT NULL,
    store_name text NOT NULL,
    platform text NOT NULL,
    order_profile text NOT NULL,
    order_generation bigint NOT NULL,
    order_reference text NOT NULL,
    order_revision bigint NOT NULL,
    ordered_at timestamptz NOT NULL,
    identity_profile text,
    identity_generation bigint,
    identity_revision bigint,
    customer_group bigint,
    PRIMARY KEY (workspace_id,run_id,id),
    UNIQUE (workspace_id,run_id,order_profile,order_reference),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE,
    CHECK ((customer_group IS NULL AND identity_profile IS NULL AND identity_generation IS NULL AND identity_revision IS NULL)
        OR (customer_group IS NOT NULL AND identity_profile IS NOT NULL AND identity_generation IS NOT NULL AND identity_revision IS NOT NULL))
);
CREATE INDEX purchase_cohort_store_idx
    ON analysis_purchase_cohort_orders (workspace_id,run_id,store_id,order_profile,customer_group);
ALTER TABLE analysis_purchase_cohort_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_purchase_cohort_orders FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON analysis_purchase_cohort_orders TO nexora_analysis;
CREATE POLICY purchase_cohort_capture ON analysis_purchase_cohort_orders FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace());
CREATE POLICY purchase_cohort_read ON analysis_purchase_cohort_orders FOR SELECT TO nexora_analysis USING (
    workspace_id=analysis_workspace()
    AND EXISTS (SELECT 1 FROM workspace_memberships m
        WHERE m.workspace_id=analysis_purchase_cohort_orders.workspace_id
          AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid
          AND m.revoked_at IS NULL AND m.role='owner')
    AND EXISTS (SELECT 1 FROM source_connections c JOIN source_records r USING (workspace_id,profile,generation)
        WHERE c.workspace_id=analysis_purchase_cohort_orders.workspace_id
          AND c.profile=order_profile AND c.generation=order_generation
          AND c.active AND NOT c.authorization_blocked
          AND r.stream='orders' AND r.source_id=order_reference)
    AND (identity_profile IS NULL OR EXISTS (
        SELECT 1 FROM source_connections c JOIN source_records r USING (workspace_id,profile,generation)
        WHERE c.workspace_id=analysis_purchase_cohort_orders.workspace_id
          AND c.profile=identity_profile AND c.generation=identity_generation
          AND c.active AND NOT c.authorization_blocked
          AND r.stream='purchase_identity' AND r.source_id=order_reference
          AND r.revision=identity_revision AND r.payload->>'hidden'='false'))
);
