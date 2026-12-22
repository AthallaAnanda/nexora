-- name: ListMonitoringRules :many
SELECT id, brand_id, product_id, kind, platform, term, active, revision
FROM monitoring_rules
WHERE workspace_id = $1 AND archived_at IS NULL
ORDER BY kind, term, platform, id;

-- name: GetMonitoringRule :one
SELECT id, brand_id, product_id, kind, platform, term, active, revision
FROM monitoring_rules
WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL;

-- name: LockMonitoringProduct :one
SELECT true AS available FROM catalog_products
WHERE workspace_id = $1 AND brand_id = $2 AND id = $3 AND archived_at IS NULL
FOR SHARE;

-- name: InsertMonitoringRule :one
INSERT INTO monitoring_rules (workspace_id, id, brand_id, product_id, kind, platform, term, active)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
ON CONFLICT (workspace_id, id) DO NOTHING
RETURNING id, brand_id, product_id, kind, platform, term, active, revision;

-- name: UpdateMonitoringRule :one
UPDATE monitoring_rules
SET brand_id = sqlc.arg(brand_id), product_id = sqlc.narg(product_id), kind = sqlc.arg(kind),
    platform = sqlc.arg(platform), term = sqlc.arg(term), active = sqlc.arg(active), revision = revision + 1
WHERE workspace_id = $1 AND id = $2 AND revision = sqlc.arg(expected_revision) AND archived_at IS NULL
RETURNING id, brand_id, product_id, kind, platform, term, active, revision;

-- name: ArchiveMonitoringRule :execrows
UPDATE monitoring_rules SET active = false, archived_at = now(), revision = revision + 1
WHERE workspace_id = $1 AND id = $2 AND revision = sqlc.arg(expected_revision) AND archived_at IS NULL;
