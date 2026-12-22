CREATE TABLE social_csv_sources (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    platform text NOT NULL CHECK (platform IN ('x', 'tiktok')),
    account text NOT NULL CHECK (char_length(account) BETWEEN 1 AND 100),
    active boolean NOT NULL,
    generation bigint NOT NULL DEFAULT 1,
    authorized_by uuid NOT NULL REFERENCES identity_users(id),
    PRIMARY KEY (workspace_id, platform, account)
);

CREATE TABLE social_csv_imports (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    platform text NOT NULL,
    account text NOT NULL,
    generation bigint NOT NULL,
    digest text NOT NULL,
    report jsonb NOT NULL,
    mode text NOT NULL,
    confirmed_at timestamptz,
    PRIMARY KEY (workspace_id, id),
    UNIQUE (workspace_id, platform, account, generation, digest),
    FOREIGN KEY (workspace_id, platform, account) REFERENCES social_csv_sources(workspace_id, platform, account) ON DELETE CASCADE
);

CREATE TABLE social_csv_records (
    workspace_id uuid NOT NULL,
    platform text NOT NULL,
    account text NOT NULL,
    generation bigint NOT NULL,
    source_id text NOT NULL,
    import_id uuid NOT NULL,
    record jsonb NOT NULL,
    PRIMARY KEY (workspace_id, platform, account, generation, source_id),
    FOREIGN KEY (workspace_id, import_id) REFERENCES social_csv_imports(workspace_id, id) ON DELETE CASCADE
);

ALTER TABLE social_csv_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_csv_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE social_csv_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_csv_imports FORCE ROW LEVEL SECURITY;
ALTER TABLE social_csv_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_csv_records FORCE ROW LEVEL SECURITY;

CREATE POLICY social_csv_sources_scope ON social_csv_sources TO nexora_source_connector
    USING (workspace_id = nullif(current_setting('nexora.connector_workspace_id', true), '')::uuid);
CREATE POLICY social_csv_imports_scope ON social_csv_imports TO nexora_source_connector
    USING (EXISTS (SELECT 1 FROM social_csv_sources s WHERE s.workspace_id = social_csv_imports.workspace_id
      AND s.platform = social_csv_imports.platform AND s.account = social_csv_imports.account
      AND s.generation = social_csv_imports.generation AND s.active));
CREATE POLICY social_csv_records_scope ON social_csv_records TO nexora_source_connector
    USING (EXISTS (SELECT 1 FROM social_csv_sources s WHERE s.workspace_id = social_csv_records.workspace_id
      AND s.platform = social_csv_records.platform AND s.account = social_csv_records.account
      AND s.generation = social_csv_records.generation AND s.active));

GRANT SELECT, INSERT, UPDATE ON social_csv_sources, social_csv_imports TO nexora_source_connector;
GRANT SELECT, INSERT ON social_csv_records TO nexora_source_connector;
CREATE POLICY social_connector_workspace ON workspaces FOR SELECT TO nexora_source_connector
    USING (id = nullif(current_setting('nexora.connector_workspace_id', true), '')::uuid);
GRANT SELECT ON workspaces TO nexora_source_connector;
