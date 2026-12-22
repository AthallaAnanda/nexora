WITH allowed AS MATERIALIZED (
    SELECT a.workspace_id,a.id,a.from_date,a.through_date,a.timezone,a.dataset_mode,a.scope,
           a.inputs->>'intelligence_version' AS rule_version,
           (a.inputs->>'discovery_store_count')::integer AS store_count
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND a.scope IN ('market','combined')
      AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), catalog AS (
    SELECT c.product_id,c.name,c.category
    FROM allowed a JOIN analysis_benchmark_catalog c ON c.workspace_id=a.workspace_id AND c.run_id=a.id
    WHERE c.kind='own'
), current_sample AS MATERIALIZED (
    SELECT e.id,e.kind,e.platform,e.intelligence_labels,e.body,e.matched_rules,e.thread_reference
    FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    WHERE a.rule_version IS NOT NULL AND e.happened_on BETWEEN a.from_date AND a.through_date
      AND ($3='' OR e.product_id::text=$3)
      AND ((e.kind='mention' AND ($4='' OR e.platform=$4))
           OR (e.kind='review' AND a.scope='combined' AND $3<>'' AND ($8='' OR e.platform=$8)))
), mentions AS MATERIALIZED (
    SELECT * FROM current_sample e WHERE e.kind='mention'
      AND ($5='' OR e.matched_rules @> jsonb_build_array(jsonb_build_object('id',$5::text)))
      AND ($6='' OR e.platform<>$7 OR e.thread_reference IS DISTINCT FROM $6)
), rules AS (
    SELECT DISTINCT item->>'id' AS id,item->>'term' AS term,m.platform
    FROM current_sample m CROSS JOIN LATERAL jsonb_array_elements(m.matched_rules) item
    WHERE m.kind='mention' AND item->>'id' IS NOT NULL AND item->>'term' IS NOT NULL
), audience AS (
    SELECT count(*) AS total,
           count(*) FILTER (WHERE intelligence_labels && ARRAY['need-trial','need-travel','need-budget','need-gift']) AS labeled,
           count(*) FILTER (WHERE intelligence_labels && ARRAY['need-overlap']) AS overlap,
           count(*) FILTER (WHERE intelligence_labels && ARRAY['demand-mini']) AS mini
    FROM mentions
), segments AS (
    SELECT label.id,count(m.id) AS count,min(m.id) AS example_id
    FROM (VALUES ('need-trial'),('need-travel'),('need-budget'),('need-gift')) label(id)
    LEFT JOIN mentions m ON label.id=ANY(m.intelligence_labels)
    GROUP BY label.id
), review AS (
    SELECT count(*) AS total,
           count(*) FILTER (WHERE intelligence_labels && ARRAY['size-rated']) AS classified,
           count(*) FILTER (WHERE intelligence_labels && ARRAY['size-positive']) AS positive,
           count(*) FILTER (WHERE intelligence_labels && ARRAY['size-negative']) AS negative,
           count(*) FILTER (WHERE intelligence_labels && ARRAY['size-neutral']) AS neutral,
           count(*) FILTER (WHERE intelligence_labels && ARRAY['size-conflict']) AS conflicting
    FROM current_sample WHERE kind='review'
), coverage AS (
    SELECT 'mention' AS kind,platform,count(*) AS total FROM mentions GROUP BY platform
    UNION ALL
    SELECT 'review',platform,count(*) FROM current_sample WHERE kind='review' GROUP BY platform
)
SELECT jsonb_build_object(
    'run',to_jsonb(a)-'workspace_id'-'rule_version'-'store_count',
    'rule_version',a.rule_version,
    'catalog_connected',CASE WHEN a.store_count IS NOT NULL THEN a.store_count>0 END,
    'product_options',coalesce((SELECT jsonb_agg(to_jsonb(catalog) ORDER BY name,product_id) FROM catalog),'[]'),
    'rules',coalesce((SELECT jsonb_agg(to_jsonb(rules) ORDER BY platform,term,id) FROM rules),'[]'),
    'mentions',to_jsonb(audience),
    'segments',(SELECT jsonb_agg(jsonb_build_object('id',s.id,'count',s.count,'quote',left(e.body,280))
                                ORDER BY s.count DESC,s.id)
                FROM segments s LEFT JOIN mentions e ON e.id=s.example_id),
    'reviews',CASE WHEN a.scope='combined' AND $3<>'' THEN to_jsonb(review) END,
    'coverage',coalesce((SELECT jsonb_agg(to_jsonb(coverage) ORDER BY kind,platform) FROM coverage),'[]')
)
FROM allowed a CROSS JOIN audience CROSS JOIN review
