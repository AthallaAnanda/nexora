CREATE TABLE source_cycle_records (
    workspace_id uuid NOT NULL,
    profile text NOT NULL,
    cycle_id uuid NOT NULL,
    stream text NOT NULL,
    source_id text NOT NULL,
    source_updated_at timestamptz NOT NULL,
    payload jsonb NOT NULL,
    PRIMARY KEY (workspace_id, profile, cycle_id, stream, source_id),
    FOREIGN KEY (workspace_id, profile) REFERENCES source_connections(workspace_id, profile) ON DELETE CASCADE
);

ALTER TABLE source_cycle_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_cycle_records FORCE ROW LEVEL SECURITY;
CREATE POLICY source_cycle_workspace ON source_cycle_records TO nexora_source_connector
    USING (workspace_id = nullif(current_setting('nexora.connector_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.connector_workspace_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON source_cycle_records TO nexora_source_connector;
