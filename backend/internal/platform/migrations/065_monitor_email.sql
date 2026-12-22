ALTER TABLE workspace_monitors
    ADD COLUMN email_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN initial_email_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN email_revision integer NOT NULL DEFAULT 1 CHECK (email_revision>0);

GRANT UPDATE (email_enabled,email_revision) ON workspace_monitors TO nexora_analysis;

CREATE TABLE workspace_monitor_emails (
    workspace_id uuid NOT NULL,
    check_id uuid NOT NULL,
    recipient_id uuid NOT NULL,
    email_revision integer NOT NULL,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','skipped','failed','unknown')),
    reason text CHECK (reason IN ('permission_changed','address_unavailable','transport_unavailable','delivery_rejected','delivery_uncertain')),
    sent_at timestamptz,
    PRIMARY KEY (workspace_id,check_id,recipient_id),
    FOREIGN KEY (workspace_id,check_id,recipient_id)
        REFERENCES workspace_monitor_notifications(workspace_id,check_id,recipient_id) ON DELETE CASCADE,
    CHECK ((status='sent')=(sent_at IS NOT NULL))
);
ALTER TABLE workspace_monitor_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_monitor_emails FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON workspace_monitor_emails TO nexora_analysis;
GRANT UPDATE(status,reason,sent_at) ON workspace_monitor_emails TO nexora_analysis;
CREATE POLICY monitor_email_scope ON workspace_monitor_emails FOR ALL TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());

-- The OIDC callback stores an address only when the provider verified it.
-- Restrict address access to the effective recipient without granting broad reads.
CREATE FUNCTION monitor_email_address() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
    SELECT nullif(u.email,'') FROM identity_users u JOIN workspace_memberships m ON m.user_id=u.id
    WHERE m.workspace_id=analysis_workspace()
      AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid
      AND m.revoked_at IS NULL AND NOT m.task_only
$$;
REVOKE ALL ON FUNCTION monitor_email_address() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION monitor_email_address() TO nexora_analysis;
