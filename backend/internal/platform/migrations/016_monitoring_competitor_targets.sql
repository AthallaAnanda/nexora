ALTER TABLE catalog_competitor_products
    ADD CONSTRAINT catalog_competitor_product_scope UNIQUE (workspace_id, competitor_id, id);

CREATE TABLE monitoring_competitor_targets (
    workspace_id uuid NOT NULL,
    rule_id uuid NOT NULL,
    competitor_id uuid NOT NULL,
    competitor_product_id uuid,
    FOREIGN KEY (workspace_id, rule_id) REFERENCES monitoring_rules(workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, competitor_id) REFERENCES catalog_competitors(workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, competitor_id, competitor_product_id)
        REFERENCES catalog_competitor_products(workspace_id, competitor_id, id) ON DELETE CASCADE,
    UNIQUE NULLS NOT DISTINCT (workspace_id, rule_id, competitor_id, competitor_product_id)
);

ALTER TABLE monitoring_competitor_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring_competitor_targets FORCE ROW LEVEL SECURITY;

CREATE POLICY monitoring_competitor_target_scope ON monitoring_competitor_targets FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);

GRANT SELECT, INSERT, DELETE ON monitoring_competitor_targets TO nexora_store_catalog;

CREATE OR REPLACE FUNCTION record_monitoring_rule_revision() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    INSERT INTO monitoring_rule_revisions (workspace_id, rule_id, revision, snapshot)
    VALUES (NEW.workspace_id, NEW.id, NEW.revision, to_jsonb(NEW) || jsonb_build_object(
        'competitor_targets', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'competitor_id', target.competitor_id,
                'competitor_product_id', target.competitor_product_id
            ) ORDER BY target.competitor_id, target.competitor_product_id)
            FROM monitoring_competitor_targets target
            WHERE target.workspace_id = NEW.workspace_id AND target.rule_id = NEW.id
        ), '[]'::jsonb)
    ));
    RETURN NEW;
END
$$;
