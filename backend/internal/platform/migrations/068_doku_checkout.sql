DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nexora_billing_payments') THEN
        CREATE ROLE nexora_billing_payments NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nexora_billing_payment_locator') THEN
        CREATE ROLE nexora_billing_payment_locator NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END $$;
GRANT nexora_billing_payments,nexora_billing_payment_locator TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO nexora_billing_payments,nexora_billing_payment_locator;

CREATE FUNCTION payment_workspace() RETURNS uuid
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
    SELECT nullif(current_setting('nexora.payment_workspace',true),'')::uuid
$$;

CREATE TABLE workspace_billing_invoices (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    offer_id uuid NOT NULL,
    kind text NOT NULL DEFAULT 'subscription' CHECK (kind='subscription'),
    code text NOT NULL UNIQUE,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    amount_idr bigint NOT NULL CHECK (amount_idr BETWEEN 1 AND 999999999999),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','review','paid')),
    review_reason text CHECK (review_reason IN ('payment_mismatch','payment_timing','period_conflict','refund_reported','multiple_payments')),
    paid_at timestamptz,
    verified_at timestamptz,
    paid_attempt_id uuid,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,id),
    UNIQUE (workspace_id,offer_id),
    FOREIGN KEY (workspace_id,offer_id,kind,starts_at,ends_at)
        REFERENCES workspace_billing_offers(workspace_id,id,kind,starts_at,ends_at) ON DELETE CASCADE,
    EXCLUDE USING gist (workspace_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&),
    CHECK (starts_at<ends_at),
    CHECK (num_nonnulls(paid_at,verified_at,paid_attempt_id)=CASE WHEN status='paid' THEN 3 ELSE 0 END)
);

CREATE TABLE workspace_doku_attempts (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL,
    creator_id uuid NOT NULL REFERENCES identity_users(id),
    provider_reference text NOT NULL UNIQUE,
    provider_request_id uuid NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','creating','ready','unknown','expired','paid','stopped')),
    checkout_url text,
    expires_at timestamptz,
    started_at timestamptz,
    manual_check_at timestamptz,
    checked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,id),
    UNIQUE (workspace_id,invoice_id,id),
    FOREIGN KEY (workspace_id,invoice_id) REFERENCES workspace_billing_invoices(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX workspace_doku_attempts_invoice ON workspace_doku_attempts(workspace_id,invoice_id,created_at DESC,id DESC);
CREATE UNIQUE INDEX workspace_doku_one_live_attempt ON workspace_doku_attempts(workspace_id,invoice_id)
    WHERE status IN ('queued','creating','ready','unknown');

ALTER TABLE workspace_billing_invoices ADD FOREIGN KEY (workspace_id,id,paid_attempt_id)
    REFERENCES workspace_doku_attempts(workspace_id,invoice_id,id);

CREATE TABLE workspace_doku_events (
    workspace_id uuid NOT NULL,
    attempt_id uuid NOT NULL,
    request_id text NOT NULL CHECK (char_length(request_id) BETWEEN 1 AND 128),
    provider_status text NOT NULL CHECK (char_length(provider_status) BETWEEN 1 AND 40),
    received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (request_id),
    FOREIGN KEY (workspace_id,attempt_id) REFERENCES workspace_doku_attempts(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE workspace_billing_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_billing_invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_doku_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_doku_attempts FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_doku_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_doku_events FORCE ROW LEVEL SECURITY;

GRANT SELECT,INSERT ON workspace_billing_invoices,workspace_doku_attempts TO nexora_analysis;
GRANT UPDATE(manual_check_at) ON workspace_doku_attempts TO nexora_analysis;
CREATE POLICY checkout_invoice_read ON workspace_billing_invoices FOR SELECT TO nexora_analysis USING (workspace_id=analysis_workspace());
CREATE POLICY checkout_invoice_create ON workspace_billing_invoices FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND status='open' AND review_reason IS NULL AND paid_at IS NULL
        AND verified_at IS NULL AND paid_attempt_id IS NULL AND EXISTS (
            SELECT 1 FROM workspaces w WHERE w.id=workspace_billing_invoices.workspace_id AND w.dataset_mode='simulated'
        ) AND EXISTS (
            SELECT 1 FROM workspace_billing_offers o WHERE o.workspace_id=workspace_billing_invoices.workspace_id
            AND o.id=offer_id AND o.approved_price_idr=amount_idr
        ));
CREATE POLICY checkout_attempt_read ON workspace_doku_attempts FOR SELECT TO nexora_analysis USING (workspace_id=analysis_workspace());
CREATE POLICY checkout_attempt_create ON workspace_doku_attempts FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND status='queued' AND creator_id=nullif(current_setting('nexora.user_id',true),'')::uuid
        AND checkout_url IS NULL AND expires_at IS NULL AND started_at IS NULL AND checked_at IS NULL AND manual_check_at IS NULL);
CREATE POLICY checkout_attempt_check_request ON workspace_doku_attempts FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());

GRANT SELECT (workspace_id,id,provider_reference) ON workspace_doku_attempts TO nexora_billing_payment_locator;
CREATE POLICY checkout_provider_lookup ON workspace_doku_attempts FOR SELECT TO nexora_billing_payment_locator USING (true);

GRANT SELECT ON workspace_billing_invoices,workspace_doku_attempts,workspace_doku_events,
    workspace_billing_offers,workspace_billing_periods,workspace_memberships,workspaces TO nexora_billing_payments;
GRANT UPDATE(status,review_reason,paid_at,verified_at,paid_attempt_id) ON workspace_billing_invoices TO nexora_billing_payments;
GRANT UPDATE(status,checkout_url,expires_at,started_at,checked_at) ON workspace_doku_attempts TO nexora_billing_payments;
GRANT INSERT ON workspace_doku_events,workspace_billing_periods TO nexora_billing_payments;
CREATE POLICY checkout_worker_invoice ON workspace_billing_invoices TO nexora_billing_payments
    USING (workspace_id=payment_workspace()) WITH CHECK (workspace_id=payment_workspace());
CREATE POLICY checkout_worker_attempt ON workspace_doku_attempts TO nexora_billing_payments
    USING (workspace_id=payment_workspace()) WITH CHECK (workspace_id=payment_workspace());
CREATE POLICY checkout_worker_event ON workspace_doku_events TO nexora_billing_payments
    USING (workspace_id=payment_workspace()) WITH CHECK (workspace_id=payment_workspace());
CREATE POLICY checkout_worker_offer ON workspace_billing_offers FOR SELECT TO nexora_billing_payments
    USING (workspace_id=payment_workspace());
CREATE POLICY checkout_worker_workspace ON workspaces FOR SELECT TO nexora_billing_payments
    USING (id=payment_workspace());
CREATE POLICY checkout_worker_members ON workspace_memberships FOR SELECT TO nexora_billing_payments
    USING (workspace_id=payment_workspace());
CREATE POLICY checkout_worker_period_read ON workspace_billing_periods FOR SELECT TO nexora_billing_payments
    USING (workspace_id=payment_workspace());
CREATE POLICY checkout_worker_period_create ON workspace_billing_periods FOR INSERT TO nexora_billing_payments
    WITH CHECK (workspace_id=payment_workspace() AND kind='subscription' AND EXISTS (
        SELECT 1 FROM workspace_billing_invoices i JOIN workspaces w ON w.id=i.workspace_id AND w.dataset_mode='simulated'
        WHERE i.workspace_id=workspace_billing_periods.workspace_id AND i.offer_id=workspace_billing_periods.offer_id
           AND i.status='paid'
    ));
