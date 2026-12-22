CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nexora_billing_operator') THEN
        CREATE ROLE nexora_billing_operator NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nexora_billing_quota') THEN
        CREATE ROLE nexora_billing_quota NOLOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
    END IF;
END $$;
GRANT nexora_billing_quota TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO nexora_billing_operator,nexora_billing_quota;

CREATE FUNCTION billing_limits_valid(limits jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
    SELECT CASE WHEN jsonb_typeof(limits)<>'object' THEN false ELSE
        (SELECT count(*)=9 AND bool_and(key IN ('brands','products','stores','monitoring_terms','social_accounts',
            'competitors','competitor_products','members','analysis_runs')
            AND jsonb_typeof(value)='number' AND value::text ~ '^(0|[1-9][0-9]{0,5}|1000000)$')
         FROM jsonb_each(limits)) END
$$;

CREATE TABLE billing_plan_catalog (
    id text PRIMARY KEY CHECK (id IN ('starter','growth','scale')),
    name text NOT NULL,
    description text NOT NULL,
    display_order integer NOT NULL UNIQUE,
    proposed_limits jsonb NOT NULL CHECK (billing_limits_valid(proposed_limits))
);
INSERT INTO billing_plan_catalog VALUES
    ('starter','Starter','Satu brand dengan katalog terbatas dan dua toko.',1,
       '{"brands":1,"products":25,"stores":2,"monitoring_terms":10,"social_accounts":4,"competitors":3,"competitor_products":10,"members":3,"analysis_runs":20}'),
    ('growth','Growth','Tim e-commerce dan marketing dengan beberapa toko dan lebih banyak pembanding.',2,
       '{"brands":1,"products":100,"stores":5,"monitoring_terms":30,"social_accounts":12,"competitors":8,"competitor_products":35,"members":10,"analysis_runs":50}'),
    ('scale','Scale','Beberapa brand dengan katalog dan cakupan pemantauan lebih luas.',3,
       '{"brands":5,"products":300,"stores":15,"monitoring_terms":100,"social_accounts":35,"competitors":20,"competitor_products":100,"members":30,"analysis_runs":150}');

CREATE TABLE workspace_billing_offers (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    reference text NOT NULL CHECK (char_length(reference) BETWEEN 1 AND 120),
    plan_id text NOT NULL REFERENCES billing_plan_catalog(id),
    kind text NOT NULL CHECK (kind IN ('pilot','subscription')),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    approved_price_idr bigint,
    limits jsonb NOT NULL CHECK (billing_limits_valid(limits)),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK (starts_at<ends_at),
    CHECK ((kind='pilot' AND approved_price_idr IS NULL) OR
           (kind='subscription' AND approved_price_idr BETWEEN 1 AND 999999999999 AND approved_price_idr IS NOT NULL)),
    PRIMARY KEY (workspace_id,id),
    UNIQUE (workspace_id,reference),
    UNIQUE (workspace_id,id,kind,starts_at,ends_at)
);

CREATE TABLE workspace_billing_periods (
    workspace_id uuid NOT NULL,
    offer_id uuid NOT NULL,
    kind text NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,offer_id),
    FOREIGN KEY (workspace_id,offer_id,kind,starts_at,ends_at)
        REFERENCES workspace_billing_offers(workspace_id,id,kind,starts_at,ends_at) ON DELETE CASCADE,
    CHECK (starts_at<ends_at),
    EXCLUDE USING gist (workspace_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&)
);
CREATE INDEX workspace_billing_period_dates ON workspace_billing_periods(workspace_id,starts_at DESC,ends_at);

ALTER TABLE workspace_billing_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_billing_offers FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_billing_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_billing_periods FORCE ROW LEVEL SECURITY;
GRANT SELECT ON billing_plan_catalog TO nexora_analysis,nexora_store_catalog;
GRANT SELECT ON workspace_billing_offers,workspace_billing_periods TO nexora_analysis,nexora_store_catalog;
CREATE POLICY workspace_billing_offer_read ON workspace_billing_offers FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY workspace_billing_period_read ON workspace_billing_periods FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY catalog_billing_offer_read ON workspace_billing_offers FOR SELECT TO nexora_store_catalog
    USING (workspace_id=nullif(current_setting('nexora.catalog_workspace_id',true),'')::uuid);
CREATE POLICY catalog_billing_period_read ON workspace_billing_periods FOR SELECT TO nexora_store_catalog
    USING (workspace_id=nullif(current_setting('nexora.catalog_workspace_id',true),'')::uuid);
GRANT SELECT,INSERT ON workspace_billing_offers,workspace_billing_periods TO nexora_billing_operator;
CREATE POLICY operator_billing_offer ON workspace_billing_offers FOR ALL TO nexora_billing_operator
    USING (workspace_id=nullif(current_setting('nexora.billing_operator_workspace',true),'')::uuid)
    WITH CHECK (workspace_id=nullif(current_setting('nexora.billing_operator_workspace',true),'')::uuid);
