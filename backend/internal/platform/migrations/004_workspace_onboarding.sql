DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_workspace_creator') THEN
        CREATE ROLE nexora_workspace_creator NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

ALTER TABLE workspaces ADD COLUMN created_by uuid REFERENCES identity_users(id) ON DELETE SET NULL;

CREATE POLICY create_owned_workspace ON workspaces
    FOR INSERT TO nexora_workspace_creator
    WITH CHECK (
        created_by = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND dataset_mode = 'actual'
    );

CREATE POLICY read_created_workspace ON workspaces
    FOR SELECT TO nexora_workspace_creator
    USING (created_by = nullif(current_setting('nexora.user_id', true), '')::uuid);

CREATE POLICY create_initial_owner ON workspace_memberships
    FOR INSERT TO nexora_workspace_creator
    WITH CHECK (
        user_id = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND role = 'owner'
        AND revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM workspaces w WHERE w.id = workspace_id AND w.created_by = user_id)
    );

GRANT USAGE ON SCHEMA public TO nexora_workspace_creator;
GRANT SELECT, INSERT ON workspaces TO nexora_workspace_creator;
GRANT INSERT ON workspace_memberships TO nexora_workspace_creator;
