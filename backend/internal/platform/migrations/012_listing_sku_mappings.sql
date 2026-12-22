CREATE TABLE catalog_listings (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL,
    product_id uuid NOT NULL,
    store_id uuid NOT NULL,
    variant_id uuid NOT NULL,
    sku text NOT NULL CHECK (btrim(sku) <> ''),
    external_listing_id text,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    archived_at timestamptz,
    PRIMARY KEY (workspace_id, id),
    FOREIGN KEY (workspace_id, store_id) REFERENCES store_connections(workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, product_id, variant_id) REFERENCES catalog_variants(workspace_id, product_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX catalog_listings_active_sku_unique
    ON catalog_listings (workspace_id, store_id, sku) WHERE archived_at IS NULL;
CREATE INDEX catalog_listings_product_idx ON catalog_listings (workspace_id, product_id);

CREATE TABLE catalog_listing_revisions (
    workspace_id uuid NOT NULL,
    listing_id uuid NOT NULL,
    revision bigint NOT NULL,
    product_id uuid NOT NULL,
    store_id uuid NOT NULL,
    variant_id uuid NOT NULL,
    sku text NOT NULL,
    external_listing_id text,
    archived_at timestamptz,
    PRIMARY KEY (workspace_id, listing_id, revision),
    FOREIGN KEY (workspace_id, listing_id) REFERENCES catalog_listings(workspace_id, id) ON DELETE CASCADE
);

ALTER TABLE catalog_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_listings FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog_listing_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_listing_revisions FORCE ROW LEVEL SECURITY;

CREATE POLICY listing_catalog_scope ON catalog_listings FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);
CREATE POLICY listing_revision_catalog_scope ON catalog_listing_revisions FOR ALL TO nexora_store_catalog
    USING (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid)
    WITH CHECK (workspace_id = nullif(current_setting('nexora.catalog_workspace_id', true), '')::uuid);

GRANT SELECT, INSERT ON catalog_listings, catalog_listing_revisions TO nexora_store_catalog;
GRANT UPDATE (store_id, variant_id, sku, external_listing_id, revision, archived_at) ON catalog_listings TO nexora_store_catalog;

CREATE FUNCTION record_catalog_listing_revision() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    INSERT INTO catalog_listing_revisions (
        workspace_id, listing_id, revision, product_id, store_id, variant_id, sku, external_listing_id, archived_at
    ) VALUES (
        NEW.workspace_id, NEW.id, NEW.revision, NEW.product_id, NEW.store_id, NEW.variant_id, NEW.sku, NEW.external_listing_id, NEW.archived_at
    );
    RETURN NEW;
END
$$;
CREATE TRIGGER catalog_listing_revision
    AFTER INSERT OR UPDATE ON catalog_listings
    FOR EACH ROW EXECUTE FUNCTION record_catalog_listing_revision();

CREATE FUNCTION archive_product_listings() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    UPDATE catalog_listings SET archived_at = NEW.archived_at, revision = revision + 1
    WHERE workspace_id = NEW.workspace_id AND product_id = NEW.id AND archived_at IS NULL;
    RETURN NEW;
END
$$;
CREATE TRIGGER archive_product_listings AFTER UPDATE OF archived_at ON catalog_products
    FOR EACH ROW WHEN (OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL)
    EXECUTE FUNCTION archive_product_listings();

CREATE FUNCTION archive_store_listings() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    UPDATE catalog_listings SET archived_at = now(), revision = revision + 1
    WHERE workspace_id = NEW.workspace_id AND store_id = NEW.id AND archived_at IS NULL;
    RETURN NEW;
END
$$;
CREATE TRIGGER archive_store_listings AFTER UPDATE OF status ON store_connections
    FOR EACH ROW WHEN (OLD.status <> 'archived' AND NEW.status = 'archived')
    EXECUTE FUNCTION archive_store_listings();
