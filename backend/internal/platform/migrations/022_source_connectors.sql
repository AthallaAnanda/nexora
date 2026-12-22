DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_source_connector') THEN
        CREATE ROLE nexora_source_connector NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

CREATE TABLE source_connections (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    profile text NOT NULL CHECK (profile ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
    platform text NOT NULL CHECK (platform IN ('shopee', 'tiktok_shop', 'tokopedia', 'tiktok', 'instagram', 'x', 'youtube')),
    binding text NOT NULL,
    generation bigint NOT NULL DEFAULT 1 CHECK (generation > 0),
    active boolean NOT NULL DEFAULT true,
    authorized_by uuid NOT NULL REFERENCES identity_users(id),
    authorized_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz,
    status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'queued', 'ready', 'failed', 'disconnected')),
    cycle_id uuid,
    checkpoint text NOT NULL DEFAULT '',
    cursor text NOT NULL DEFAULT '',
    cycle_throttles integer NOT NULL DEFAULT 0,
    last_started_at timestamptz,
    cycle_pages integer NOT NULL DEFAULT 0,
    synced_at timestamptz,
    error_code text,
    PRIMARY KEY (workspace_id, profile),
    CHECK (active = (status <> 'disconnected')),
    CHECK (status <> 'queued' OR cycle_id IS NOT NULL)
);

CREATE TABLE source_records (
    workspace_id uuid NOT NULL,
    profile text NOT NULL,
    generation bigint NOT NULL,
    stream text NOT NULL,
    source_id text NOT NULL,
    source_updated_at timestamptz NOT NULL,
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    revision bigint NOT NULL DEFAULT 1,
    PRIMARY KEY (workspace_id, profile, generation, stream, source_id),
    FOREIGN KEY (workspace_id, profile) REFERENCES source_connections(workspace_id, profile) ON DELETE CASCADE
);

CREATE TABLE source_record_revisions (
    workspace_id uuid NOT NULL,
    profile text NOT NULL,
    generation bigint NOT NULL,
    stream text NOT NULL,
    source_id text NOT NULL,
    revision bigint NOT NULL,
    cycle_id uuid NOT NULL,
    source_updated_at timestamptz NOT NULL,
    observed_at timestamptz NOT NULL DEFAULT now(),
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    PRIMARY KEY (workspace_id, profile, generation, stream, source_id, revision),
    FOREIGN KEY (workspace_id, profile) REFERENCES source_connections(workspace_id, profile) ON DELETE CASCADE
);

ALTER TABLE source_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_connections FORCE ROW LEVEL SECURITY;
ALTER TABLE source_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_records FORCE ROW LEVEL SECURITY;
ALTER TABLE source_record_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_record_revisions FORCE ROW LEVEL SECURITY;

CREATE POLICY source_connection_scope ON source_connections TO nexora_source_connector
    USING (workspace_id = nullif(current_setting('nexora.connector_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.connector_workspace_id', true), '')::uuid);

CREATE POLICY current_source_records ON source_records TO nexora_source_connector
    USING (EXISTS (
        SELECT 1 FROM source_connections c
        WHERE c.workspace_id = source_records.workspace_id AND c.profile = source_records.profile
            AND c.generation = source_records.generation AND c.active
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM source_connections c
        WHERE c.workspace_id = source_records.workspace_id AND c.profile = source_records.profile
            AND c.generation = source_records.generation AND c.active
    ));

CREATE POLICY current_source_revisions ON source_record_revisions TO nexora_source_connector
    USING (EXISTS (
        SELECT 1 FROM source_connections c
        WHERE c.workspace_id = source_record_revisions.workspace_id AND c.profile = source_record_revisions.profile
            AND c.generation = source_record_revisions.generation AND c.active
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM source_connections c
        WHERE c.workspace_id = source_record_revisions.workspace_id AND c.profile = source_record_revisions.profile
            AND c.generation = source_record_revisions.generation AND c.active
    ));

GRANT USAGE ON SCHEMA public TO nexora_source_connector;
GRANT SELECT, INSERT, UPDATE ON source_connections, source_records TO nexora_source_connector;
GRANT SELECT, INSERT ON source_record_revisions TO nexora_source_connector;
