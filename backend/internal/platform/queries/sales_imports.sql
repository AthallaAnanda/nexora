-- name: SaveSalesCSVSource :one
INSERT INTO sales_csv_sources (workspace_id, store_id, authorized_by, active)
SELECT s.workspace_id, s.id, current_setting('nexora.user_id')::uuid, sqlc.arg(active)
FROM store_connections s WHERE s.workspace_id = sqlc.arg(workspace_id) AND s.id = sqlc.arg(store_id) AND s.status <> 'archived'
ON CONFLICT (workspace_id, store_id) DO UPDATE
SET authorized_by = CASE WHEN sales_csv_sources.active <> excluded.active THEN excluded.authorized_by ELSE sales_csv_sources.authorized_by END,
    active = excluded.active,
    revision = CASE WHEN sales_csv_sources.active <> excluded.active THEN sales_csv_sources.revision + 1 ELSE sales_csv_sources.revision END,
    updated_at = CASE WHEN sales_csv_sources.active <> excluded.active THEN now() ELSE sales_csv_sources.updated_at END
RETURNING store_id, active, revision;

-- name: PrepareSalesImport :one
INSERT INTO sales_imports (workspace_id, store_id, source_revision, platform, timezone, from_date, through_date, sha256, byte_size, created_by)
SELECT g.workspace_id, g.store_id, g.revision, s.platform, w.timezone,
       sqlc.arg(from_date), sqlc.arg(through_date), sqlc.arg(sha256), sqlc.arg(byte_size), current_setting('nexora.user_id')::uuid
FROM sales_csv_sources g
JOIN workspaces w ON w.id = g.workspace_id
JOIN store_connections s ON s.workspace_id = g.workspace_id AND s.id = g.store_id
WHERE g.workspace_id = sqlc.arg(workspace_id) AND g.store_id = sqlc.arg(store_id) AND g.active AND s.status = 'active'
FOR SHARE OF g
ON CONFLICT (workspace_id, store_id, source_revision, sha256) DO NOTHING
RETURNING id, store_id, source_revision, platform, timezone, from_date, through_date, sha256, byte_size, status;

-- name: FindSalesImportForChecksum :one
SELECT i.id, i.store_id, i.source_revision, i.platform, i.timezone, i.from_date, i.through_date, i.sha256, i.byte_size, i.status
FROM sales_imports i
JOIN sales_csv_sources g ON g.workspace_id = i.workspace_id AND g.store_id = i.store_id AND g.revision = i.source_revision
JOIN store_connections s ON s.workspace_id = i.workspace_id AND s.id = i.store_id
WHERE i.workspace_id = sqlc.arg(workspace_id) AND i.store_id = sqlc.arg(store_id) AND i.sha256 = sqlc.arg(sha256)
  AND g.active AND s.status = 'active';

-- name: GetSalesImport :one
SELECT i.id, i.store_id, i.source_revision, i.platform, i.timezone, i.from_date, i.through_date, i.sha256, i.byte_size, i.status
FROM sales_imports i
JOIN sales_csv_sources g ON g.workspace_id = i.workspace_id AND g.store_id = i.store_id AND g.revision = i.source_revision
JOIN store_connections s ON s.workspace_id = i.workspace_id AND s.id = i.store_id
WHERE i.workspace_id = $1 AND i.id = $2 AND g.active AND s.status = 'active';

-- name: QueueSalesImport :one
UPDATE sales_imports i
SET status = 'queued', validation_id = gen_random_uuid(), validation_report = NULL
FROM sales_csv_sources g, store_connections s
WHERE i.workspace_id = sqlc.arg(workspace_id) AND i.id = sqlc.arg(id) AND i.status = 'awaiting_upload'
  AND g.workspace_id = i.workspace_id AND g.store_id = i.store_id AND g.revision = i.source_revision AND g.active
  AND s.workspace_id = i.workspace_id AND s.id = i.store_id AND s.status = 'active'
RETURNING i.validation_id, current_setting('nexora.user_id')::uuid AS actor_id;

-- name: GetSalesValidationInput :one
SELECT i.store_id, i.source_revision, i.from_date, i.through_date, i.sha256, i.byte_size,
       (s.status = 'active') AS store_active,
       EXISTS (SELECT 1 FROM workspace_memberships m
               WHERE m.workspace_id = i.workspace_id AND m.user_id = sqlc.arg(actor_id)) AS actor_allowed
