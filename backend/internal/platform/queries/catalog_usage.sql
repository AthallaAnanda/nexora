-- name: ListCatalogLimits :many
SELECT unit, coalesce(capacity,0)::bigint AS capacity FROM effective_workspace_catalog_limits WHERE workspace_id = $1 ORDER BY unit;

-- name: ListCatalogUsage :many
WITH usage(unit, used) AS (
    SELECT 'brands', count(*) FROM catalog_brands WHERE workspace_id = sqlc.arg(workspace_id)
    UNION ALL
    SELECT 'products', count(*) FROM catalog_products WHERE workspace_id = sqlc.arg(workspace_id) AND archived_at IS NULL
    UNION ALL
    SELECT 'stores', count(*) FROM store_connections WHERE workspace_id = sqlc.arg(workspace_id) AND status = 'active'
    UNION ALL
    SELECT 'monitoring_terms', count(DISTINCT (kind, term)) FROM monitoring_rules
        WHERE workspace_id = sqlc.arg(workspace_id) AND active AND archived_at IS NULL AND kind IN ('keyword', 'hashtag')
    UNION ALL
    SELECT 'social_accounts', count(DISTINCT (platform, term)) FROM monitoring_rules
        WHERE workspace_id = sqlc.arg(workspace_id) AND active AND archived_at IS NULL AND kind = 'account'
    UNION ALL
    SELECT 'competitors', count(*) FROM catalog_competitors WHERE workspace_id = sqlc.arg(workspace_id)
    UNION ALL
    SELECT 'competitor_products', count(*) FROM catalog_competitor_products
        WHERE workspace_id = sqlc.arg(workspace_id) AND archived_at IS NULL
)
SELECT usage.unit::text, usage.used::bigint, limits.capacity
FROM usage LEFT JOIN effective_workspace_catalog_limits limits ON limits.workspace_id = sqlc.arg(workspace_id) AND limits.unit = usage.unit
ORDER BY usage.unit;
