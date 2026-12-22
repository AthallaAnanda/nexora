WITH allowed AS MATERIALIZED (
    SELECT a.workspace_id,a.id,a.from_date,a.through_date,a.timezone
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND a.scope IN ('market','combined')
      AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), events AS MATERIALIZED (
    SELECT e.* FROM allowed a JOIN analysis_opportunity_events e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
), candidate_keys AS (
    SELECT DISTINCT ON (product_id,amount_ml,filters) id,product_id,amount_ml,filters
    FROM events WHERE action IN ('save_candidate','monitor','resume_review')
    ORDER BY product_id,amount_ml,filters,created_at,id
), stores AS MATERIALIZED (
    SELECT s.store_id,s AS snapshot,analysis_opportunity_store_status(s) AS status
    FROM allowed a JOIN analysis_opportunity_stores s ON s.workspace_id=a.workspace_id AND s.run_id=a.id
), coverage AS (
    SELECT count(*) AS stores,coalesce(bool_or(status NOT IN ('manual','ready')),false) AS incomplete FROM stores
), mappings AS MATERIALIZED (
    SELECT l.product_id,l.packaging,analysis_opportunity_verified(l,s.snapshot,s.status) AS verified
    FROM allowed a JOIN analysis_opportunity_listings l ON l.workspace_id=a.workspace_id AND l.run_id=a.id
    JOIN stores s ON s.store_id=l.store_id AND s.status IN ('manual','ready')
    WHERE l.product_id IN (SELECT product_id FROM candidate_keys)
), candidates AS (
    SELECT k.id,k.product_id,c.name AS product_name,k.amount_ml::text AS amount_ml,k.filters,
           estimate.effort,estimate.reason AS effort_reason,coalesce(monitor.action='monitor',false) AS monitored,
           CASE WHEN monitor.action='monitor' THEN monitor.reason END AS monitor_reason,
           CASE WHEN priority.action='prioritize' THEN priority.created_at END AS override_at,
           CASE WHEN priority.action='prioritize' THEN priority.reason END AS override_reason,
           stats.sample_count,stats.demand_count,stats.independent_sources,stats.latest_evidence_at,stats.concentrated,
           analysis_opportunity_status(coverage.stores,coverage.incomplete,matching.unverified,matching.exact,matching.ambiguous,
               EXISTS (SELECT 1 FROM events e WHERE e.product_id=k.product_id AND e.amount_ml=k.amount_ml AND e.action='confirm_catalog')
           ) AS status
    FROM allowed a CROSS JOIN coverage CROSS JOIN candidate_keys k
    JOIN analysis_benchmark_catalog c ON c.workspace_id=a.workspace_id AND c.run_id=a.id AND c.kind='own' AND c.product_id=k.product_id
    LEFT JOIN LATERAL (
        SELECT e.effort,e.reason FROM events e WHERE (e.product_id,e.amount_ml,e.filters)=(k.product_id,k.amount_ml,k.filters)
          AND e.action='save_candidate' ORDER BY e.created_at DESC,e.id DESC LIMIT 1
    ) estimate ON true
    LEFT JOIN LATERAL (
        SELECT e.action,e.reason FROM events e WHERE (e.product_id,e.amount_ml,e.filters)=(k.product_id,k.amount_ml,k.filters)
          AND e.action IN ('monitor','resume_review') ORDER BY e.created_at DESC,e.id DESC LIMIT 1
    ) monitor ON true
    LEFT JOIN LATERAL (
        SELECT e.action,e.created_at,e.reason FROM events e WHERE (e.product_id,e.amount_ml,e.filters)=(k.product_id,k.amount_ml,k.filters)
          AND e.action IN ('prioritize','restore_priority') ORDER BY e.created_at DESC,e.id DESC LIMIT 1
    ) priority ON true
    CROSS JOIN LATERAL (
        SELECT coalesce(bool_or(NOT m.verified),false) AS unverified,
               coalesce(bool_or(m.verified AND analysis_opportunity_package_match(m.packaging,k.amount_ml)='exact'),false) AS exact,
               coalesce(bool_or(m.verified AND analysis_opportunity_package_match(m.packaging,k.amount_ml)='check'),false) AS ambiguous
        FROM mappings m WHERE m.product_id=k.product_id
    ) matching
    CROSS JOIN LATERAL (
        WITH sample AS MATERIALIZED (
            SELECT e.platform,e.source_key,e.source_generation,e.reference,e.thread_reference,e.intelligence_labels,
                   coalesce(e.published_at,e.happened_on::timestamp AT TIME ZONE a.timezone) AS observed_at
            FROM analysis_evidence e
            WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id AND e.kind='mention' AND e.product_id=k.product_id
              AND e.happened_on BETWEEN a.from_date AND a.through_date
              AND (NOT k.filters ? 'platform' OR e.platform=k.filters->>'platform')
              AND (NOT k.filters ? 'rule' OR e.matched_rules @> jsonb_build_array(jsonb_build_object('id',k.filters->>'rule')))
              AND (NOT k.filters ? 'exclude_thread' OR e.platform<>k.filters->>'exclude_thread_platform'
                   OR e.thread_reference IS DISTINCT FROM k.filters->>'exclude_thread')
        ), supporting AS MATERIALIZED (
            SELECT * FROM sample WHERE intelligence_labels @> ARRAY['demand-mini']
        ), independent_threads AS (
            SELECT DISTINCT ON (platform,coalesce('t:'||thread_reference,'r:'||reference))
                   platform,source_key,source_generation
            FROM supporting
            ORDER BY platform,coalesce('t:'||thread_reference,'r:'||reference),source_key,source_generation
        )
        SELECT (SELECT count(*) FROM sample) AS sample_count,
               count(*) AS demand_count,
               (SELECT count(DISTINCT (platform,source_key,source_generation)) FROM independent_threads) AS independent_sources,
               max(observed_at) AS latest_evidence_at,
               count(*)>1 AND count(thread_reference)=count(*) AND count(DISTINCT (platform,thread_reference))=1 AS concentrated
        FROM supporting
    ) stats
), ranked AS (
    SELECT c.*,
           CASE WHEN c.monitored OR c.concentrated OR c.demand_count=0 OR c.status NOT IN ('sku-matched','complete-no-match')
                THEN 'monitor' ELSE 'ready' END AS bucket,
           row_number() OVER (ORDER BY c.override_at DESC NULLS LAST,c.independent_sources DESC,(c.status='sku-matched') DESC,
               CASE c.effort WHEN 'low' THEN 1 WHEN 'medium' THEN 2 WHEN 'high' THEN 3 ELSE 4 END,
               c.latest_evidence_at DESC NULLS LAST,c.product_name,c.product_id,c.amount_ml::numeric,c.filters,c.id) AS sort_order
    FROM candidates c
)
SELECT jsonb_build_object('items',coalesce((
    SELECT jsonb_agg(to_jsonb(ranked)-'sort_order'-'override_at' ORDER BY sort_order) FROM ranked
),'[]')) FROM allowed
