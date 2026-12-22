DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nexora_monitor_scheduler') THEN
        CREATE ROLE nexora_monitor_scheduler NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;
GRANT nexora_monitor_scheduler TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO nexora_monitor_scheduler;

CREATE TABLE workspace_monitors (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    creator_id uuid NOT NULL REFERENCES identity_users(id),
    product_id uuid NOT NULL,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
    metric text NOT NULL CHECK (metric IN ('mini_demand_share','packaging_leak_share')),
    threshold_bps integer NOT NULL CHECK (threshold_bps BETWEEN 1 AND 10000),
    platform text CHECK (platform IN ('x','tiktok','instagram','youtube')),
    window_days integer NOT NULL CHECK (window_days IN (7,28)),
    timezone text NOT NULL,
    local_minute integer NOT NULL CHECK (local_minute BETWEEN 0 AND 1439),
    weekday integer CHECK (weekday BETWEEN 1 AND 7),
    recipients uuid[] NOT NULL CHECK (cardinality(recipients) BETWEEN 1 AND 20),
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
    revision integer NOT NULL DEFAULT 1,
    next_at timestamptz,
    threshold_active boolean NOT NULL DEFAULT false,
    sync_active boolean NOT NULL DEFAULT false,
    last_checked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,id),
    CHECK ((status='active')=(next_at IS NOT NULL))
);
CREATE INDEX workspace_monitors_due ON workspace_monitors(next_at,workspace_id,id) WHERE status='active';

CREATE TABLE workspace_monitor_checks (
    workspace_id uuid NOT NULL,
    monitor_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    scheduled_at timestamptz NOT NULL,
    monitor_revision integer NOT NULL,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','cancelled','no_alert','alert','sync_status','unavailable')),
    reason text CHECK (reason IN ('snapshot_missing','snapshot_unavailable','source_delayed','sample_missing','condition_met','data_valid','permission_changed','cancelled')),
    run_id uuid,
    numerator integer,
    denominator integer,
    delivered_count integer NOT NULL DEFAULT 0 CHECK (delivered_count>=0),
    finished_at timestamptz,
    PRIMARY KEY (workspace_id,id),
    UNIQUE (workspace_id,monitor_id,scheduled_at),
    FOREIGN KEY (workspace_id,monitor_id) REFERENCES workspace_monitors(workspace_id,id) ON DELETE CASCADE
);

CREATE TABLE workspace_monitor_notifications (
    workspace_id uuid NOT NULL,
    check_id uuid NOT NULL,
    recipient_id uuid NOT NULL REFERENCES identity_users(id),
    position bigint GENERATED ALWAYS AS IDENTITY,
    read_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,check_id,recipient_id),
    FOREIGN KEY (workspace_id,check_id) REFERENCES workspace_monitor_checks(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX workspace_monitor_inbox ON workspace_monitor_notifications (workspace_id,recipient_id,position DESC);

ALTER TABLE workspace_monitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_monitors FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_monitor_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_monitor_checks FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_monitor_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_monitor_notifications FORCE ROW LEVEL SECURITY;

GRANT SELECT (workspace_id,id,status,next_at) ON workspace_monitors TO nexora_monitor_scheduler;
CREATE POLICY monitor_due_scan ON workspace_monitors FOR SELECT TO nexora_monitor_scheduler USING (status='active' AND next_at<=now());

GRANT SELECT,INSERT ON workspace_monitors,workspace_monitor_checks,workspace_monitor_notifications TO nexora_analysis;
GRANT UPDATE (status,revision,next_at,threshold_active,sync_active,last_checked_at) ON workspace_monitors TO nexora_analysis;
GRANT UPDATE (status,reason,run_id,numerator,denominator,delivered_count,finished_at) ON workspace_monitor_checks TO nexora_analysis;
GRANT UPDATE (read_at) ON workspace_monitor_notifications TO nexora_analysis;
GRANT USAGE ON SEQUENCE workspace_monitor_notifications_position_seq TO nexora_analysis;

CREATE POLICY monitor_scope ON workspace_monitors FOR ALL TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());
CREATE POLICY monitor_check_scope ON workspace_monitor_checks FOR ALL TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());
CREATE POLICY monitor_notification_read ON workspace_monitor_notifications FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND recipient_id=nullif(current_setting('nexora.user_id',true),'')::uuid);
CREATE POLICY monitor_notification_add ON workspace_monitor_notifications FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace());
CREATE POLICY monitor_notification_mark ON workspace_monitor_notifications FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND recipient_id=nullif(current_setting('nexora.user_id',true),'')::uuid)
    WITH CHECK (workspace_id=analysis_workspace() AND recipient_id=nullif(current_setting('nexora.user_id',true),'')::uuid);
