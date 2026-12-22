WITH allowed AS MATERIALIZED (
    SELECT a.workspace_id,a.id,a.inputs->>'opportunity_catalog_version' AS version
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND a.scope IN ('market','combined')
      AND ($3::uuid IS NULL OR EXISTS (
          SELECT 1 FROM analysis_benchmark_catalog c WHERE c.workspace_id=a.workspace_id AND c.run_id=a.id
            AND c.kind='own' AND c.product_id=$3))
      AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), stores AS MATERIALIZED (
    SELECT s.store_id,s.store_name,s.platform,s.synced_at,s AS snapshot,analysis_opportunity_store_status(s) AS status
    FROM allowed a JOIN analysis_opportunity_stores s ON s.workspace_id=a.workspace_id AND s.run_id=a.id
), mapped AS MATERIALIZED (
    SELECT l.*,s.store_name,s.platform,analysis_opportunity_verified(l,s.snapshot,s.status) AS verified
    FROM allowed a
    JOIN analysis_opportunity_listings l ON l.workspace_id=a.workspace_id AND l.run_id=a.id AND l.product_id=$3
    JOIN stores s ON s.store_id=l.store_id
    WHERE s.status IN ('manual','ready')
), listings AS (
    SELECT l.listing_id,l.sku,l.listing_revision,l.variant_name,l.variant_revision,l.listing_reference,l.packaging,l.source_revision,
           l.store_name,l.platform,
           analysis_opportunity_package_match(l.packaging,$4::text::numeric) AS match
    FROM mapped l WHERE l.verified
), coverage AS (
    SELECT (SELECT count(*) FROM stores) AS total,
           EXISTS (SELECT 1 FROM stores WHERE status NOT IN ('manual','ready')) AS incomplete,
           EXISTS (SELECT 1 FROM mapped WHERE NOT verified) AS unverified
), events AS (
    SELECT e.id,e.action,e.reason,e.effort,e.created_at
    FROM allowed a JOIN analysis_opportunity_events e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    WHERE e.product_id=$3 AND e.amount_ml=$4::text::numeric
      AND (e.action='confirm_catalog' OR e.filters=$5::jsonb)
    ORDER BY e.created_at DESC,e.id DESC LIMIT 20
), monitored AS (
    SELECT DISTINCT ON (e.product_id,e.amount_ml,e.filters)
        e.id,e.product_id,c.name AS product_name,e.amount_ml::text AS amount_ml,e.filters,e.action,e.reason,e.created_at
    FROM allowed a JOIN analysis_opportunity_events e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    JOIN analysis_benchmark_catalog c ON c.workspace_id=a.workspace_id AND c.run_id=a.id AND c.kind='own' AND c.product_id=e.product_id
    WHERE e.action IN ('monitor','resume_review')
    ORDER BY e.product_id,e.amount_ml,e.filters,e.created_at DESC,e.id DESC
), states AS (
    SELECT a.version,$3::uuid IS NOT NULL AND $4<>'0' AND c.total>0 AND NOT c.incomplete AND NOT c.unverified AS can_confirm,
           CASE WHEN a.version IS NOT NULL AND $3::uuid IS NOT NULL AND $4<>'0' THEN analysis_opportunity_status(
               c.total,c.incomplete,c.unverified,
               EXISTS (SELECT 1 FROM listings WHERE match='exact'),
               EXISTS (SELECT 1 FROM listings WHERE match='check'),
               EXISTS (SELECT 1 FROM analysis_opportunity_events e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id
                   AND e.product_id=$3 AND e.amount_ml=$4::text::numeric AND e.action='confirm_catalog')
           ) END AS status
    FROM allowed a CROSS JOIN coverage c
)
SELECT jsonb_build_object(
    'version',s.version,'status',s.status,'can_confirm',s.can_confirm,
    'unverified_listings',(SELECT unverified FROM coverage),
    'stores',coalesce((SELECT jsonb_agg(to_jsonb(stores)-'snapshot' ORDER BY store_name,store_id) FROM stores),'[]'),
    'listings',coalesce((SELECT jsonb_agg(to_jsonb(listings) ORDER BY store_name,sku) FROM listings WHERE match<>'different'),'[]'),
    'events',coalesce((SELECT jsonb_agg(to_jsonb(events) ORDER BY created_at DESC,id DESC) FROM events),'[]'),
    'monitor_list',coalesce((SELECT jsonb_agg(to_jsonb(monitored)-'action' ORDER BY created_at DESC,id DESC)
                             FROM monitored WHERE action='monitor'),'[]')
)
FROM states s
