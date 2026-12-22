-- name: GetSalesImportMappingInput :one
SELECT i.store_id, i.source_revision, i.status, i.validation_report
FROM sales_imports i
JOIN sales_csv_sources g ON g.workspace_id = i.workspace_id AND g.store_id = i.store_id AND g.revision = i.source_revision
JOIN store_connections s ON s.workspace_id = i.workspace_id AND s.id = i.store_id
WHERE i.workspace_id = $1 AND i.id = $2 AND g.active AND s.status = 'active';

-- name: ListSalesSKUCorrections :many
SELECT revision, listing_id, import_id, corrected_by, corrected_at
FROM sales_sku_corrections
WHERE workspace_id = $1 AND store_id = $2 AND source_revision = $3 AND sku = $4
ORDER BY revision DESC
LIMIT 20;

-- name: GetSalesSKUCorrectionTarget :one
SELECT listing_id
FROM sales_sku_corrections
WHERE workspace_id = $1 AND store_id = $2 AND source_revision = $3 AND sku = $4 AND revision = $5;

-- name: CheckSalesSKUCorrectionTarget :one
SELECT id FROM catalog_listings
WHERE workspace_id = $1 AND store_id = $2 AND id = $3 AND archived_at IS NULL;

-- name: InsertSalesSKUCorrection :exec
INSERT INTO sales_sku_corrections (
    workspace_id, store_id, source_revision, sku, revision, listing_id, import_id, corrected_by
)
VALUES ($1, $2, $3, $4, $5, $6, $7, current_setting('nexora.user_id')::uuid);

-- name: UpdateSalesPreviewMappings :execrows
UPDATE sales_imports
SET validation_report = sqlc.arg(report)::jsonb
WHERE workspace_id = sqlc.arg(workspace_id) AND id = sqlc.arg(id) AND status = 'preview_ready';
