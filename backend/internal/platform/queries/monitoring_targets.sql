-- name: ListMonitoringCompetitorTargets :many
SELECT t.rule_id, t.competitor_id, t.competitor_product_id, c.name AS competitor_name,
       coalesce(p.name, '') AS product_name, (p.archived_at IS NULL)::boolean AS available
FROM monitoring_competitor_targets t
JOIN monitoring_rules r ON r.workspace_id = t.workspace_id AND r.id = t.rule_id
JOIN catalog_competitors c ON c.workspace_id = t.workspace_id AND c.id = t.competitor_id
LEFT JOIN catalog_competitor_products p ON p.workspace_id = t.workspace_id AND p.id = t.competitor_product_id
WHERE t.workspace_id = $1 AND r.archived_at IS NULL
ORDER BY c.name, p.name NULLS FIRST, t.competitor_id, t.competitor_product_id;

-- name: LockMonitoringRuleRevision :one
SELECT revision FROM monitoring_rules
WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
FOR UPDATE;

-- name: ClearMonitoringCompetitorTargets :exec
DELETE FROM monitoring_competitor_targets WHERE workspace_id = $1 AND rule_id = $2;

-- name: InsertMonitoringCompetitorTarget :exec
INSERT INTO monitoring_competitor_targets (workspace_id, rule_id, competitor_id, competitor_product_id)
VALUES ($1, $2, $3, $4);

-- name: AdvanceMonitoringRuleRevision :one
UPDATE monitoring_rules SET revision = revision + 1
WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL RETURNING revision;
