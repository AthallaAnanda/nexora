CREATE TABLE workspace_catalog_limits (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    unit text NOT NULL CHECK (unit IN (
        'brands', 'products', 'stores', 'monitoring_terms', 'social_accounts', 'competitors', 'competitor_products'
    )),
    capacity bigint NOT NULL CHECK (capacity >= 0),
    PRIMARY KEY (workspace_id, unit)
);

ALTER TABLE workspace_catalog_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_catalog_limits FORCE ROW LEVEL SECURITY;

CREATE POLICY catalog_limit_scope ON workspace_catalog_limits FOR SELECT TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);

GRANT SELECT ON workspace_catalog_limits TO nexora_store_catalog;
