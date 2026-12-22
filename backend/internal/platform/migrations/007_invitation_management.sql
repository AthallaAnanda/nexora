ALTER TABLE workspace_invitations
    ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    ADD COLUMN revoked_at timestamptz,
    ADD CONSTRAINT invitation_accept_or_revoke CHECK (accepted_at IS NULL OR revoked_at IS NULL);

CREATE INDEX workspace_invitations_workspace_idx ON workspace_invitations (workspace_id, expires_at DESC, id);

ALTER POLICY accept_addressed_invitation ON workspace_invitations
    USING (accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now())
    WITH CHECK (
        accepted_by = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND accepted_at IS NOT NULL AND revoked_at IS NULL
    );

CREATE POLICY list_managed_workspace_invitations ON workspace_invitations
    FOR SELECT TO nexora_workspace_manager
    USING (workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid);

CREATE POLICY revoke_pending_workspace_invitation ON workspace_invitations
    FOR UPDATE TO nexora_workspace_manager
    USING (
        workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid
        AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()
    )
    WITH CHECK (
        workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid
        AND accepted_at IS NULL AND revoked_at IS NOT NULL
    );

GRANT SELECT (id, workspace_id, email, role, expires_at, accepted_at, revoked_at)
    ON workspace_invitations TO nexora_workspace_manager;
GRANT UPDATE (revoked_at) ON workspace_invitations TO nexora_workspace_manager;