CREATE POLICY operator_billing_period ON workspace_billing_periods FOR ALL TO nexora_billing_operator
    USING (workspace_id=nullif(current_setting('nexora.billing_operator_workspace',true),'')::uuid)
    WITH CHECK (workspace_id=nullif(current_setting('nexora.billing_operator_workspace',true),'')::uuid AND kind='pilot');
GRANT SELECT ON workspace_billing_offers,workspace_billing_periods,workspace_memberships TO nexora_billing_quota;
CREATE POLICY seat_billing_offer ON workspace_billing_offers FOR SELECT TO nexora_billing_quota
    USING (workspace_id=nullif(current_setting('nexora.billing_quota_workspace',true),'')::uuid);
CREATE POLICY seat_billing_period ON workspace_billing_periods FOR SELECT TO nexora_billing_quota
    USING (workspace_id=nullif(current_setting('nexora.billing_quota_workspace',true),'')::uuid);
CREATE POLICY seat_billing_members ON workspace_memberships FOR SELECT TO nexora_billing_quota
    USING (workspace_id=nullif(current_setting('nexora.billing_quota_workspace',true),'')::uuid);

-- No effective entitlement is represented by NULL before a workspace's first
-- period. Once a period ends, new catalog activations and run reservations
-- are capped at zero until the next period becomes effective.
CREATE FUNCTION workspace_plan_capacity(target_workspace uuid, target_unit text) RETURNS bigint
LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
    SELECT coalesce(
        (SELECT (o.limits->>target_unit)::bigint
         FROM workspace_billing_periods p JOIN workspace_billing_offers o
             ON o.workspace_id=p.workspace_id AND o.id=p.offer_id
         WHERE p.workspace_id=target_workspace AND p.starts_at<=now() AND p.ends_at>now()),
        CASE WHEN EXISTS (SELECT 1 FROM workspace_billing_periods p WHERE p.workspace_id=target_workspace AND p.ends_at<=now()) THEN 0 END
    )
$$;

CREATE FUNCTION workspace_analysis_capacity(target_workspace uuid) RETURNS integer
LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
    SELECT coalesce(workspace_plan_capacity(target_workspace,'analysis_runs')::integer,
        (SELECT l.monthly_capacity FROM workspace_analysis_limits l WHERE l.workspace_id=target_workspace))
$$;
REVOKE ALL ON FUNCTION workspace_plan_capacity(uuid,text),workspace_analysis_capacity(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION workspace_plan_capacity(uuid,text) TO nexora_analysis,nexora_store_catalog;
GRANT EXECUTE ON FUNCTION workspace_plan_capacity(uuid,text) TO nexora_billing_quota;
GRANT EXECUTE ON FUNCTION workspace_analysis_capacity(uuid) TO nexora_analysis;

CREATE VIEW effective_workspace_catalog_limits WITH (security_invoker=true) AS
WITH configured AS (
    SELECT NULLIF(current_setting('nexora.catalog_workspace_id',true),'')::uuid AS workspace_id, units.unit
    FROM (SELECT 'brands'::text AS unit UNION ALL SELECT 'products' UNION ALL SELECT 'stores'
        UNION ALL SELECT 'monitoring_terms' UNION ALL SELECT 'social_accounts'
        UNION ALL SELECT 'competitors' UNION ALL SELECT 'competitor_products') units
), effective AS (
    SELECT c.workspace_id,c.unit,coalesce(workspace_plan_capacity(c.workspace_id,c.unit),l.capacity) AS capacity
    FROM configured c LEFT JOIN workspace_catalog_limits l ON l.workspace_id=c.workspace_id AND l.unit=c.unit
)
SELECT * FROM effective WHERE capacity IS NOT NULL;
GRANT SELECT ON effective_workspace_catalog_limits TO nexora_store_catalog;

CREATE OR REPLACE FUNCTION account_analysis_run() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE
    was_reserved boolean := TG_OP='UPDATE' AND OLD.quota_month IS NOT NULL AND OLD.status IN ('queued','running');
    needs_reservation boolean := NEW.quota_month IS NOT NULL AND NEW.status IN ('queued','running');
    capacity integer;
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
        capacity := workspace_analysis_capacity(NEW.workspace_id);
        INSERT INTO workspace_analysis_usage (workspace_id,month) VALUES (NEW.workspace_id,NEW.quota_month)
        ON CONFLICT (workspace_id,month) DO NOTHING;
        UPDATE workspace_analysis_usage u SET reserved=u.reserved+1
        WHERE u.workspace_id=NEW.workspace_id AND u.month=NEW.quota_month
          AND (capacity IS NULL OR u.used::bigint+u.reserved<capacity);
        IF NOT FOUND THEN
            RAISE EXCEPTION USING ERRCODE='NX001', MESSAGE='analysis quota exhausted';
        END IF;
    END IF;
    RETURN NEW;
END $$;

-- Count the accepted seat, under the same workspace lock used when provisioning.
-- AFTER avoids charging an idempotent invitation that inserted no membership.
CREATE FUNCTION check_billing_member_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
    capacity bigint;
    used bigint;
    previous_scope text := coalesce(current_setting('nexora.billing_quota_workspace',true),'');
BEGIN
    IF NEW.revoked_at IS NOT NULL OR (TG_OP='UPDATE' AND OLD.revoked_at IS NULL) THEN
        RETURN NEW;
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.workspace_id::text,107971));
    PERFORM set_config('nexora.billing_quota_workspace',NEW.workspace_id::text,true);
    capacity := workspace_plan_capacity(NEW.workspace_id,'members');
    IF capacity IS NOT NULL THEN
        SELECT count(*) INTO used FROM workspace_memberships m WHERE m.workspace_id=NEW.workspace_id AND m.revoked_at IS NULL;
        IF used>capacity THEN
            RAISE EXCEPTION USING ERRCODE='NX002', MESSAGE='member quota exhausted',
                DETAIL=jsonb_build_object('unit','members','used',used-1,'limit',capacity)::text;
        END IF;
    END IF;
    PERFORM set_config('nexora.billing_quota_workspace',previous_scope,true);
    RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION check_billing_member_capacity() FROM PUBLIC;
