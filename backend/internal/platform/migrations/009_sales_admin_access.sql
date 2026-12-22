DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_sales_task_reader') THEN
        CREATE ROLE nexora_sales_task_reader NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

ALTER TABLE workspace_memberships
    ADD COLUMN task_only boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT task_only_requires_viewer CHECK (NOT task_only OR role = 'viewer');

ALTER POLICY read_self_membership ON workspace_memberships
    USING (user_id = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND revoked_at IS NULL AND NOT task_only);

CREATE TABLE store_connections (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    platform text NOT NULL,
    name text NOT NULL,
    PRIMARY KEY (workspace_id, id)
);

CREATE TABLE conversation_tasks (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL,
    assignee_id uuid NOT NULL,
    status text NOT NULL CHECK (status IN ('assigned', 'needs_reassignment', 'closed')),
    PRIMARY KEY (workspace_id, id),
    FOREIGN KEY (workspace_id, store_id) REFERENCES store_connections(workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, assignee_id) REFERENCES workspace_memberships(workspace_id, user_id) ON DELETE CASCADE
);

CREATE TABLE sales_admin_store_grants (
    workspace_id uuid NOT NULL,
    store_id uuid NOT NULL,
    user_id uuid NOT NULL,
    revoked_at timestamptz,
    PRIMARY KEY (workspace_id, store_id, user_id),
    FOREIGN KEY (workspace_id, store_id) REFERENCES store_connections(workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, user_id) REFERENCES workspace_memberships(workspace_id, user_id) ON DELETE CASCADE
);

CREATE INDEX conversation_tasks_assignee_idx ON conversation_tasks (workspace_id, assignee_id, store_id);
CREATE INDEX sales_admin_store_grants_user_idx ON sales_admin_store_grants (workspace_id, user_id);

ALTER TABLE store_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_connections FORCE ROW LEVEL SECURITY;
ALTER TABLE conversation_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE sales_admin_store_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_admin_store_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY read_managed_store ON store_connections
    FOR SELECT TO nexora_workspace_manager
    USING (workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid);

CREATE POLICY manage_sales_grants ON sales_admin_store_grants
    FOR ALL TO nexora_workspace_manager
    USING (workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid);

CREATE POLICY read_managed_tasks ON conversation_tasks
    FOR SELECT TO nexora_workspace_manager
    USING (workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid);

CREATE POLICY flag_managed_tasks ON conversation_tasks
    FOR UPDATE TO nexora_workspace_manager
    USING (workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid AND status = 'assigned')
    WITH CHECK (workspace_id = nullif(current_setting('nexora.managed_workspace_id', true), '')::uuid AND status = 'needs_reassignment');

CREATE POLICY read_task_only_membership ON workspace_memberships
    FOR SELECT TO nexora_sales_task_reader
    USING (
        workspace_id = nullif(current_setting('nexora.sales_workspace_id', true), '')::uuid
        AND user_id = nullif(current_setting('nexora.user_id', true), '')::uuid
        AND role = 'viewer' AND task_only AND revoked_at IS NULL
    );

CREATE POLICY read_active_sales_grants ON sales_admin_store_grants
    FOR SELECT TO nexora_sales_task_reader
    USING (
        revoked_at IS NULL AND EXISTS (
            SELECT 1 FROM workspace_memberships m
            WHERE m.workspace_id = sales_admin_store_grants.workspace_id AND m.user_id = sales_admin_store_grants.user_id
        )
    );

CREATE POLICY read_assigned_sales_tasks ON conversation_tasks
    FOR SELECT TO nexora_sales_task_reader
    USING (
        status IN ('assigned', 'closed')
        AND EXISTS (
            SELECT 1 FROM sales_admin_store_grants g
            WHERE g.workspace_id = conversation_tasks.workspace_id AND g.store_id = conversation_tasks.store_id
              AND g.user_id = conversation_tasks.assignee_id
        )
    );

GRANT USAGE ON SCHEMA public TO nexora_sales_task_reader;
GRANT UPDATE (task_only) ON workspace_memberships TO nexora_workspace_manager;
GRANT SELECT ON store_connections, sales_admin_store_grants, conversation_tasks TO nexora_workspace_manager;
GRANT INSERT, UPDATE (revoked_at) ON sales_admin_store_grants TO nexora_workspace_manager;
GRANT UPDATE (status) ON conversation_tasks TO nexora_workspace_manager;
GRANT SELECT ON workspace_memberships, sales_admin_store_grants, conversation_tasks TO nexora_sales_task_reader;
