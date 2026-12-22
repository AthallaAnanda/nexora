DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_workspace_manager') THEN
        CREATE ROLE nexora_workspace_manager NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

CREATE POLICY read_managed_workspace_members ON workspace_memberships
    FOR SELECT TO nexora_workspace_manager
    USING (workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid);

CREATE POLICY manage_non_owner_workspace_members ON workspace_memberships
    FOR UPDATE TO nexora_workspace_manager
    USING (
        workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid
        AND role IN ('editor', 'viewer')
        AND revoked_at IS NULL
    )
    WITH CHECK (
        workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid
        AND role IN ('editor', 'viewer')
    );

GRANT USAGE ON SCHEMA public TO nexora_workspace_manager;
GRANT SELECT ON workspace_memberships TO nexora_workspace_manager;
GRANT UPDATE (role, revoked_at) ON workspace_memberships TO nexora_workspace_manager;
