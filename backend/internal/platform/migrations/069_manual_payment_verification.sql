DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nexora_billing_verifier') THEN
        CREATE ROLE nexora_billing_verifier NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END $$;
GRANT USAGE ON SCHEMA public TO nexora_billing_verifier;

CREATE FUNCTION billing_verifier_workspace() RETURNS uuid
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
    SELECT nullif(current_setting('nexora.billing_verifier_workspace',true),'')::uuid
$$;

CREATE TABLE workspace_billing_manual_verifications (
    workspace_id uuid NOT NULL,
    invoice_id uuid NOT NULL,
    attempt_id uuid NOT NULL,
    verified_by name NOT NULL DEFAULT session_user,
    evidence_reference text NOT NULL CHECK (evidence_reference ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,159}$'),
    reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
    previous_review_reason text,
    amount_idr bigint NOT NULL CHECK (amount_idr BETWEEN 1 AND 999999999999),
    paid_at timestamptz NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,invoice_id),
    FOREIGN KEY (workspace_id,invoice_id,attempt_id)
        REFERENCES workspace_doku_attempts(workspace_id,invoice_id,id) ON DELETE CASCADE
);

ALTER TABLE workspace_billing_manual_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_billing_manual_verifications FORCE ROW LEVEL SECURITY;

GRANT SELECT ON workspaces,workspace_billing_invoices,workspace_doku_attempts,workspace_billing_manual_verifications
    TO nexora_billing_verifier;
GRANT INSERT (workspace_id,invoice_id,attempt_id,evidence_reference,reason,previous_review_reason,amount_idr,paid_at)
    ON workspace_billing_manual_verifications TO nexora_billing_verifier;
GRANT UPDATE (status,review_reason,paid_at,verified_at,paid_attempt_id) ON workspace_billing_invoices TO nexora_billing_verifier;
GRANT UPDATE (status) ON workspace_doku_attempts TO nexora_billing_verifier;
GRANT INSERT ON workspace_billing_periods TO nexora_billing_verifier;

CREATE POLICY billing_verifier_workspace_read ON workspaces FOR SELECT TO nexora_billing_verifier
    USING (id=billing_verifier_workspace() AND dataset_mode='simulated');
CREATE POLICY billing_verifier_invoice_read ON workspace_billing_invoices FOR SELECT TO nexora_billing_verifier
    USING (workspace_id=billing_verifier_workspace() AND EXISTS (
        SELECT 1 FROM workspaces w WHERE w.id=workspace_billing_invoices.workspace_id));
CREATE POLICY billing_verifier_attempt_read ON workspace_doku_attempts FOR SELECT TO nexora_billing_verifier
    USING (workspace_id=billing_verifier_workspace() AND EXISTS (
        SELECT 1 FROM workspaces w WHERE w.id=workspace_doku_attempts.workspace_id));
CREATE POLICY billing_verifier_audit_read ON workspace_billing_manual_verifications FOR SELECT TO nexora_billing_verifier
    USING (workspace_id=billing_verifier_workspace() AND EXISTS (
        SELECT 1 FROM workspaces w WHERE w.id=workspace_billing_manual_verifications.workspace_id));
CREATE POLICY billing_verifier_audit_write ON workspace_billing_manual_verifications FOR INSERT TO nexora_billing_verifier
    WITH CHECK (workspace_id=billing_verifier_workspace() AND verified_by=session_user AND EXISTS (
        SELECT 1 FROM workspace_billing_invoices i JOIN workspace_doku_attempts a
            ON a.workspace_id=i.workspace_id AND a.invoice_id=i.id
        WHERE i.workspace_id=workspace_billing_manual_verifications.workspace_id
            AND i.id=workspace_billing_manual_verifications.invoice_id AND a.id=workspace_billing_manual_verifications.attempt_id
            AND i.status IN ('open','review') AND i.review_reason IS DISTINCT FROM 'refund_reported'
            AND i.amount_idr=workspace_billing_manual_verifications.amount_idr
            AND i.ends_at>now() AND a.status IN ('ready','expired')
            AND workspace_billing_manual_verifications.paid_at BETWEEN a.started_at-interval '5 minutes' AND a.expires_at
            AND workspace_billing_manual_verifications.paid_at<=now()+interval '5 minutes'));
CREATE POLICY billing_verifier_invoice_pay ON workspace_billing_invoices FOR UPDATE TO nexora_billing_verifier
    USING (workspace_id=billing_verifier_workspace() AND status IN ('open','review'))
    WITH CHECK (workspace_id=billing_verifier_workspace() AND status='paid' AND review_reason IS NULL AND EXISTS (
        SELECT 1 FROM workspace_billing_manual_verifications v WHERE v.workspace_id=workspace_billing_invoices.workspace_id
            AND v.invoice_id=workspace_billing_invoices.id AND v.attempt_id=workspace_billing_invoices.paid_attempt_id
            AND v.paid_at=workspace_billing_invoices.paid_at));
CREATE POLICY billing_verifier_attempt_pay ON workspace_doku_attempts FOR UPDATE TO nexora_billing_verifier
    USING (workspace_id=billing_verifier_workspace() AND status IN ('ready','expired'))
    WITH CHECK (workspace_id=billing_verifier_workspace() AND status='paid' AND EXISTS (
        SELECT 1 FROM workspace_billing_manual_verifications v WHERE v.workspace_id=workspace_doku_attempts.workspace_id
            AND v.invoice_id=workspace_doku_attempts.invoice_id AND v.attempt_id=workspace_doku_attempts.id));
CREATE POLICY billing_verifier_period_grant ON workspace_billing_periods FOR INSERT TO nexora_billing_verifier
    WITH CHECK (workspace_id=billing_verifier_workspace() AND kind='subscription' AND EXISTS (
        SELECT 1 FROM workspace_billing_invoices i JOIN workspace_billing_manual_verifications v
            ON i.workspace_id=v.workspace_id AND i.id=v.invoice_id AND i.paid_attempt_id=v.attempt_id
        WHERE i.workspace_id=workspace_billing_periods.workspace_id AND i.offer_id=workspace_billing_periods.offer_id
            AND i.status='paid'));
