ALTER TABLE analysis_runs
    ADD COLUMN relative_period text CHECK (relative_period IN ('7d','28d','90d')),
    ADD COLUMN execution integer NOT NULL DEFAULT 1 CHECK (execution>0),
    ADD COLUMN execution_actor_id uuid REFERENCES identity_users(id),
    ADD COLUMN failure_code text,
    ADD COLUMN quota_month date CHECK (extract(day FROM quota_month)=1);

CREATE TABLE workspace_analysis_limits (
    workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
    monthly_capacity integer NOT NULL CHECK (monthly_capacity>=0)
);
CREATE TABLE workspace_analysis_usage (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    month date NOT NULL CHECK (extract(day FROM month)=1),
    used integer NOT NULL DEFAULT 0 CHECK (used>=0),
    reserved integer NOT NULL DEFAULT 0 CHECK (reserved>=0),
    PRIMARY KEY (workspace_id,month)
);
ALTER TABLE workspace_analysis_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_analysis_limits FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_analysis_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_analysis_usage FORCE ROW LEVEL SECURITY;
GRANT SELECT ON workspace_analysis_limits TO nexora_analysis;
GRANT SELECT, INSERT, UPDATE ON workspace_analysis_usage TO nexora_analysis;
CREATE POLICY analysis_limit_scope ON workspace_analysis_limits FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY analysis_usage_scope ON workspace_analysis_usage TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());

UPDATE analysis_runs SET quota_month=date_trunc('month',created_at AT TIME ZONE timezone)::date;
INSERT INTO workspace_analysis_usage (workspace_id,month,used,reserved)
SELECT workspace_id,quota_month,count(*) FILTER (WHERE status='completed'),
       count(*) FILTER (WHERE status IN ('queued','running'))
FROM analysis_runs GROUP BY workspace_id,quota_month;

CREATE FUNCTION account_analysis_run() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE
    was_reserved boolean := TG_OP='UPDATE' AND OLD.quota_month IS NOT NULL AND OLD.status IN ('queued','running');
    needs_reservation boolean := NEW.quota_month IS NOT NULL AND NEW.status IN ('queued','running');
BEGIN
    IF was_reserved AND needs_reservation AND OLD.quota_month=NEW.quota_month THEN
        RETURN NEW;
    END IF;
    IF was_reserved THEN
        UPDATE workspace_analysis_usage u
        SET reserved=u.reserved-1,used=u.used+CASE WHEN NEW.status='completed' THEN 1 ELSE 0 END
        WHERE u.workspace_id=OLD.workspace_id AND u.month=OLD.quota_month;
    END IF;
    IF needs_reservation THEN
        INSERT INTO workspace_analysis_usage (workspace_id,month) VALUES (NEW.workspace_id,NEW.quota_month)
        ON CONFLICT (workspace_id,month) DO NOTHING;
        UPDATE workspace_analysis_usage u SET reserved=u.reserved+1
        WHERE u.workspace_id=NEW.workspace_id AND u.month=NEW.quota_month
          AND NOT EXISTS (SELECT 1 FROM workspace_analysis_limits l WHERE l.workspace_id=u.workspace_id
                          AND u.used::bigint+u.reserved>=l.monthly_capacity);
        IF NOT FOUND THEN
            RAISE EXCEPTION USING ERRCODE='NX001', MESSAGE='analysis quota exhausted';
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER analysis_run_accounting AFTER INSERT OR UPDATE OF status,quota_month ON analysis_runs
    FOR EACH ROW EXECUTE FUNCTION account_analysis_run();
