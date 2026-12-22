-- name: ListCatalogVariants :many
SELECT id, name, packaging, revision FROM catalog_variants
WHERE workspace_id = $1 AND product_id = $2 ORDER BY name, id;

-- name: GetCatalogVariant :one
SELECT id, name, packaging, revision FROM catalog_variants
WHERE workspace_id = $1 AND product_id = $2 AND id = $3;

-- name: InsertCatalogVariant :one
INSERT INTO catalog_variants (workspace_id, product_id, id, name, packaging)
SELECT p.workspace_id, p.id, sqlc.arg(id), sqlc.arg(name), sqlc.narg(packaging)::jsonb
FROM catalog_products p WHERE p.workspace_id = sqlc.arg(workspace_id) AND p.id = sqlc.arg(product_id) AND p.archived_at IS NULL
ON CONFLICT (workspace_id, product_id, id) DO NOTHING
RETURNING id, name, packaging, revision;

-- name: UpdateCatalogVariant :one
UPDATE catalog_variants
SET name = sqlc.arg(name), packaging = sqlc.narg(packaging), revision = revision + 1
WHERE workspace_id = sqlc.arg(workspace_id) AND product_id = sqlc.arg(product_id) AND id = sqlc.arg(id)
  AND revision = sqlc.arg(expected_revision)
RETURNING id, name, packaging, revision;

-- name: GetVariantComparisonPair :many
SELECT id, name, packaging, revision FROM catalog_variants
WHERE workspace_id = sqlc.arg(workspace_id) AND product_id = sqlc.arg(product_id)
  AND id IN (sqlc.arg(left_id), sqlc.arg(right_id))
ORDER BY CASE WHEN id = sqlc.arg(left_id) THEN 0 ELSE 1 END;
