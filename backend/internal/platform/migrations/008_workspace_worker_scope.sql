DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_workspace_worker') THEN
        CREATE ROLE nexora_workspace_worker NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

CREATE TABLE workspace_job_receipts (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    actor_id uuid NOT NULL,
    job_id bigint NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, job_id),
    FOREIGN KEY (workspace_id, actor_id) REFERENCES workspace_memberships(workspace_id, user_id) ON DELETE CASCADE
);

ALTER TABLE workspace_job_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_job_receipts FORCE ROW LEVEL SECURITY;

CREATE POLICY worker_active_actor ON workspace_memberships
    FOR SELECT TO nexora_workspace_worker
    USING (
        workspace_id = nullif(current_setting('nexora.worker_workspace_id', true), '')::uuid
        AND user_id = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND revoked_at IS NULL
        AND role IN ('owner', 'editor')
    );

CREATE POLICY worker_write_receipt ON workspace_job_receipts
    FOR INSERT TO nexora_workspace_worker
    WITH CHECK (
        workspace_id = nullif(current_setting('nexora.worker_workspace_id', true), '')::uuid
        AND actor_id = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND EXISTS (
            SELECT 1 FROM workspace_memberships m
            WHERE m.workspace_id = workspace_job_receipts.workspace_id
              AND m.user_id = workspace_job_receipts.actor_id
        )
    );

GRANT USAGE ON SCHEMA public TO nexora_workspace_worker;
GRANT SELECT ON workspace_memberships TO nexora_workspace_worker;
GRANT INSERT ON workspace_job_receipts TO nexora_workspace_worker;
