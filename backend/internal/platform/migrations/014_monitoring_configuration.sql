ALTER TABLE catalog_products ADD CONSTRAINT catalog_product_brand_scope UNIQUE (workspace_id, brand_id, id);

CREATE TABLE monitoring_rules (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL,
    brand_id uuid NOT NULL,
    product_id uuid,
    kind text NOT NULL CHECK (kind IN ('keyword', 'hashtag', 'account')),
    platform text NOT NULL CHECK (platform IN ('instagram', 'tiktok', 'x', 'youtube')),
    term text NOT NULL CHECK (btrim(term) <> ''),
    active boolean NOT NULL DEFAULT true,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    archived_at timestamptz,
    PRIMARY KEY (workspace_id, id),
    FOREIGN KEY (workspace_id, brand_id) REFERENCES catalog_brands(workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, brand_id, product_id) REFERENCES catalog_products(workspace_id, brand_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX monitoring_rules_unique_target
    ON monitoring_rules (workspace_id, brand_id, product_id, kind, platform, term)
    NULLS NOT DISTINCT WHERE archived_at IS NULL;

CREATE TABLE monitoring_rule_revisions (
    workspace_id uuid NOT NULL,
    rule_id uuid NOT NULL,
    revision bigint NOT NULL,
    snapshot jsonb NOT NULL,
    PRIMARY KEY (workspace_id, rule_id, revision),
    FOREIGN KEY (workspace_id, rule_id) REFERENCES monitoring_rules(workspace_id, id) ON DELETE CASCADE
);

ALTER TABLE monitoring_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE monitoring_rule_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring_rule_revisions FORCE ROW LEVEL SECURITY;

CREATE POLICY monitoring_rule_catalog_scope ON monitoring_rules FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);
CREATE POLICY monitoring_revision_catalog_scope ON monitoring_rule_revisions FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);

GRANT SELECT, INSERT ON monitoring_rules, monitoring_rule_revisions TO nexora_store_catalog;
GRANT UPDATE (brand_id, product_id, kind, platform, term, active, revision, archived_at) ON monitoring_rules TO nexora_store_catalog;

CREATE FUNCTION record_monitoring_rule_revision() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    INSERT INTO monitoring_rule_revisions (workspace_id, rule_id, revision, snapshot)
    VALUES (NEW.workspace_id, NEW.id, NEW.revision, to_jsonb(NEW));
    RETURN NEW;
END
$$;
CREATE TRIGGER monitoring_rule_revision
    AFTER INSERT OR UPDATE ON monitoring_rules
    FOR EACH ROW EXECUTE FUNCTION record_monitoring_rule_revision();

CREATE FUNCTION archive_product_monitoring_rules() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    UPDATE monitoring_rules SET active = false, archived_at = NEW.archived_at, revision = revision + 1
    WHERE workspace_id = NEW.workspace_id AND product_id = NEW.id AND archived_at IS NULL;
    RETURN NEW;
END
$$;
CREATE TRIGGER archive_product_monitoring_rules AFTER UPDATE OF archived_at ON catalog_products
    FOR EACH ROW WHEN (OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL)
    EXECUTE FUNCTION archive_product_monitoring_rules();
