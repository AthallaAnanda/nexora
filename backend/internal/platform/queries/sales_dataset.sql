-- name: LockSalesDataset :exec
SELECT pg_advisory_xact_lock(hashtextextended('sales-dataset:' || sqlc.arg(workspace_id)::uuid::text, 0));

-- name: LockSalesImportForConfirmation :one
SELECT i.status
FROM sales_imports i
JOIN sales_csv_sources g ON g.workspace_id = i.workspace_id AND g.store_id = i.store_id AND g.revision = i.source_revision
JOIN store_connections s ON s.workspace_id = i.workspace_id AND s.id = i.store_id
WHERE i.workspace_id = $1 AND i.id = $2 AND g.active AND s.status = 'active'
  AND EXISTS (
      SELECT 1 FROM workspace_memberships m
      WHERE m.workspace_id = i.workspace_id AND m.user_id = current_setting('nexora.user_id')::uuid
  )
FOR UPDATE OF i FOR SHARE OF g;

-- name: GetSalesImportConfirmation :one
SELECT revision, import_id, dataset_mode, confirmed_at, added_rows, updated_rows, duplicate_rows, rejected_rows, unmapped_rows
FROM sales_dataset_revisions WHERE workspace_id = $1 AND import_id = $2;

-- name: CompareSalesImport :one
WITH batch AS MATERIALIZED (
    SELECT i.workspace_id, i.store_id, i.source_revision, i.id, i.validation_report, w.dataset_mode
    FROM sales_imports i JOIN workspaces w ON w.id = i.workspace_id
    WHERE i.workspace_id = sqlc.arg(workspace_id) AND i.id = sqlc.arg(import_id) AND i.status = 'preview_ready'
), compared AS MATERIALIZED (
    SELECT to_jsonb(row_data)::jsonb AS row_json, previous.dataset_revision IS NULL AS is_new,
           ROW(row_data.business_date, row_data.sku, row_data.units_sold, row_data.listing_id, row_data.listing_revision)
           IS DISTINCT FROM
           ROW(previous.business_date, previous.sku, previous.units_sold, previous.listing_id, previous.listing_revision) AS changed
    FROM batch b
    CROSS JOIN LATERAL jsonb_to_recordset(b.validation_report -> 'rows') AS row_data(
        line integer, source_row_id text, business_date date, sku text, units_sold integer, listing_id uuid, listing_revision bigint
    )
    LEFT JOIN LATERAL (
        SELECT r.dataset_revision, r.business_date, r.sku, r.units_sold, r.listing_id, r.listing_revision
        FROM sales_row_revisions r
        JOIN sales_dataset_revisions d ON d.workspace_id = r.workspace_id AND d.revision = r.dataset_revision
        WHERE r.workspace_id = b.workspace_id AND r.store_id = b.store_id AND r.source_revision = b.source_revision
            AND r.source_row_id = row_data.source_row_id AND d.dataset_mode = b.dataset_mode
        ORDER BY r.dataset_revision DESC
        LIMIT 1
    ) previous ON true
)
SELECT count(*) FILTER (WHERE is_new)::integer AS added_rows,
       count(*) FILTER (WHERE NOT is_new AND changed)::integer AS updated_rows,
       count(*) FILTER (WHERE NOT is_new AND NOT changed)::integer AS duplicate_rows,
       coalesce(jsonb_agg(row_json) FILTER (WHERE changed), '[]'::jsonb)::jsonb AS changed_rows
FROM compared;

-- name: CreateSalesDatasetRevision :one
INSERT INTO sales_dataset_revisions (
    workspace_id, store_id, source_revision, import_id, dataset_mode, confirmed_by,
    added_rows, updated_rows, duplicate_rows, rejected_rows, unmapped_rows
)
SELECT i.workspace_id, i.store_id, i.source_revision, i.id, w.dataset_mode, current_setting('nexora.user_id')::uuid,
       sqlc.arg(added_rows), sqlc.arg(updated_rows), sqlc.arg(duplicate_rows),
       (i.validation_report ->> 'rejected_rows')::integer, (i.validation_report ->> 'unmapped_rows')::integer
FROM sales_imports i JOIN workspaces w ON w.id = i.workspace_id
WHERE i.workspace_id = sqlc.arg(workspace_id) AND i.id = sqlc.arg(import_id) AND i.status = 'preview_ready'
RETURNING revision, import_id, dataset_mode, confirmed_at, added_rows, updated_rows, duplicate_rows, rejected_rows, unmapped_rows;

-- name: InsertSalesRowRevisions :exec
INSERT INTO sales_row_revisions (
    workspace_id, store_id, source_revision, source_row_id, dataset_revision,
    source_line, business_date, sku, units_sold, listing_id, listing_revision
)
SELECT d.workspace_id, d.store_id, d.source_revision, r.source_row_id, d.revision,
       r.line, r.business_date, r.sku, r.units_sold, r.listing_id, r.listing_revision
FROM sales_dataset_revisions d
CROSS JOIN LATERAL jsonb_to_recordset(sqlc.arg(changed_rows)::jsonb) AS r(
    line integer, source_row_id text, business_date date, sku text, units_sold integer, listing_id uuid, listing_revision bigint
)
WHERE d.workspace_id = sqlc.arg(workspace_id) AND d.revision = sqlc.arg(revision);

-- name: MarkSalesImportConfirmed :execrows
UPDATE sales_imports SET status = 'confirmed'
WHERE workspace_id = $1 AND id = $2 AND status = 'preview_ready';

-- name: GetSalesDatasetSnapshot :one
WITH anchor AS MATERIALIZED (
    SELECT d.workspace_id, d.revision, d.dataset_mode FROM sales_dataset_revisions d
    WHERE d.workspace_id = $1 AND d.revision = $2
), latest AS (
    SELECT DISTINCT ON (r.store_id, r.source_row_id)
           r.store_id, r.source_row_id, r.business_date, r.units_sold, r.listing_id
    FROM anchor a
    JOIN sales_dataset_revisions d ON d.workspace_id = a.workspace_id AND d.revision <= a.revision AND d.dataset_mode = a.dataset_mode
    JOIN sales_row_revisions r ON r.workspace_id = d.workspace_id AND r.dataset_revision = d.revision
    ORDER BY r.store_id, r.source_row_id, r.dataset_revision DESC
), stores AS (
    SELECT store_id, count(*) AS sales_rows, sum(units_sold) AS units_sold,
           count(*) FILTER (WHERE listing_id IS NULL) AS unmapped_rows,
           min(business_date) AS first_business_date, max(business_date) AS last_business_date
    FROM latest GROUP BY store_id
)
SELECT revision, dataset_mode,
       coalesce((SELECT jsonb_agg(to_jsonb(stores) ORDER BY store_id) FROM stores), '[]'::jsonb)::jsonb AS stores
FROM anchor;
