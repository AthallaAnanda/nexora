CREATE TABLE sales_sku_corrections (
    workspace_id uuid NOT NULL,
    store_id uuid NOT NULL,
    source_revision bigint NOT NULL,
    sku text NOT NULL CHECK (btrim(sku) <> '' AND octet_length(sku) <= 200),
    revision bigint NOT NULL CHECK (revision > 0),
    listing_id uuid,
    import_id uuid NOT NULL,
    corrected_by uuid NOT NULL REFERENCES identity_users(id),
    corrected_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, store_id, source_revision, sku, revision),
    FOREIGN KEY (workspace_id, store_id, source_revision, import_id)
        REFERENCES sales_imports(workspace_id, store_id, source_revision, id) ON DELETE CASCADE
);

ALTER TABLE sales_sku_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_sku_corrections FORCE ROW LEVEL SECURITY;

CREATE POLICY read_sales_sku_corrections ON sales_sku_corrections FOR SELECT TO nexora_sales_ingestion
    USING (
        workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid
        AND EXISTS (
            SELECT 1 FROM sales_csv_sources g
            JOIN store_connections s ON s.workspace_id = g.workspace_id AND s.id = g.store_id
            WHERE g.workspace_id = sales_sku_corrections.workspace_id AND g.store_id = sales_sku_corrections.store_id
                AND g.revision = sales_sku_corrections.source_revision AND g.active AND s.status = 'active'
        )
    );

CREATE POLICY write_sales_sku_corrections ON sales_sku_corrections FOR INSERT TO nexora_sales_ingestion
    WITH CHECK (
        workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid
        AND corrected_by = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND EXISTS (
            SELECT 1 FROM workspace_memberships m
            WHERE m.workspace_id = sales_sku_corrections.workspace_id AND m.user_id = sales_sku_corrections.corrected_by
        )
    );

GRANT SELECT, INSERT ON sales_sku_corrections TO nexora_sales_ingestion;
