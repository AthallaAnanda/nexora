WITH completed AS (
    SELECT a.workspace_id,a.id
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed'
      AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), page AS (
    SELECT c.*
    FROM completed a JOIN analysis_listing_checks c ON c.workspace_id=a.workspace_id AND c.run_id=a.id
    WHERE ($3::uuid IS NULL OR c.product_id=$3) AND c.id>$4::bigint
    ORDER BY c.id LIMIT 21
)
SELECT jsonb_build_object(
    'records',coalesce((
        SELECT jsonb_agg((to_jsonb(c)-'workspace_id'-'run_id'-'content_generation'-'content_reference'-'sample_ids') ||
            jsonb_build_object('id',c.id::text,'samples',(
                SELECT jsonb_agg(jsonb_build_object('reference',e.reference,'body',e.body,'published_at',e.published_at) ORDER BY sample.position)
                FROM unnest(c.sample_ids) WITH ORDINALITY sample(id,position)
                JOIN analysis_evidence e ON e.workspace_id=c.workspace_id AND e.run_id=c.run_id AND e.id=sample.id
            )) ORDER BY c.id)
        FROM (SELECT * FROM page ORDER BY id LIMIT 20) c
    ),'[]'),
    'next',CASE WHEN (SELECT count(*) FROM page)>20 THEN (SELECT id::text FROM page ORDER BY id OFFSET 19 LIMIT 1) END
)
FROM completed
