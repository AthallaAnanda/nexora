ALTER TABLE conversation_tasks ADD COLUMN assignment_epoch bigint NOT NULL DEFAULT 1 CHECK (assignment_epoch>0);

CREATE OR REPLACE FUNCTION update_conversation_task_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF ROW(NEW.store_id,NEW.assignee_id,NEW.status,NEW.run_id,NEW.evidence_id)
       IS DISTINCT FROM ROW(OLD.store_id,OLD.assignee_id,OLD.status,OLD.run_id,OLD.evidence_id) THEN
        NEW.revision := OLD.revision+1;
        NEW.updated_at := clock_timestamp();
    END IF;
    IF NEW.status='assigned' AND (OLD.status<>'assigned'
        OR ROW(NEW.store_id,NEW.assignee_id) IS DISTINCT FROM ROW(OLD.store_id,OLD.assignee_id)) THEN
        NEW.assignment_epoch := OLD.assignment_epoch+1;
    END IF;
    RETURN NEW;
END $$;

CREATE TABLE workspace_reminders (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    position bigint GENERATED ALWAYS AS IDENTITY,
    recipient_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('sales_task','decision_review','analysis_quota')),
    subject_id uuid NOT NULL,
    occurrence text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    read_at timestamptz,
    PRIMARY KEY (workspace_id,id),
    UNIQUE (workspace_id,recipient_id,kind,subject_id,occurrence),
    FOREIGN KEY (workspace_id,recipient_id) REFERENCES workspace_memberships(workspace_id,user_id) ON DELETE CASCADE
);
CREATE INDEX workspace_reminders_inbox ON workspace_reminders (workspace_id,recipient_id,position DESC);
ALTER TABLE workspace_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_reminders FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON workspace_reminders TO nexora_analysis;
GRANT UPDATE (read_at) ON workspace_reminders TO nexora_analysis;
GRANT USAGE ON SEQUENCE workspace_reminders_position_seq TO nexora_analysis;
CREATE POLICY workspace_reminder_select ON workspace_reminders FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND recipient_id=nullif(current_setting('nexora.user_id',true),'')::uuid);
CREATE POLICY workspace_reminder_insert ON workspace_reminders FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace());
CREATE POLICY workspace_reminder_read_state ON workspace_reminders FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND recipient_id=nullif(current_setting('nexora.user_id',true),'')::uuid)
    WITH CHECK (workspace_id=analysis_workspace() AND recipient_id=nullif(current_setting('nexora.user_id',true),'')::uuid);

GRANT SELECT (id) ON workspaces TO nexora_monitor_scheduler;
CREATE POLICY reminder_scan_workspace_ids ON workspaces FOR SELECT TO nexora_monitor_scheduler USING (true);