FROM sales_imports i
JOIN sales_csv_sources g ON g.workspace_id = i.workspace_id AND g.store_id = i.store_id AND g.revision = i.source_revision
JOIN store_connections s ON s.workspace_id = i.workspace_id AND s.id = i.store_id
WHERE i.workspace_id = sqlc.arg(workspace_id) AND i.id = sqlc.arg(id) AND i.validation_id = sqlc.arg(validation_id)
  AND i.status = 'queued' AND g.active;

-- name: GetSalesValidationReport :one
SELECT i.status, (i.validation_report - 'rows'::text)::jsonb AS report
FROM sales_imports i
JOIN sales_csv_sources g ON g.workspace_id = i.workspace_id AND g.store_id = i.store_id AND g.revision = i.source_revision
JOIN store_connections s ON s.workspace_id = i.workspace_id AND s.id = i.store_id
WHERE i.workspace_id = $1 AND i.id = $2 AND g.active AND s.status = 'active';

-- name: FindSalesValidationListings :many
WITH requested AS (
    SELECT DISTINCT unnest(sqlc.arg(skus)::text[])::text AS sku
)
SELECT r.sku, l.id, l.revision
FROM requested r
LEFT JOIN LATERAL (
    SELECT c.listing_id
    FROM sales_sku_corrections c
    WHERE c.workspace_id = sqlc.arg(workspace_id) AND c.store_id = sqlc.arg(store_id)
        AND c.source_revision = sqlc.arg(source_revision) AND c.sku = r.sku
    ORDER BY c.revision DESC LIMIT 1
) correction ON true
JOIN catalog_listings l ON l.workspace_id = sqlc.arg(workspace_id) AND l.store_id = sqlc.arg(store_id)
    AND l.archived_at IS NULL
    AND l.id = coalesce(correction.listing_id, (
        SELECT normal.id FROM catalog_listings normal
        WHERE correction.listing_id IS NULL AND normal.workspace_id = sqlc.arg(workspace_id)
            AND normal.store_id = sqlc.arg(store_id) AND normal.archived_at IS NULL AND normal.sku = r.sku
    ));

-- name: SaveSalesValidationResult :exec
WITH authorized_source AS MATERIALIZED (
    SELECT g.workspace_id, g.store_id, g.revision, (s.status = 'active') AS store_active
    FROM sales_csv_sources g
    JOIN store_connections s ON s.workspace_id = g.workspace_id AND s.id = g.store_id
    JOIN sales_imports i ON i.workspace_id = g.workspace_id AND i.store_id = g.store_id AND i.source_revision = g.revision
    WHERE i.workspace_id = sqlc.arg(workspace_id) AND i.id = sqlc.arg(id) AND g.active
    FOR SHARE OF g
), actor AS (
    SELECT EXISTS (SELECT 1 FROM workspace_memberships
                  WHERE workspace_id = sqlc.arg(workspace_id) AND user_id = sqlc.arg(actor_id)) AS allowed
)
UPDATE sales_imports i
SET status = CASE WHEN actor.allowed AND g.store_active THEN sqlc.arg(status)::text ELSE 'awaiting_upload' END,
    validation_report = CASE WHEN actor.allowed AND g.store_active THEN sqlc.arg(report)::jsonb ELSE NULL END
FROM authorized_source g, actor
WHERE i.workspace_id = g.workspace_id AND i.store_id = g.store_id AND i.source_revision = g.revision
  AND i.id = sqlc.arg(id) AND i.validation_id = sqlc.arg(validation_id) AND i.status = 'queued';

-- name: GetSalesCSVSource :one
SELECT s.id AS store_id, coalesce(g.active, false)::boolean AS active, coalesce(g.revision, 0)::bigint AS revision
FROM store_connections s
LEFT JOIN sales_csv_sources g ON g.workspace_id = s.workspace_id AND g.store_id = s.id
WHERE s.workspace_id = $1 AND s.id = $2 AND s.status <> 'archived';

-- name: ListSalesImports :many
SELECT i.id, i.store_id, i.source_revision, i.platform, i.timezone, i.from_date, i.through_date, i.sha256, i.byte_size, i.status
FROM sales_imports i
JOIN sales_csv_sources g ON g.workspace_id = i.workspace_id AND g.store_id = i.store_id AND g.revision = i.source_revision
JOIN store_connections s ON s.workspace_id = i.workspace_id AND s.id = i.store_id
WHERE i.workspace_id = $1 AND g.active AND s.status = 'active'
ORDER BY i.created_at DESC, i.id DESC
LIMIT 30;
