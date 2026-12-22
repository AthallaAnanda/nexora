ALTER TABLE conversation_tasks
    ADD COLUMN run_id uuid,
    ADD COLUMN evidence_id bigint,
    ADD COLUMN source_platform text,
    ADD COLUMN source_key text,
    ADD COLUMN source_generation bigint,
    ADD COLUMN source_reference text,
    ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    ADD CONSTRAINT conversation_task_complete_evidence CHECK (
        num_nonnulls(run_id,evidence_id,source_platform,source_key,source_generation,source_reference) IN (0,6)),
    ADD CONSTRAINT conversation_task_evidence FOREIGN KEY (workspace_id,run_id,evidence_id)
        REFERENCES analysis_evidence(workspace_id,run_id,id) ON DELETE CASCADE,
    ADD CONSTRAINT conversation_task_unique_source UNIQUE (workspace_id,source_platform,source_key,source_generation,source_reference);

CREATE FUNCTION update_conversation_task_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF ROW(NEW.store_id,NEW.assignee_id,NEW.status,NEW.run_id,NEW.evidence_id)
       IS DISTINCT FROM ROW(OLD.store_id,OLD.assignee_id,OLD.status,OLD.run_id,OLD.evidence_id) THEN
        NEW.revision := OLD.revision+1;
        NEW.updated_at := clock_timestamp();
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER conversation_task_revision BEFORE UPDATE ON conversation_tasks
FOR EACH ROW EXECUTE FUNCTION update_conversation_task_revision();

ALTER POLICY read_task_only_membership ON workspace_memberships USING (
    (nullif(current_setting('nexora.sales_workspace_id',true),'') IS NULL
      OR workspace_id=nullif(current_setting('nexora.sales_workspace_id',true),'')::uuid)
    AND user_id=nullif(current_setting('nexora.user_id',true),'')::uuid
    AND role='viewer' AND task_only AND revoked_at IS NULL);

CREATE POLICY read_task_workspaces ON workspaces FOR SELECT TO nexora_sales_task_reader
    USING (EXISTS (SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=workspaces.id));
GRANT SELECT (id,name,timezone,dataset_mode) ON workspaces TO nexora_sales_task_reader;

CREATE POLICY analysis_task_read ON conversation_tasks FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY analysis_task_assign ON conversation_tasks FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND EXISTS (
        SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=conversation_tasks.workspace_id
          AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid AND m.revoked_at IS NULL
          AND m.role IN ('owner','editor')));
CREATE POLICY analysis_task_reassign ON conversation_tasks FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND EXISTS (
        SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=conversation_tasks.workspace_id
          AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid AND m.revoked_at IS NULL
          AND m.role IN ('owner','editor')))
    WITH CHECK (workspace_id=analysis_workspace());

CREATE POLICY analysis_task_grants ON sales_admin_store_grants FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
GRANT SELECT, INSERT ON conversation_tasks TO nexora_analysis;
GRANT UPDATE (store_id,assignee_id,status,run_id,evidence_id) ON conversation_tasks TO nexora_analysis;
GRANT SELECT ON sales_admin_store_grants TO nexora_analysis;
GRANT SELECT (id,display_name) ON identity_users TO nexora_analysis;

-- Assignment locks the active grant and membership until the task write commits.
CREATE POLICY analysis_lock_task_grant ON sales_admin_store_grants FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (false);
CREATE POLICY analysis_lock_task_member ON workspace_memberships FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (false);
GRANT UPDATE (revoked_at) ON sales_admin_store_grants,workspace_memberships TO nexora_analysis;
