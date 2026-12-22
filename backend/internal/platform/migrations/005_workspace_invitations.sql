DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_workspace_invites') THEN
        CREATE ROLE nexora_workspace_invites NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

CREATE TABLE workspace_invitations (
    token_hash bytea PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    email text NOT NULL,
    role text NOT NULL CHECK (role IN ('editor', 'viewer')),
    invited_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    accepted_at timestamptz,
    accepted_by uuid REFERENCES identity_users(id) ON DELETE CASCADE,
    CHECK ((accepted_at IS NULL) = (accepted_by IS NULL))
);

ALTER TABLE workspace_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_invitations FORCE ROW LEVEL SECURITY;

CREATE POLICY read_invitation_actor_membership ON workspace_memberships
    FOR SELECT TO nexora_workspace_invites
    USING (user_id = nullif(current_setting('nexora.user_id', true), '')::uuid AND revoked_at IS NULL);

CREATE POLICY issue_workspace_invitation ON workspace_invitations
    FOR INSERT TO nexora_workspace_invites
    WITH CHECK (
        invited_by = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND accepted_by IS NULL
        AND EXISTS (
            SELECT 1 FROM workspace_memberships m
            WHERE m.workspace_id = workspace_invitations.workspace_id AND m.role = 'owner'
        )
    );

CREATE POLICY read_addressed_invitation ON workspace_invitations
    FOR SELECT TO nexora_workspace_invites
    USING (
        email = current_setting('nexora.verified_email', true)
        AND encode(token_hash, 'hex') = current_setting('nexora.invite_hash', true)
    );

CREATE POLICY accept_addressed_invitation ON workspace_invitations
    FOR UPDATE TO nexora_workspace_invites
    USING (accepted_at IS NULL AND expires_at > now())
    WITH CHECK (accepted_by = nullif(current_setting('nexora.user_id', true), '')::uuid AND accepted_at IS NOT NULL);

CREATE POLICY join_invited_workspace ON workspace_memberships
    FOR INSERT TO nexora_workspace_invites
    WITH CHECK (
        user_id = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND revoked_at IS NULL
        AND EXISTS (
            SELECT 1 FROM workspace_invitations i
            WHERE i.workspace_id = workspace_memberships.workspace_id
              AND i.accepted_by = workspace_memberships.user_id
              AND i.role = workspace_memberships.role
              AND i.accepted_at = now()
        )
    );

GRANT USAGE ON SCHEMA public TO nexora_workspace_invites;
GRANT SELECT, INSERT ON workspace_memberships, workspace_invitations TO nexora_workspace_invites;
GRANT UPDATE (accepted_at, accepted_by) ON workspace_invitations TO nexora_workspace_invites;
