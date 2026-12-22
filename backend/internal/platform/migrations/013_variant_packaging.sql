ALTER TABLE catalog_variants
    ADD COLUMN packaging jsonb CHECK (jsonb_typeof(packaging) = 'object'),
    ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0);

CREATE TABLE catalog_variant_revisions (
    workspace_id uuid NOT NULL,
    product_id uuid NOT NULL,
    variant_id uuid NOT NULL,
    revision bigint NOT NULL,
    name text NOT NULL,
    packaging jsonb,
    PRIMARY KEY (workspace_id, product_id, variant_id, revision),
    FOREIGN KEY (workspace_id, product_id, variant_id)
        REFERENCES catalog_variants(workspace_id, product_id, id) ON DELETE CASCADE
);

ALTER TABLE catalog_variant_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_variant_revisions FORCE ROW LEVEL SECURITY;

CREATE POLICY variant_revision_catalog_scope ON catalog_variant_revisions FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);

GRANT SELECT, INSERT ON catalog_variant_revisions TO nexora_store_catalog;
GRANT UPDATE (name, packaging, revision) ON catalog_variants TO nexora_store_catalog;

CREATE FUNCTION record_catalog_variant_revision() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        INSERT INTO catalog_variant_revisions (workspace_id, product_id, variant_id, revision, name, packaging)
        VALUES (OLD.workspace_id, OLD.product_id, OLD.id, OLD.revision, OLD.name, OLD.packaging)
        ON CONFLICT DO NOTHING;
    END IF;
    INSERT INTO catalog_variant_revisions (workspace_id, product_id, variant_id, revision, name, packaging)
    VALUES (NEW.workspace_id, NEW.product_id, NEW.id, NEW.revision, NEW.name, NEW.packaging);
    RETURN NEW;
END
$$;

CREATE TRIGGER catalog_variant_revision
    AFTER INSERT OR UPDATE ON catalog_variants
    FOR EACH ROW EXECUTE FUNCTION record_catalog_variant_revision();
