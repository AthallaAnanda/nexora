WITH selected AS MATERIALIZED (
    SELECT a.*,((a.through_date+1)::timestamp AT TIME ZONE a.timezone) AS required_sync
    FROM workspaces w JOIN analysis_runs a ON a.workspace_id=w.id AND a.dataset_mode=w.dataset_mode
    WHERE w.id=$1 AND a.scope IN ('market','combined') AND a.timezone=w.timezone
      AND a.through_date=($2::timestamptz AT TIME ZONE w.timezone)::date-1
      AND a.through_date-a.from_date=$3::int-1
      AND ($7::uuid IS NULL OR a.id=$7)
    ORDER BY a.request_number DESC LIMIT 1
), visible AS MATERIALIZED (
    SELECT a.* FROM selected a WHERE a.status='completed'
        AND a.created_at>=a.required_sync
        AND CASE WHEN $6='mini_demand_share' THEN a.inputs->>'intelligence_version'='id-needs-v1'
                 ELSE a.inputs->>'voice_version'='id-phrase-rules-v1' END
        AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
            SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), sample AS MATERIALIZED (
    SELECT e.*
    FROM visible a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    WHERE e.kind='mention' AND e.product_id=$4 AND ($5='' OR e.platform=$5)
      AND e.happened_on BETWEEN a.from_date AND a.through_date
      AND ($6='mini_demand_share' OR NOT e.benchmark_has_competitor_target)
), sources AS (
    SELECT DISTINCT platform,source_key,source_generation,(source_stream IS NULL) AS csv FROM sample
), freshness AS (
    SELECT bool_and(CASE WHEN src.csv THEN EXISTS (
        SELECT 1 FROM social_csv_imports i WHERE i.workspace_id=a.workspace_id AND i.platform=src.platform
          AND i.account=src.source_key AND i.generation=src.source_generation AND i.mode=a.dataset_mode
          AND i.confirmed_at BETWEEN a.required_sync AND a.created_at
    ) ELSE EXISTS (
        SELECT 1 FROM source_connections c WHERE c.workspace_id=a.workspace_id AND c.platform=src.platform
          AND c.profile=src.source_key AND c.generation=src.source_generation AND c.active
          AND c.status='ready' AND NOT c.authorization_blocked
          AND (CASE WHEN a.inputs ? 'monitor_sync' THEN (a.inputs->'monitor_sync'->>src.source_key)::timestamptz
                    ELSE c.synced_at END) BETWEEN a.required_sync AND a.created_at
    ) END) AS fresh FROM sources src CROSS JOIN visible a
), counts AS (
    SELECT count(*) AS denominator,
        count(*) FILTER (WHERE CASE WHEN $6='mini_demand_share' THEN 'demand-mini'=ANY(intelligence_labels)
            ELSE 'packaging-leak'=ANY(voice_aspects) END) AS numerator
    FROM sample
)
SELECT v.id,counts.numerator,counts.denominator,CASE
    WHEN a.id IS NULL THEN 'snapshot_missing'
    WHEN v.id IS NULL THEN 'snapshot_unavailable'
    WHEN counts.denominator=0 THEN 'sample_missing'
    WHEN freshness.fresh IS NOT TRUE THEN 'source_delayed'
    ELSE 'data_valid' END
FROM counts CROSS JOIN freshness LEFT JOIN selected a ON true LEFT JOIN visible v ON a.id=v.id
