CREATE TABLE catalog_brands (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    PRIMARY KEY (workspace_id, id)
);
CREATE UNIQUE INDEX catalog_brands_name_unique ON catalog_brands (workspace_id, lower(name));

CREATE TABLE catalog_products (
    workspace_id uuid NOT NULL,
    brand_id uuid NOT NULL,
    id uuid NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    category text NOT NULL CHECK (btrim(category) <> ''),
    aliases text[] NOT NULL DEFAULT '{}',
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    archived_at timestamptz,
    PRIMARY KEY (workspace_id, id),
    FOREIGN KEY (workspace_id, brand_id) REFERENCES catalog_brands(workspace_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX catalog_products_active_name_unique
    ON catalog_products (workspace_id, brand_id, lower(name))
    WHERE archived_at IS NULL;

CREATE TABLE catalog_product_revisions (
    workspace_id uuid NOT NULL,
    product_id uuid NOT NULL,
    revision bigint NOT NULL,
    name text NOT NULL,
    category text NOT NULL,
    aliases text[] NOT NULL,
    archived_at timestamptz,
    PRIMARY KEY (workspace_id, product_id, revision),
    FOREIGN KEY (workspace_id, product_id) REFERENCES catalog_products(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE catalog_variants (
    workspace_id uuid NOT NULL,
    product_id uuid NOT NULL,
    id uuid NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    PRIMARY KEY (workspace_id, product_id, id),
    FOREIGN KEY (workspace_id, product_id) REFERENCES catalog_products(workspace_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX catalog_variants_name_unique ON catalog_variants (workspace_id, product_id, lower(name));

ALTER TABLE catalog_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_brands FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_products FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog_product_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_product_revisions FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_variants FORCE ROW LEVEL SECURITY;

CREATE POLICY brand_catalog_scope ON catalog_brands FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);
CREATE POLICY product_catalog_scope ON catalog_products FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);
CREATE POLICY product_revision_catalog_scope ON catalog_product_revisions FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);
CREATE POLICY variant_catalog_scope ON catalog_variants FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);

GRANT SELECT, INSERT ON catalog_brands, catalog_products, catalog_product_revisions, catalog_variants TO nexora_store_catalog;
GRANT UPDATE (name, category, aliases, revision, archived_at) ON catalog_products TO nexora_store_catalog;

CREATE FUNCTION record_catalog_product_revision() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    INSERT INTO catalog_product_revisions (workspace_id, product_id, revision, name, category, aliases, archived_at)
    VALUES (NEW.workspace_id, NEW.id, NEW.revision, NEW.name, NEW.category, NEW.aliases, NEW.archived_at);
    RETURN NEW;
END
$$;

CREATE TRIGGER catalog_product_revision
    AFTER INSERT OR UPDATE ON catalog_products
    FOR EACH ROW EXECUTE FUNCTION record_catalog_product_revision();
