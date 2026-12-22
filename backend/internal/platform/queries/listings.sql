-- name: ListCatalogListings :many
SELECT id, store_id, variant_id, sku, external_listing_id, revision
FROM catalog_listings
WHERE workspace_id = $1 AND product_id = $2 AND archived_at IS NULL
ORDER BY sku, store_id, id;

-- name: GetCatalogListing :one
SELECT id, store_id, variant_id, sku, external_listing_id, revision
FROM catalog_listings
WHERE workspace_id = $1 AND product_id = $2 AND id = $3 AND archived_at IS NULL;

-- name: LockListingTargets :one
SELECT true AS available
FROM catalog_products p
JOIN catalog_variants v ON v.workspace_id = p.workspace_id AND v.product_id = p.id
JOIN store_connections s ON s.workspace_id = p.workspace_id
WHERE p.workspace_id = sqlc.arg(workspace_id) AND p.id = sqlc.arg(product_id)
  AND p.archived_at IS NULL AND v.id = sqlc.arg(variant_id)
  AND s.id = sqlc.arg(store_id) AND s.status <> 'archived'
FOR SHARE OF p, s;

-- name: InsertCatalogListing :one
INSERT INTO catalog_listings (workspace_id, id, product_id, store_id, variant_id, sku, external_listing_id)
VALUES ($1, $2, $3, $4, $5, $6, $7)
ON CONFLICT (workspace_id, id) DO NOTHING
RETURNING id, store_id, variant_id, sku, external_listing_id, revision;

-- name: UpdateCatalogListing :one
UPDATE catalog_listings
SET store_id = sqlc.arg(store_id), variant_id = sqlc.arg(variant_id), sku = sqlc.arg(sku),
    external_listing_id = sqlc.narg(external_listing_id), revision = revision + 1
WHERE workspace_id = sqlc.arg(workspace_id) AND product_id = sqlc.arg(product_id)
  AND id = sqlc.arg(id) AND revision = sqlc.arg(expected_revision) AND archived_at IS NULL
RETURNING id, store_id, variant_id, sku, external_listing_id, revision;

-- name: ArchiveCatalogListing :execrows
UPDATE catalog_listings SET archived_at = now(), revision = revision + 1
WHERE workspace_id = $1 AND product_id = $2 AND id = $3 AND revision = sqlc.arg(expected_revision) AND archived_at IS NULL;
