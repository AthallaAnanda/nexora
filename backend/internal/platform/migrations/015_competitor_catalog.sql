CREATE TABLE catalog_competitors (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    kind text NOT NULL CHECK (kind IN ('brand', 'store')),
    PRIMARY KEY (workspace_id, id)
);
CREATE UNIQUE INDEX catalog_competitors_name_unique ON catalog_competitors (workspace_id, kind, lower(name));

CREATE TABLE catalog_competitor_products (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL,
    competitor_id uuid NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    category text NOT NULL CHECK (btrim(category) <> ''),
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    archived_at timestamptz,
    PRIMARY KEY (workspace_id, id),
    FOREIGN KEY (workspace_id, competitor_id) REFERENCES catalog_competitors(workspace_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX catalog_competitor_products_name_unique ON catalog_competitor_products
    (workspace_id, competitor_id, lower(name)) WHERE archived_at IS NULL;

CREATE TABLE catalog_product_comparisons (
    workspace_id uuid NOT NULL,
    product_id uuid NOT NULL,
    competitor_product_id uuid NOT NULL,
    competitor_product_revision bigint NOT NULL,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    PRIMARY KEY (workspace_id, product_id),
    FOREIGN KEY (workspace_id, product_id) REFERENCES catalog_products(workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, competitor_product_id) REFERENCES catalog_competitor_products(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE catalog_comparison_revisions (
    workspace_id uuid NOT NULL,
    product_id uuid NOT NULL,
    revision bigint NOT NULL,
    competitor_product_id uuid NOT NULL,
    competitor_product_revision bigint NOT NULL,
    PRIMARY KEY (workspace_id, product_id, revision),
    FOREIGN KEY (workspace_id, product_id) REFERENCES catalog_product_comparisons(workspace_id, product_id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, competitor_product_id) REFERENCES catalog_competitor_products(workspace_id, id) ON DELETE CASCADE
);

ALTER TABLE catalog_competitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_competitors FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog_competitor_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_competitor_products FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog_product_comparisons ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_product_comparisons FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog_comparison_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_comparison_revisions FORCE ROW LEVEL SECURITY;

CREATE POLICY competitor_catalog_scope ON catalog_competitors FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);
CREATE POLICY competitor_product_catalog_scope ON catalog_competitor_products FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);
CREATE POLICY product_comparison_catalog_scope ON catalog_product_comparisons FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);
CREATE POLICY comparison_revision_catalog_scope ON catalog_comparison_revisions FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);

GRANT SELECT, INSERT ON catalog_competitors, catalog_competitor_products, catalog_product_comparisons,
    catalog_comparison_revisions TO nexora_store_catalog;
GRANT UPDATE (archived_at, revision) ON catalog_competitor_products TO nexora_store_catalog;
GRANT UPDATE (competitor_product_id, competitor_product_revision, revision) ON catalog_product_comparisons TO nexora_store_catalog;

CREATE FUNCTION record_catalog_comparison_revision() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    INSERT INTO catalog_comparison_revisions (workspace_id, product_id, revision, competitor_product_id, competitor_product_revision)
    VALUES (NEW.workspace_id, NEW.product_id, NEW.revision, NEW.competitor_product_id, NEW.competitor_product_revision);
    RETURN NEW;
END
$$;
CREATE TRIGGER catalog_comparison_revision AFTER INSERT OR UPDATE ON catalog_product_comparisons
    FOR EACH ROW EXECUTE FUNCTION record_catalog_comparison_revision();
