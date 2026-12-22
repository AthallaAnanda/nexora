-- name: ListCatalogStores :many
SELECT id, name, platform, status, revision
FROM store_connections
WHERE workspace_id = $1 AND status <> 'archived'
ORDER BY name, id;

-- name: GetCatalogStore :one
SELECT id, name, platform, status, revision
FROM store_connections
WHERE workspace_id = $1 AND id = $2 AND status <> 'archived';

-- name: InsertCatalogStore :one
INSERT INTO store_connections (workspace_id, id, name, platform)
VALUES ($1, $2, $3, $4)
ON CONFLICT (workspace_id, id) DO NOTHING
RETURNING id, name, platform, status, revision;

-- name: UpdateCatalogStore :one
UPDATE store_connections
SET name = coalesce(sqlc.narg(name), name),
    platform = coalesce(sqlc.narg(platform), platform),
    status = coalesce(sqlc.narg(status), status),
    revision = revision + 1
WHERE workspace_id = sqlc.arg(workspace_id) AND id = sqlc.arg(id)
  AND status <> 'archived' AND revision = sqlc.arg(expected_revision)
RETURNING id, name, platform, status, revision;
