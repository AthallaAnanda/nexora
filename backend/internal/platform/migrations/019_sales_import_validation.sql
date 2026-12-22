ALTER TABLE sales_imports
    DROP CONSTRAINT sales_imports_status_check,
    ADD COLUMN validation_id uuid,
    ADD COLUMN validation_report jsonb,
    ADD CONSTRAINT sales_import_status CHECK (status IN ('awaiting_upload', 'queued', 'preview_ready', 'rejected'));

GRANT UPDATE (status, validation_id, validation_report) ON sales_imports TO nexora_sales_ingestion;

CREATE POLICY ingestion_active_actor ON workspace_memberships FOR SELECT TO nexora_sales_ingestion
    USING (
        workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid
        AND user_id = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND revoked_at IS NULL
        AND role IN ('owner', 'editor')
        AND NOT task_only
    );
GRANT SELECT ON workspace_memberships TO nexora_sales_ingestion;

CREATE POLICY ingestion_read_listings ON catalog_listings FOR SELECT TO nexora_sales_ingestion
    USING (workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid);
GRANT SELECT ON catalog_listings TO nexora_sales_ingestion;
