WITH run AS (
    SELECT workspace_id,id,scope FROM analysis_runs WHERE workspace_id=$1 AND id=$2
)
INSERT INTO analysis_benchmark_catalog
    (workspace_id,run_id,kind,product_id,name,category,revision,brand_name,default_peer_id,default_status)
SELECT a.workspace_id,a.id,'own',p.id,p.name,p.category,p.revision,b.name,c.competitor_product_id,
       CASE WHEN c.competitor_product_id IS NULL THEN 'not_configured'
            WHEN peer.archived_at IS NOT NULL THEN 'archived' ELSE 'active' END
FROM run a
JOIN catalog_products p ON p.workspace_id=a.workspace_id AND p.archived_at IS NULL
JOIN catalog_brands b ON b.workspace_id=p.workspace_id AND b.id=p.brand_id
LEFT JOIN catalog_product_comparisons c ON a.scope<>'business' AND c.workspace_id=p.workspace_id AND c.product_id=p.id
LEFT JOIN catalog_competitor_products peer ON peer.workspace_id=c.workspace_id AND peer.id=c.competitor_product_id
UNION ALL
SELECT a.workspace_id,a.id,'peer',p.id,p.name,p.category,p.revision,c.name,NULL::uuid,NULL::text
FROM run a
JOIN catalog_competitor_products p ON p.workspace_id=a.workspace_id AND p.archived_at IS NULL
JOIN catalog_competitors c ON c.workspace_id=p.workspace_id AND c.id=p.competitor_id
WHERE a.scope IN ('market','combined')
