WITH allowed AS MATERIALIZED (
    SELECT a.id,a.workspace_id,a.from_date,a.through_date,a.timezone,a.dataset_mode,a.scope
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND a.scope IN ('business','combined')
      AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), records AS MATERIALIZED (
    SELECT e.store_id,e.store_name,e.platform,e.product_id,e.product_name,e.kind,e.units,e.rating
    FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    WHERE e.kind IN ('sale','review') AND e.store_id IS NOT NULL AND e.happened_on BETWEEN a.from_date AND a.through_date
), stores AS (
    SELECT store_id AS id,coalesce(max(store_name),store_id::text) AS name,max(platform) AS platform FROM records GROUP BY store_id
), products AS (
    SELECT product_id AS id,coalesce(max(product_name),product_id::text) AS name FROM records WHERE product_id IS NOT NULL GROUP BY product_id
), metrics AS (
    SELECT store_id,sum(units) FILTER (WHERE kind='sale') AS units,
        round(avg(rating) FILTER (WHERE kind='review' AND rating BETWEEN 1 AND 5),1) AS average_rating,
        count(*) FILTER (WHERE kind='review') AS reviews,
        count(*) FILTER (WHERE kind='review' AND rating BETWEEN 1 AND 5) AS rated_reviews,
        count(*) FILTER (WHERE kind='review' AND rating IN (4,5)) AS positive,
        count(*) FILTER (WHERE kind='review' AND rating=3) AS neutral,
        count(*) FILTER (WHERE kind='review' AND rating IN (1,2)) AS negative
    FROM records WHERE ($3::uuid IS NULL OR product_id=$3) AND ($4::uuid IS NULL OR store_id=$4)
    GROUP BY store_id
), rows AS (
    SELECT s.*,m.units,m.average_rating,m.reviews,m.rated_reviews,m.positive,m.neutral,m.negative
    FROM metrics m JOIN stores s ON s.id=m.store_id
)
SELECT jsonb_build_object(
    'run',to_jsonb(a)-'workspace_id',
    'valid_filters',($3 IS NULL OR EXISTS (SELECT 1 FROM products WHERE id=$3)) AND
                    ($4 IS NULL OR EXISTS (SELECT 1 FROM stores WHERE id=$4)),
    'products',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.name,p.id) FROM products p),'[]'),
    'stores',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.name,s.id) FROM stores s),'[]'),
    'rows',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.name,r.id) FROM rows r),'[]')
) FROM allowed a