GRANT CREATE ON SCHEMA public TO nexora_billing_quota;
ALTER FUNCTION check_billing_member_capacity() OWNER TO nexora_billing_quota;
REVOKE CREATE ON SCHEMA public FROM nexora_billing_quota;
CREATE TRIGGER billing_member_capacity AFTER INSERT OR UPDATE OF revoked_at ON workspace_memberships
    FOR EACH ROW EXECUTE FUNCTION check_billing_member_capacity();

ALTER TABLE workspace_reminders DROP CONSTRAINT workspace_reminders_kind_check,
    ADD CONSTRAINT workspace_reminders_kind_check CHECK (kind IN ('sales_task','decision_review','analysis_quota','renewal'));

CREATE FUNCTION eligible_workspace_reminders(target_workspace uuid, target_recipient uuid, sales_only boolean)
RETURNS TABLE (recipient_id uuid,kind text,subject_id uuid,occurrence text,due_at timestamptz,details jsonb)
LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
    WITH workspace AS (
        SELECT w.id,w.timezone,date_trunc('month',now() AT TIME ZONE w.timezone)::date AS quota_month
        FROM workspaces w WHERE sales_only IS DISTINCT FROM true AND w.id=target_workspace AND w.id=analysis_workspace()
    ), owners AS (
        SELECT w.*,m.user_id FROM workspace w JOIN workspace_memberships m ON m.workspace_id=w.id
        WHERE m.role='owner' AND m.revoked_at IS NULL AND NOT m.task_only AND (target_recipient IS NULL OR m.user_id=target_recipient)
    ), quota AS (
        SELECT w.*,workspace_analysis_capacity(w.id) AS capacity,coalesce(u.used,0) AS used,coalesce(u.reserved,0) AS reserved
        FROM workspace w LEFT JOIN workspace_analysis_usage u ON u.workspace_id=w.id AND u.month=w.quota_month
        WHERE NOT EXISTS (SELECT 1 FROM workspace_billing_periods p WHERE p.workspace_id=w.id AND p.ends_at<=now())
            OR EXISTS (SELECT 1 FROM workspace_billing_periods p WHERE p.workspace_id=w.id AND p.starts_at<=now() AND p.ends_at>now())
    ), renewal AS (
        SELECT o.user_id,p.offer_id,p.ends_at,o.timezone FROM owners o
        JOIN workspace_billing_periods p ON p.workspace_id=o.id AND p.kind='subscription'
        WHERE p.starts_at<=now() AND (p.ends_at AT TIME ZONE o.timezone)::date<=(now() AT TIME ZONE o.timezone)::date+7
            AND NOT EXISTS (SELECT 1 FROM workspace_billing_periods next
                WHERE next.workspace_id=p.workspace_id AND next.starts_at>=p.ends_at)
    )
    SELECT * FROM due_workspace_reminders(target_workspace,target_recipient,sales_only) d WHERE d.kind<>'analysis_quota'
    UNION ALL
    SELECT o.user_id,'analysis_quota',q.id,
        q.quota_month::text||':'||CASE WHEN q.used::bigint+q.reserved>=q.capacity THEN 'exhausted' ELSE 'near_limit' END,
        (q.quota_month::timestamp AT TIME ZONE q.timezone),
        jsonb_build_object('month',q.quota_month,'capacity',q.capacity,'used',q.used,'reserved',q.reserved,
            'exhausted',q.used::bigint+q.reserved>=q.capacity)
    FROM quota q JOIN owners o ON o.id=q.id WHERE (q.used::bigint+q.reserved)*5>=q.capacity::bigint*4
    UNION ALL
    SELECT r.user_id,'renewal',r.offer_id,'period_end',r.ends_at,
        jsonb_build_object('ends_at',r.ends_at,'timezone',r.timezone)
    FROM renewal r
$$;
REVOKE ALL ON FUNCTION eligible_workspace_reminders(uuid,uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION eligible_workspace_reminders(uuid,uuid,boolean) TO nexora_analysis;
