WITH entries AS MATERIALIZED (
    SELECT s.id,s.sequence,s.created_at,s.template,s.run_id,s.result
    FROM analysis_saved_insights s
    WHERE s.workspace_id=$1 AND ($2::bigint=0 OR s.sequence<$2)
    ORDER BY s.sequence DESC LIMIT 51
), checked_runs AS MATERIALIZED (
    SELECT a.id AS run_id,a.from_date,a.through_date,a.dataset_mode,
           a.status='completed' AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
               SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id
           ) AS accessible
    FROM analysis_runs a WHERE a.workspace_id=$1 AND a.id IN (SELECT run_id FROM entries)
), selected AS (
    SELECT * FROM entries JOIN checked_runs USING (run_id)
)
SELECT jsonb_build_object(
    'items',coalesce((SELECT jsonb_agg(to_jsonb(page)-'sequence'-'result' ||
        jsonb_build_object('product',CASE WHEN page.accessible THEN page.result->'product'->>'name' END,
                           'version',page.result->>'version') ORDER BY sequence DESC)
        FROM (SELECT * FROM selected ORDER BY sequence DESC LIMIT 50) page),'[]'),
    'next',CASE WHEN (SELECT count(*) FROM selected)>50 THEN (
        SELECT sequence::text FROM selected ORDER BY sequence DESC OFFSET 49 LIMIT 1) END
)
