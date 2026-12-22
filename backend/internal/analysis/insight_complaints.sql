WITH sample AS MATERIALIZED (
    SELECT e.voice_aspects,e.intelligence_labels
    FROM analysis_evidence e JOIN analysis_runs a ON a.workspace_id=e.workspace_id AND a.id=e.run_id
    WHERE e.workspace_id=$1 AND e.run_id=$2 AND e.product_id=$3 AND e.kind=$4
      AND e.happened_on BETWEEN a.from_date AND a.through_date
      AND ($5='' OR e.platform=$5) AND ($6::uuid IS NULL OR e.store_id=$6)
      AND (e.kind<>'mention' OR NOT e.benchmark_has_competitor_target)
)
SELECT jsonb_build_object(
    'total',count(*),
    'packaging_leak',count(*) FILTER (WHERE voice_aspects @> ARRAY['packaging-leak']),
    'size_negative',count(*) FILTER (WHERE intelligence_labels @> ARRAY['size-negative'])
) FROM sample
