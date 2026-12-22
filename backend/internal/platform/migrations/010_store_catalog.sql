DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_store_catalog') THEN
        CREATE ROLE nexora_store_catalog NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

ALTER TABLE store_connections
    ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
    ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0);

CREATE POLICY store_catalog_scope ON store_connections
    FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);

CREATE POLICY read_sales_available_store ON store_connections
    FOR SELECT TO nexora_sales_task_reader
    USING (
        workspace_id = nullif(current_setting('nexora.sales_workspace_id', true), '')::uuid
        AND status <> 'archived'
    );

ALTER POLICY read_active_sales_grants ON sales_admin_store_grants
    USING (
        revoked_at IS NULL AND EXISTS (
            SELECT 1 FROM workspace_memberships m
            WHERE m.workspace_id = sales_admin_store_grants.workspace_id AND m.user_id = sales_admin_store_grants.user_id
        )
        AND EXISTS (
            SELECT 1 FROM store_connections s
            WHERE s.workspace_id = sales_admin_store_grants.workspace_id AND s.id = sales_admin_store_grants.store_id
        )
    );

GRANT USAGE ON SCHEMA public TO nexora_store_catalog;
GRANT SELECT, INSERT ON store_connections TO nexora_store_catalog;
GRANT UPDATE (name, platform, status, revision) ON store_connections TO nexora_store_catalog;
GRANT SELECT (workspace_id, id, status) ON store_connections TO nexora_sales_task_reader;
