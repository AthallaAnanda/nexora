CREATE TABLE workspace_report_views (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    run_id uuid NOT NULL,
    product_id uuid,
    store_id uuid,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX workspace_report_views_actor ON workspace_report_views (workspace_id,actor_id,created_at DESC);

CREATE TABLE workspace_report_export_grants (
    workspace_id uuid NOT NULL,
    user_id uuid NOT NULL REFERENCES identity_users(id),
    granted_by uuid NOT NULL REFERENCES identity_users(id),
    granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,user_id),
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE TABLE workspace_report_exports (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    run_id uuid NOT NULL,
    product_id uuid,
    store_id uuid,
    job_id bigint,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','completed','unavailable','failed')),
    content bytea,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    finished_at timestamptz,
    PRIMARY KEY (workspace_id,id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE,
    CHECK ((status='completed')=(content IS NOT NULL))
);

ALTER TABLE workspace_report_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_report_views FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_report_export_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_report_export_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_report_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_report_exports FORCE ROW LEVEL SECURITY;

GRANT SELECT,INSERT,DELETE ON workspace_report_views TO nexora_analysis;
GRANT SELECT,INSERT,DELETE ON workspace_report_export_grants TO nexora_analysis;
GRANT SELECT,INSERT ON workspace_report_exports TO nexora_analysis;
GRANT UPDATE(job_id,status,content,finished_at) ON workspace_report_exports TO nexora_analysis;

CREATE POLICY report_view_scope ON workspace_report_views FOR ALL TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid)
    WITH CHECK (workspace_id=analysis_workspace() AND actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid);
CREATE POLICY report_grant_read ON workspace_report_export_grants FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY report_grant_create ON workspace_report_export_grants FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND granted_by=nullif(current_setting('nexora.user_id',true),'')::uuid
        AND EXISTS (SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=workspace_report_export_grants.workspace_id
            AND m.user_id=granted_by AND m.role='owner' AND m.revoked_at IS NULL));
CREATE POLICY report_grant_revoke ON workspace_report_export_grants FOR DELETE TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND EXISTS (SELECT 1 FROM workspace_memberships m
        WHERE m.workspace_id=workspace_report_export_grants.workspace_id AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid
            AND m.role='owner' AND m.revoked_at IS NULL));
CREATE POLICY report_export_scope ON workspace_report_exports FOR ALL TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid)
    WITH CHECK (workspace_id=analysis_workspace() AND actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid);
