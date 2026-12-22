CREATE TABLE social_reference_links (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    platform text NOT NULL CHECK (platform IN ('x', 'tiktok')),
    source_url text NOT NULL,
    note text NOT NULL,
    created_by uuid NOT NULL REFERENCES identity_users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, id),
    UNIQUE (workspace_id, source_url)
);

ALTER TABLE social_reference_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_reference_links FORCE ROW LEVEL SECURITY;
CREATE POLICY social_reference_scope ON social_reference_links TO nexora_source_connector
    USING (workspace_id = nullif(current_setting('nexora.connector_workspace_id', true), '')::uuid);
GRANT SELECT, INSERT, DELETE ON social_reference_links TO nexora_source_connector;
