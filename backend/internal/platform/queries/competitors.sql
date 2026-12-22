-- name: ListCatalogCompetitors :many
SELECT id, name, kind FROM catalog_competitors WHERE workspace_id = $1 ORDER BY name, id;

-- name: InsertCatalogCompetitor :one
INSERT INTO catalog_competitors (workspace_id, id, name, kind)
VALUES ($1, $2, $3, $4)
ON CONFLICT (workspace_id, id) DO NOTHING
RETURNING id, name, kind;

-- name: GetCatalogCompetitor :one
SELECT id, name, kind FROM catalog_competitors WHERE workspace_id = $1 AND id = $2;

-- name: ListCatalogCompetitorProducts :many
SELECT id, competitor_id, name, category, revision, archived_at
FROM catalog_competitor_products WHERE workspace_id = $1 AND archived_at IS NULL ORDER BY name, id;

-- name: GetCatalogCompetitorProduct :one
SELECT id, competitor_id, name, category, revision, archived_at
FROM catalog_competitor_products WHERE workspace_id = $1 AND id = $2;

-- name: InsertCatalogCompetitorProduct :one
INSERT INTO catalog_competitor_products (workspace_id, id, competitor_id, name, category)
SELECT c.workspace_id, sqlc.arg(id), c.id, sqlc.arg(name), sqlc.arg(category)
FROM catalog_competitors c WHERE c.workspace_id = sqlc.arg(workspace_id) AND c.id = sqlc.arg(competitor_id)
ON CONFLICT (workspace_id, id) DO NOTHING
RETURNING id, competitor_id, name, category, revision, archived_at;

-- name: ArchiveCatalogCompetitorProduct :execrows
UPDATE catalog_competitor_products SET archived_at = now(), revision = revision + 1
WHERE workspace_id = $1 AND competitor_id = $2 AND id = $3 AND archived_at IS NULL AND revision = sqlc.arg(expected_revision);

-- name: GetCatalogProductComparison :one
SELECT competitor_product_id, competitor_product_revision, revision FROM catalog_product_comparisons
WHERE workspace_id = $1 AND product_id = $2;

-- name: LockActiveCompetitorProduct :one
SELECT revision FROM catalog_competitor_products
WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
FOR SHARE;

-- name: SaveCatalogProductComparison :one
INSERT INTO catalog_product_comparisons (workspace_id, product_id, competitor_product_id, competitor_product_revision)
SELECT sqlc.arg(workspace_id), sqlc.arg(product_id), sqlc.arg(competitor_product_id), sqlc.arg(competitor_product_revision)
WHERE sqlc.arg(expected_revision)::bigint = 0 OR EXISTS (
    SELECT 1 FROM catalog_product_comparisons c
    WHERE c.workspace_id = sqlc.arg(workspace_id) AND c.product_id = sqlc.arg(product_id)
)
ON CONFLICT (workspace_id, product_id) DO UPDATE
SET competitor_product_id = excluded.competitor_product_id,
    competitor_product_revision = excluded.competitor_product_revision,
    revision = catalog_product_comparisons.revision + 1
WHERE catalog_product_comparisons.revision = sqlc.arg(expected_revision)
RETURNING competitor_product_id, competitor_product_revision, revision;