-- The same eligibility rules apply when queuing, displaying, and marking an
-- item read. Live evidence and assignment checks suppress obsolete reminders.
CREATE FUNCTION due_workspace_reminders(target_workspace uuid, target_recipient uuid, sales_only boolean)
RETURNS TABLE (
    recipient_id uuid, kind text, subject_id uuid, occurrence text,
    due_at timestamptz, details jsonb
) LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
    WITH workspace AS (
        SELECT w.id,w.timezone,date_trunc('month',now() AT TIME ZONE w.timezone)::date AS quota_month
        FROM workspaces w WHERE w.id=target_workspace AND w.id=analysis_workspace()
    ), task_candidates AS (
        SELECT t.assignee_id,'sales_task',t.id,t.assignment_epoch::text,
            e.published_at+interval '24 hours' AS due_at,
            jsonb_build_object('product',e.product_name,'store',s.name) AS details
        FROM workspace w JOIN conversation_tasks t ON t.workspace_id=w.id AND t.status='assigned'
        JOIN workspace_memberships m ON m.workspace_id=t.workspace_id AND m.user_id=t.assignee_id
            AND m.revoked_at IS NULL AND m.role='viewer' AND m.task_only
        JOIN sales_admin_store_grants g ON g.workspace_id=t.workspace_id AND g.store_id=t.store_id
            AND g.user_id=t.assignee_id AND g.revoked_at IS NULL
        JOIN store_connections s ON s.workspace_id=t.workspace_id AND s.id=t.store_id AND s.status<>'archived'
        JOIN analysis_evidence e ON e.workspace_id=t.workspace_id AND e.run_id=t.run_id AND e.id=t.evidence_id AND e.kind='mention'
        JOIN analysis_runs a ON a.workspace_id=t.workspace_id AND a.id=t.run_id AND a.status='completed'
        WHERE sales_only IS DISTINCT FROM false AND (target_recipient IS NULL OR t.assignee_id=target_recipient)
            AND e.published_at<=now()-interval '24 hours'
            AND NOT EXISTS (SELECT 1 FROM discovery_first_responses f WHERE f.workspace_id=t.workspace_id AND f.task_id=t.id)
            AND discovery_provider_first_response(t) IS NULL
    ), decision_candidates AS (
        SELECT m.user_id,'decision_review',d.id,d.revision::text,
            (d.review_on::timestamp AT TIME ZONE w.timezone),
            jsonb_build_object('title',d.title,'review_on',d.review_on) AS details
        FROM workspace w JOIN workspace_decisions d ON d.workspace_id=w.id AND d.status='implemented'
        JOIN analysis_runs a ON a.workspace_id=d.workspace_id AND a.id=d.run_id AND a.status='completed'
        JOIN workspace_memberships m ON m.workspace_id=d.workspace_id AND m.revoked_at IS NULL AND NOT m.task_only
            AND (m.role='owner' OR (m.role='editor' AND m.user_id=d.assignee_id))
        WHERE sales_only IS DISTINCT FROM true AND (target_recipient IS NULL OR m.user_id=target_recipient)
            AND d.review_on<=(now() AT TIME ZONE w.timezone)::date
            AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
                SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
            AND NOT EXISTS (
                SELECT 1 FROM (
                    SELECT v.run_id,v.decision_revision FROM workspace_decision_evaluations v
                    WHERE v.workspace_id=d.workspace_id AND v.decision_id=d.id ORDER BY v.created_at DESC,v.id DESC LIMIT 1
                ) latest JOIN analysis_runs follow ON follow.workspace_id=d.workspace_id AND follow.id=latest.run_id
                    AND follow.status='completed'
                WHERE latest.decision_revision=d.revision AND coalesce((follow.inputs->>'evidence_count')::bigint,0)=(
                    SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=follow.workspace_id AND e.run_id=follow.id)
            )
    ), quota AS (
        SELECT w.*,l.monthly_capacity,coalesce(u.used,0) AS used,coalesce(u.reserved,0) AS reserved
        FROM workspace w JOIN workspace_analysis_limits l ON l.workspace_id=w.id
        LEFT JOIN workspace_analysis_usage u ON u.workspace_id=w.id AND u.month=w.quota_month
    ), quota_candidates AS (
        SELECT m.user_id,'analysis_quota',q.id,
            q.quota_month::text||':'||CASE WHEN q.used::bigint+q.reserved>=q.monthly_capacity THEN 'exhausted' ELSE 'near_limit' END,
            (q.quota_month::timestamp AT TIME ZONE q.timezone),
            jsonb_build_object('month',q.quota_month,'capacity',q.monthly_capacity,'used',q.used,'reserved',q.reserved,
               'exhausted',q.used::bigint+q.reserved>=q.monthly_capacity) AS details
        FROM quota q JOIN workspace_memberships m ON m.workspace_id=q.id AND m.role='owner'
            AND m.revoked_at IS NULL AND NOT m.task_only
        WHERE sales_only IS DISTINCT FROM true AND (target_recipient IS NULL OR m.user_id=target_recipient)
            AND (q.used::bigint+q.reserved)*5>=q.monthly_capacity::bigint*4
    )
    SELECT * FROM task_candidates UNION ALL SELECT * FROM decision_candidates UNION ALL SELECT * FROM quota_candidates
$$;
REVOKE ALL ON FUNCTION due_workspace_reminders(uuid,uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION due_workspace_reminders(uuid,uuid,boolean) TO nexora_analysis;
