WITH input AS (
    SELECT e.*, e.happened_on < a.from_date AS previous
    FROM analysis_evidence e JOIN analysis_runs a ON a.workspace_id=e.workspace_id AND a.id=e.run_id
    WHERE e.workspace_id=$1 AND e.run_id=$2 AND a.execution=$3
), comparable AS (
    SELECT count(*)>0 AND bool_and(had_previous AND has_current) AS available
    FROM (
        SELECT bool_or(previous) AS had_previous, bool_or(NOT previous) AS has_current
        FROM input WHERE kind='mention' GROUP BY platform,source_key,source_generation
    ) coverage
), stats AS (
    SELECT coalesce(sum(units) FILTER (WHERE NOT previous),0) AS units,
           count(*) FILTER (WHERE kind='sale' AND NOT previous) AS sales_rows,
           count(*) FILTER (WHERE kind='sale' AND product_id IS NULL AND NOT previous) AS unmapped_rows,
           count(*) FILTER (WHERE kind='review' AND NOT previous) AS reviews,
           count(rating) FILTER (WHERE NOT previous) AS rated_reviews,
           round(avg(rating) FILTER (WHERE NOT previous),1) AS average_rating,
           count(*) FILTER (WHERE kind='mention' AND NOT previous) AS mentions,
           count(*) FILTER (WHERE kind='mention' AND previous) AS previous_mentions,
           count(*) FILTER (WHERE kind='mention' AND NOT previous AND body ~* '\mtutup\M.{0,40}\mbocor\M') AS cap_leak_mentions,
           count(*) FILTER (WHERE kind='mention' AND previous AND body ~* '\mtutup\M.{0,40}\mbocor\M') AS previous_cap_leak_mentions,
           (SELECT available FROM comparable) AS comparison_available,
           count(*) AS evidence_count
    FROM input
), by_store AS (
    SELECT store_id AS id, max(store_name) AS name, max(platform) AS platform, coalesce(sum(units),0) AS units,
           count(*) FILTER (WHERE kind='sale') AS sales_rows,
           count(*) FILTER (WHERE kind='sale' AND product_id IS NULL) AS unmapped_rows,
           count(*) FILTER (WHERE kind='review') AS reviews, round(avg(rating),1) AS average_rating
    FROM input WHERE store_id IS NOT NULL AND NOT previous GROUP BY store_id
), by_product AS (
    SELECT product_id AS id, max(product_name) AS name, coalesce(sum(units),0) AS units,
           count(*) FILTER (WHERE kind='review') AS reviews,
           round(avg(rating),1) AS average_rating,
           count(*) FILTER (WHERE kind='mention') AS mentions
    FROM input WHERE product_id IS NOT NULL AND NOT previous GROUP BY product_id
), by_day AS (
    SELECT happened_on AS day, coalesce(sum(units),0) AS units,
           count(*) FILTER (WHERE kind='mention') AS mentions,
           count(*) FILTER (WHERE kind='review') AS reviews
    FROM input WHERE NOT previous GROUP BY happened_on
), voice_samples AS (
    SELECT product_id, count(*) FILTER (WHERE kind='mention') AS mentions,
           count(*) FILTER (WHERE kind='review') AS reviews
    FROM input
    WHERE NOT previous AND kind IN ('mention','review') AND body ~ '[^[:space:]]'
    GROUP BY product_id
), voice_themes AS (
    SELECT product_id, max(product_name) AS product_name, aspect,
           count(*) FILTER (WHERE kind='mention') AS mentions,
           count(*) FILTER (WHERE kind='review') AS reviews
    FROM input CROSS JOIN LATERAL unnest(voice_aspects) AS cue(aspect)
    WHERE NOT previous
    GROUP BY product_id, aspect
), by_platform AS (
    SELECT platform, count(*) AS records FROM input WHERE NOT previous GROUP BY platform
)
UPDATE analysis_runs a SET status='completed', completed_at=now(),failure_code=NULL,result=jsonb_build_object(
    'totals',to_jsonb(stats),
    'voice',CASE WHEN a.inputs ? 'voice_version' THEN jsonb_build_object(
        'version',a.inputs->>'voice_version',
        'samples',coalesce((SELECT jsonb_agg(to_jsonb(voice_samples) ORDER BY product_id) FROM voice_samples),'[]'),
        'themes',coalesce((SELECT jsonb_agg(to_jsonb(voice_themes) ORDER BY mentions+reviews DESC, aspect, product_id) FROM voice_themes),'[]')
    ) END,
    'stores',coalesce((SELECT jsonb_agg(to_jsonb(by_store) ORDER BY units DESC, id) FROM by_store),'[]'),
    'products',coalesce((SELECT jsonb_agg(to_jsonb(by_product) ORDER BY units DESC, id) FROM by_product),'[]'),
    'daily',coalesce((SELECT jsonb_agg(to_jsonb(by_day) ORDER BY day) FROM by_day),'[]'),
    'coverage',coalesce((SELECT jsonb_agg(to_jsonb(by_platform) ORDER BY platform) FROM by_platform),'[]')
) FROM stats
WHERE a.workspace_id=$1 AND a.id=$2 AND a.execution=$3 AND a.status='running'
AND EXISTS (SELECT FROM workspace_memberships m WHERE m.workspace_id=a.workspace_id AND m.user_id=coalesce(a.execution_actor_id,a.actor_id)
    AND m.revoked_at IS NULL AND m.role IN ('owner','editor'))
AND stats.evidence_count=(a.inputs->>'evidence_count')::bigint
