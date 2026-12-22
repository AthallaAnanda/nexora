INSERT INTO analysis_opportunity_listings (workspace_id,run_id,store_id,listing_id,product_id,variant_name,variant_revision,
    sku,listing_revision,listing_reference,packaging,source_revision)
SELECT s.workspace_id,s.run_id,s.store_id,l.id,l.product_id,v.name,v.revision,l.sku,l.revision,
       l.external_listing_id,v.packaging,r.revision
FROM analysis_opportunity_stores s
JOIN catalog_listings l ON l.workspace_id=s.workspace_id AND l.store_id=s.store_id AND l.archived_at IS NULL
JOIN catalog_variants v ON v.workspace_id=l.workspace_id AND v.product_id=l.product_id AND v.id=l.variant_id
JOIN analysis_benchmark_catalog c ON c.workspace_id=s.workspace_id AND c.run_id=s.run_id
  AND c.kind='own' AND c.product_id=l.product_id
LEFT JOIN source_records r ON s.status='ready' AND r.workspace_id=s.workspace_id AND r.profile=s.profile
  AND r.generation=s.generation AND r.stream='catalog' AND r.source_id=l.external_listing_id
  AND analysis_catalog_has_sku(r.payload,l.sku)
WHERE s.workspace_id=$1 AND s.run_id=$2 AND s.status IN ('manual','ready')
