CREATE TABLE analysis_opportunity_stores (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    store_id uuid NOT NULL,
    store_name text NOT NULL,
    platform text NOT NULL,
    status text NOT NULL CHECK (status IN ('manual','ready','failed','pending','unavailable')),
    profile text,
    generation bigint,
    synced_at timestamptz,
    PRIMARY KEY (workspace_id,run_id,store_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE analysis_opportunity_listings (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    store_id uuid NOT NULL,
    listing_id uuid NOT NULL,
    product_id uuid NOT NULL,
    variant_name text NOT NULL,
    variant_revision bigint NOT NULL,
    sku text NOT NULL,
    listing_revision bigint NOT NULL,
    listing_reference text,
    packaging jsonb,
    source_revision bigint,
    PRIMARY KEY (workspace_id,run_id,listing_id),
    FOREIGN KEY (workspace_id,run_id,store_id) REFERENCES analysis_opportunity_stores(workspace_id,run_id,store_id) ON DELETE CASCADE
);
CREATE INDEX opportunity_listing_product_idx ON analysis_opportunity_listings (workspace_id,run_id,product_id);
CREATE TABLE analysis_opportunity_events (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    id uuid NOT NULL,
    product_id uuid NOT NULL,
    amount_ml numeric NOT NULL CHECK (amount_ml>0),
    action text NOT NULL CHECK (action IN ('confirm_catalog','monitor','resume_review')),
    reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
    filters jsonb NOT NULL,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,run_id,id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX opportunity_event_scope_idx ON analysis_opportunity_events (workspace_id,run_id,product_id,amount_ml,created_at DESC);

DO $$
DECLARE relation text;
BEGIN
    FOREACH relation IN ARRAY ARRAY['analysis_opportunity_stores','analysis_opportunity_listings','analysis_opportunity_events']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', relation);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', relation);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO nexora_analysis', relation);
        EXECUTE format('CREATE POLICY opportunity_scope ON %I TO nexora_analysis
            USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace())', relation);
    END LOOP;
END $$;
CREATE POLICY opportunity_event_actor ON analysis_opportunity_events AS RESTRICTIVE FOR INSERT TO nexora_analysis
    WITH CHECK (actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid AND EXISTS (
        SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=analysis_opportunity_events.workspace_id
          AND m.user_id=actor_id AND m.revoked_at IS NULL AND m.role IN ('owner','editor')
    ));

CREATE FUNCTION analysis_catalog_has_sku(payload jsonb, sku text) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN payload->>'item_status'='NORMAL' AND (
    (payload->>'has_model'='false' AND payload->>'item_sku'=sku)
    OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(payload#>'{variants,model}')='array'
            THEN payload#>'{variants,model}' ELSE '[]'::jsonb END) model
        WHERE model->>'model_sku'=sku AND model->>'model_status'='MODEL_NORMAL'
    )
);
