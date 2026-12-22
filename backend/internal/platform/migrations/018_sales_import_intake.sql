DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_sales_ingestion') THEN
        CREATE ROLE nexora_sales_ingestion NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

CREATE TABLE sales_csv_sources (
    workspace_id uuid NOT NULL,
    store_id uuid NOT NULL,
    authorized_by uuid NOT NULL REFERENCES identity_users(id),
    active boolean NOT NULL,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, store_id),
    FOREIGN KEY (workspace_id, store_id) REFERENCES store_connections(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE sales_imports (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL,
    source_revision bigint NOT NULL,
    platform text NOT NULL,
    timezone text NOT NULL,
    from_date date NOT NULL,
    through_date date NOT NULL,
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    byte_size bigint NOT NULL CHECK (byte_size BETWEEN 1 AND 2097152),
    status text NOT NULL DEFAULT 'awaiting_upload' CHECK (status IN ('awaiting_upload')),
    created_by uuid NOT NULL REFERENCES identity_users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, id),
    UNIQUE (workspace_id, store_id, source_revision, sha256),
    FOREIGN KEY (workspace_id, store_id) REFERENCES sales_csv_sources(workspace_id, store_id) ON DELETE CASCADE,
    CHECK (through_date >= from_date)
);

ALTER TABLE sales_csv_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_csv_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE sales_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_imports FORCE ROW LEVEL SECURITY;

CREATE POLICY read_ingestion_workspaces ON workspaces FOR SELECT TO nexora_sales_ingestion
    USING (id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid);
CREATE POLICY read_ingestion_stores ON store_connections FOR SELECT TO nexora_sales_ingestion
    USING (workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid);
CREATE POLICY sales_source_ingestion_scope ON sales_csv_sources FOR ALL TO nexora_sales_ingestion
    USING (workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid);
CREATE POLICY sales_import_ingestion_scope ON sales_imports FOR ALL TO nexora_sales_ingestion
    USING (workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.ingestion_workspace_id', true), '')::uuid);

GRANT USAGE ON SCHEMA public TO nexora_sales_ingestion;
GRANT SELECT ON workspaces, store_connections TO nexora_sales_ingestion;
GRANT SELECT, INSERT ON sales_csv_sources, sales_imports TO nexora_sales_ingestion;
GRANT UPDATE (authorized_by, active, revision, updated_at) ON sales_csv_sources TO nexora_sales_ingestion;
