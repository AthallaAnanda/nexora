ALTER TABLE sales_imports
    DROP CONSTRAINT sales_import_status,
    ADD CONSTRAINT sales_import_status CHECK (status IN ('awaiting_upload', 'queued', 'preview_ready', 'rejected', 'confirmed')),
    ADD UNIQUE (workspace_id, store_id, source_revision, id);

CREATE TABLE sales_dataset_revisions (
    workspace_id uuid NOT NULL,
    revision bigint GENERATED ALWAYS AS IDENTITY,
    store_id uuid NOT NULL,
    source_revision bigint NOT NULL,
    import_id uuid NOT NULL,
    dataset_mode text NOT NULL CHECK (dataset_mode IN ('actual', 'simulated')),
    confirmed_by uuid NOT NULL REFERENCES identity_users(id),
    confirmed_at timestamptz NOT NULL DEFAULT now(),
    added_rows integer NOT NULL CHECK (added_rows >= 0),
    updated_rows integer NOT NULL CHECK (updated_rows >= 0),
    duplicate_rows integer NOT NULL CHECK (duplicate_rows >= 0),
    rejected_rows integer NOT NULL CHECK (rejected_rows >= 0),
    unmapped_rows integer NOT NULL CHECK (unmapped_rows >= 0),
    PRIMARY KEY (workspace_id, revision),
    UNIQUE (workspace_id, import_id),
    UNIQUE (workspace_id, store_id, source_revision, revision),
    FOREIGN KEY (workspace_id, store_id, source_revision, import_id)
        REFERENCES sales_imports(workspace_id, store_id, source_revision, id) ON DELETE CASCADE
);

CREATE TABLE sales_row_revisions (
    workspace_id uuid NOT NULL,
    store_id uuid NOT NULL,
    source_revision bigint NOT NULL,
    source_row_id text NOT NULL CHECK (btrim(source_row_id) <> ''),
    dataset_revision bigint NOT NULL,
    source_line integer NOT NULL CHECK (source_line > 1),
    business_date date NOT NULL,
    sku text NOT NULL CHECK (btrim(sku) <> ''),
    units_sold integer NOT NULL CHECK (units_sold >= 0),
    listing_id uuid,
    listing_revision bigint,
    PRIMARY KEY (workspace_id, store_id, source_revision, source_row_id, dataset_revision),
    FOREIGN KEY (workspace_id, store_id, source_revision, dataset_revision)
        REFERENCES sales_dataset_revisions(workspace_id, store_id, source_revision, revision) ON DELETE CASCADE,
    CHECK ((listing_id IS NULL) = (listing_revision IS NULL)),
    CHECK (listing_revision > 0)
);

ALTER TABLE sales_dataset_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_dataset_revisions FORCE ROW LEVEL SECURITY;
ALTER TABLE sales_row_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_row_revisions FORCE ROW LEVEL SECURITY;

CREATE POLICY visible_sales_datasets ON sales_dataset_revisions FOR SELECT TO nexora_sales_ingestion
    USING (
        workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid
        AND EXISTS (
            SELECT 1
            FROM sales_csv_sources g
            JOIN store_connections s ON s.workspace_id = g.workspace_id AND s.id = g.store_id
            WHERE g.workspace_id = sales_dataset_revisions.workspace_id AND g.store_id = sales_dataset_revisions.store_id
                AND g.revision = sales_dataset_revisions.source_revision AND g.active AND s.status = 'active'
        )
    );

CREATE POLICY confirm_sales_datasets ON sales_dataset_revisions FOR INSERT TO nexora_sales_ingestion
    WITH CHECK (
        workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid
        AND confirmed_by = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND EXISTS (
            SELECT 1 FROM workspace_memberships m
            WHERE m.workspace_id = sales_dataset_revisions.workspace_id AND m.user_id = sales_dataset_revisions.confirmed_by
        )
    );

CREATE POLICY read_sales_row_revisions ON sales_row_revisions FOR SELECT TO nexora_sales_ingestion
    USING (
        workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid
        AND EXISTS (
            SELECT 1 FROM sales_dataset_revisions d
            WHERE d.workspace_id = sales_row_revisions.workspace_id AND d.revision = sales_row_revisions.dataset_revision
        )
    );

CREATE POLICY insert_sales_row_revisions ON sales_row_revisions FOR INSERT TO nexora_sales_ingestion
    WITH CHECK (
        workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid
        AND EXISTS (
            SELECT 1
            FROM sales_dataset_revisions d
            JOIN workspace_memberships m ON m.workspace_id = d.workspace_id AND m.user_id = d.confirmed_by
            WHERE d.workspace_id = sales_row_revisions.workspace_id AND d.revision = sales_row_revisions.dataset_revision
        )
    );

GRANT SELECT, INSERT ON sales_dataset_revisions, sales_row_revisions TO nexora_sales_ingestion;

CREATE INDEX sales_row_dataset_revision_idx ON sales_row_revisions (workspace_id, dataset_revision);
