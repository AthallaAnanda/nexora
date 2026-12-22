CREATE TABLE discovery_first_responses (
    workspace_id uuid NOT NULL,
    task_id uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    source_platform text NOT NULL,
    source_key text NOT NULL,
    source_generation bigint NOT NULL,
    reference text NOT NULL CHECK (char_length(reference) BETWEEN 1 AND 300),
    question_at timestamptz,
    answered_at timestamptz,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    verified_at timestamptz,
    verified_by uuid REFERENCES identity_users(id),
    PRIMARY KEY (workspace_id,task_id),
    UNIQUE (workspace_id,source_platform,source_key,source_generation,reference),
    FOREIGN KEY (workspace_id,task_id) REFERENCES conversation_tasks(workspace_id,id) ON DELETE CASCADE,
    CHECK (answered_at IS NULL OR (answered_at <= recorded_at AND (question_at IS NULL OR answered_at >= question_at))),
    CHECK ((verified_at IS NULL AND verified_by IS NULL) OR (
        verified_at IS NOT NULL AND verified_by IS NOT NULL AND question_at IS NOT NULL AND answered_at IS NOT NULL))
);

ALTER TABLE discovery_first_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE discovery_first_responses FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON discovery_first_responses TO nexora_analysis;
GRANT UPDATE (verified_at,verified_by) ON discovery_first_responses TO nexora_analysis;
CREATE POLICY discovery_first_response_read ON discovery_first_responses FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY discovery_first_response_write ON discovery_first_responses FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid
        AND verified_at IS NULL AND verified_by IS NULL AND EXISTS (
            SELECT 1 FROM conversation_tasks t
            JOIN sales_admin_store_grants g ON g.workspace_id=t.workspace_id AND g.store_id=t.store_id AND g.user_id=t.assignee_id
            JOIN workspace_memberships m ON m.workspace_id=g.workspace_id AND m.user_id=g.user_id
            JOIN store_connections s ON s.workspace_id=g.workspace_id AND s.id=g.store_id
            WHERE t.workspace_id=discovery_first_responses.workspace_id AND t.id=discovery_first_responses.task_id
              AND t.assignee_id=actor_id AND t.status='closed' AND t.run_id IS NOT NULL
              AND t.source_platform=discovery_first_responses.source_platform AND t.source_key=discovery_first_responses.source_key
              AND t.source_generation=discovery_first_responses.source_generation
              AND g.revoked_at IS NULL AND m.role='viewer' AND m.task_only AND m.revoked_at IS NULL AND s.status<>'archived'));
CREATE POLICY discovery_first_response_verify ON discovery_first_responses FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND verified_at IS NULL AND EXISTS (
        SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=discovery_first_responses.workspace_id
          AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid AND m.revoked_at IS NULL
          AND m.role IN ('owner','editor')))
    WITH CHECK (workspace_id=analysis_workspace() AND verified_at IS NOT NULL
        AND verified_by=nullif(current_setting('nexora.user_id',true),'')::uuid);

GRANT UPDATE (status) ON conversation_tasks TO nexora_sales_task_reader;
CREATE POLICY close_assigned_sales_task ON conversation_tasks FOR UPDATE TO nexora_sales_task_reader
    USING (status='assigned' AND run_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM sales_admin_store_grants g WHERE g.workspace_id=conversation_tasks.workspace_id
          AND g.store_id=conversation_tasks.store_id AND g.user_id=conversation_tasks.assignee_id))
    WITH CHECK (status='closed' AND run_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM sales_admin_store_grants g WHERE g.workspace_id=conversation_tasks.workspace_id
          AND g.store_id=conversation_tasks.store_id AND g.user_id=conversation_tasks.assignee_id));

CREATE FUNCTION discovery_response_summary(response discovery_first_responses) RETURNS jsonb
LANGUAGE sql STABLE
RETURN CASE WHEN response.task_id IS NOT NULL THEN jsonb_build_object(
    'reference',response.reference,
    'origin',CASE WHEN response.verified_at IS NULL THEN 'manual_unverified' ELSE 'manual_verified' END,
    'question_at',response.question_at,
    'answered_at',response.answered_at,
    'recorded_at',response.recorded_at,
    'verified_at',response.verified_at,
    'actor_id',response.actor_id,
    'verified_by',response.verified_by,
    'minutes',extract(epoch FROM response.answered_at-response.question_at)/60,
    'answered_within_24h',CASE WHEN response.verified_at IS NOT NULL THEN response.answered_at<=response.question_at+interval '24 hours' END
) END;
