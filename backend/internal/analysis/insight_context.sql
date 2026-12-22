WITH allowed AS (
    SELECT a.workspace_id,a.id,a.from_date,a.through_date,a.scope,a.timezone,a.dataset_mode,a.model_version,
           a.inputs->>'voice_version' AS voice_version,a.inputs->>'intelligence_version' AS intelligence_version
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed'
      AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), catalog AS (
    SELECT c.kind,c.product_id,c.name,c.category,c.revision,c.default_peer_id
    FROM allowed a JOIN analysis_benchmark_catalog c ON c.workspace_id=a.workspace_id AND c.run_id=a.id
), evidence_products AS (
    SELECT DISTINCT ON (e.product_id) e.product_id,e.product_name AS name
    FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    WHERE a.scope='business' AND e.product_id IS NOT NULL AND e.product_name IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM catalog c WHERE c.kind='own' AND c.product_id=e.product_id)
    ORDER BY e.product_id,e.id
), products AS (
    SELECT product_id,name,category,revision,default_peer_id FROM catalog WHERE kind='own'
    UNION ALL SELECT product_id,name,NULL,NULL,NULL FROM evidence_products
), stores AS (
    SELECT DISTINCT ON (e.store_id) e.store_id,e.store_name AS name,e.platform
    FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    WHERE e.kind='review' AND e.store_id IS NOT NULL
    ORDER BY e.store_id,e.id
)
SELECT jsonb_build_object(
    'run',to_jsonb(a)-'workspace_id',
    'products',coalesce((SELECT jsonb_agg(to_jsonb(products) ORDER BY name,product_id) FROM products),'[]'),
    'competitors',coalesce((SELECT jsonb_agg(to_jsonb(c)-'kind'-'default_peer_id' ORDER BY name,product_id) FROM catalog c WHERE c.kind='peer'),'[]'),
    'stores',coalesce((SELECT jsonb_agg(to_jsonb(stores) ORDER BY name,store_id) FROM stores),'[]')
) FROM allowed a
