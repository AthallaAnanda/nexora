WITH allowed AS (
    SELECT a.workspace_id,a.id,a.from_date,a.through_date,a.timezone,a.dataset_mode,a.scope
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND a.scope IN ('market','combined')
      AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), catalog AS (
    SELECT c.*
    FROM allowed a JOIN analysis_benchmark_catalog c ON c.workspace_id=a.workspace_id AND c.run_id=a.id
), own AS (
    SELECT * FROM catalog WHERE kind='own' AND product_id=$3
), peer AS (
    SELECT p.*
    FROM own o JOIN catalog p ON p.kind='peer' AND p.product_id=coalesce($4::uuid,o.default_peer_id)
), listing_evidence AS (
    SELECT o.kind,o.observed_at,o.id,o.evidence || jsonb_build_object(
        'id',o.id,'observed_at',o.observed_at,'observed_date',l.observed_date) AS evidence
    FROM allowed a JOIN analysis_benchmark_listings l ON l.workspace_id=a.workspace_id AND l.run_id=a.id
    JOIN benchmark_listing_observations o ON o.workspace_id=l.workspace_id AND o.id=l.observation_id
    WHERE (o.kind='own' AND o.product_id=(SELECT product_id FROM own))
       OR (o.kind='peer' AND o.product_id=(SELECT product_id FROM peer))
), sample AS MATERIALIZED (
    SELECT CASE WHEN e.benchmark_competitor_product_id IS NOT NULL THEN 'peer' ELSE 'own' END AS side,
           e.platform,e.source_key,e.source_generation,e.voice_aspects,
           coalesce(e.voice_aspects && ARRAY['texture-praise','price-motivation'],false) AS positive,
           coalesce(e.voice_aspects && ARRAY['packaging-leak','avoid-purchase'],false) AS negative
    FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    WHERE e.kind='mention' AND e.happened_on BETWEEN a.from_date AND a.through_date
      AND ($5='' OR e.platform=$5) AND (
          (e.product_id=(SELECT product_id FROM own) AND NOT e.benchmark_has_competitor_target)
          OR e.benchmark_competitor_product_id=(SELECT product_id FROM peer)
      )
), coverage AS (
    SELECT platform,source_key,source_generation,bool_or(side='own') AS has_own,bool_or(side='peer') AS has_peer
    FROM sample GROUP BY platform,source_key,source_generation
), shared AS (
    SELECT count(*) FILTER (WHERE has_own) AS own_sources,
           count(*) FILTER (WHERE has_peer) AS peer_sources,
           count(*) FILTER (WHERE has_own AND has_peer) AS shared_sources
    FROM coverage
), platforms AS (
    SELECT side,platform,count(*) AS mentions,count(DISTINCT (source_key,source_generation)) AS sources
    FROM sample GROUP BY side,platform
), themes AS (
    SELECT side,aspect,count(*) AS mentions
    FROM sample CROSS JOIN LATERAL unnest(voice_aspects) a(aspect)
    GROUP BY side,aspect
), summary AS (
    SELECT side,jsonb_build_object(
        'mentions',count(*),
        'positive',count(*) FILTER (WHERE positive AND NOT negative),
        'negative',count(*) FILTER (WHERE negative AND NOT positive),
        'mixed',count(*) FILTER (WHERE positive AND negative),
        'unclassified',count(*) FILTER (WHERE NOT positive AND NOT negative),
        'coverage',coalesce((SELECT jsonb_agg(to_jsonb(p)-'side' ORDER BY p.platform) FROM platforms p WHERE p.side=s.side),'[]'),
        'themes',coalesce((SELECT jsonb_agg(to_jsonb(t)-'side' ORDER BY t.mentions DESC,t.aspect) FROM themes t WHERE t.side=s.side),'[]')
    ) AS metrics
    FROM sample s GROUP BY side
)
SELECT jsonb_build_object(
    'run',to_jsonb(a)-'workspace_id',
    'own',(SELECT to_jsonb(o)-'workspace_id'-'run_id'-'kind' FROM own o),
    'peer',(SELECT to_jsonb(p)-'workspace_id'-'run_id'-'kind'-'default_peer_id'-'default_status' FROM peer p),
    'peer_options',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.product_id,'name',p.name,'brand_name',p.brand_name,
        'category',p.category,'revision',p.revision) ORDER BY p.brand_name,p.name,p.product_id) FROM catalog p WHERE p.kind='peer'),'[]'),
    'own_metrics',(SELECT metrics FROM summary WHERE side='own'),
    'peer_metrics',(SELECT metrics FROM summary WHERE side='peer'),
    'own_listings',coalesce((SELECT jsonb_agg(evidence ORDER BY observed_at DESC,id) FROM listing_evidence WHERE kind='own'),'[]'),
    'peer_listings',coalesce((SELECT jsonb_agg(evidence ORDER BY observed_at DESC,id) FROM listing_evidence WHERE kind='peer'),'[]'),
    'own_sources',shared.own_sources,'peer_sources',shared.peer_sources,'shared_sources',shared.shared_sources,
    'category_match',coalesce((SELECT lower(o.category)=lower(p.category) FROM own o CROSS JOIN peer p),false),
    'comparable',shared.shared_sources>0 AND shared.own_sources=shared.shared_sources AND shared.peer_sources=shared.shared_sources
        AND coalesce((SELECT lower(o.category)=lower(p.category) FROM own o CROSS JOIN peer p),false)
)
FROM allowed a CROSS JOIN shared
