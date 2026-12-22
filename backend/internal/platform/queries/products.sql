-- name: ListCatalogBrands :many
SELECT id, name FROM catalog_brands WHERE workspace_id = $1 ORDER BY name, id;

-- name: InsertCatalogBrand :one
INSERT INTO catalog_brands (workspace_id, id, name)
VALUES ($1, $2, $3)
ON CONFLICT (workspace_id, id) DO NOTHING
RETURNING id, name;

-- name: GetCatalogBrand :one
SELECT id, name FROM catalog_brands WHERE workspace_id = $1 AND id = $2;

-- name: ListCatalogProducts :many
SELECT id, brand_id, name, category, aliases, revision FROM catalog_products
WHERE workspace_id = $1 AND archived_at IS NULL ORDER BY name, id;

-- name: GetCatalogProduct :one
SELECT id, brand_id, name, category, aliases, revision FROM catalog_products
WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL;

-- name: InsertCatalogProduct :one
INSERT INTO catalog_products (workspace_id, brand_id, id, name, category, aliases)
SELECT b.workspace_id, b.id, sqlc.arg(id), sqlc.arg(name), sqlc.arg(category), sqlc.arg(aliases)
FROM catalog_brands b WHERE b.workspace_id = sqlc.arg(workspace_id) AND b.id = sqlc.arg(brand_id)
ON CONFLICT (workspace_id, id) DO NOTHING
RETURNING id, brand_id, name, category, aliases, revision;

-- name: UpdateCatalogProduct :one
UPDATE catalog_products
SET name = sqlc.arg(name), category = sqlc.arg(category), aliases = sqlc.arg(aliases), revision = revision + 1
WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL AND revision = sqlc.arg(expected_revision)
RETURNING id, brand_id, name, category, aliases, revision;

-- name: ArchiveCatalogProduct :execrows
UPDATE catalog_products SET archived_at = now(), revision = revision + 1
WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL AND revision = sqlc.arg(expected_revision);
