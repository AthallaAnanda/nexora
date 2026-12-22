DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_workspace_reader') THEN
        CREATE ROLE nexora_workspace_reader NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

CREATE TABLE workspaces (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (btrim(name) <> ''),
    timezone text NOT NULL DEFAULT 'Asia/Jakarta',
    dataset_mode text NOT NULL CHECK (dataset_mode IN ('actual', 'simulated'))
);

CREATE TABLE workspace_memberships (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
    revoked_at timestamptz,
    PRIMARY KEY (workspace_id, user_id)
);

CREATE INDEX workspace_memberships_user_idx ON workspace_memberships (user_id, workspace_id);

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspaces FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_memberships FORCE ROW LEVEL SECURITY;

CREATE POLICY read_self_membership ON workspace_memberships
    FOR SELECT TO nexora_workspace_reader
    USING (user_id = nullif(current_setting('nexora.user_id', true), '')::uuid AND revoked_at IS NULL);

CREATE POLICY read_member_workspaces ON workspaces
    FOR SELECT TO nexora_workspace_reader
    USING (EXISTS (
        SELECT 1 FROM workspace_memberships membership
        WHERE membership.workspace_id = workspaces.id
    ));

GRANT USAGE ON SCHEMA public TO nexora_workspace_reader;
GRANT SELECT ON workspaces, workspace_memberships TO nexora_workspace_reader;
