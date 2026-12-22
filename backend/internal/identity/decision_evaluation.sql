WITH proof AS (
    SELECT * FROM jsonb_to_record($4::jsonb) AS p(kind text,product uuid,store uuid,platform text,
        benchmark_own boolean,competitor_product uuid,rule text,exclude_thread text,exclude_platform text,aspect text)
), sample AS (
    SELECT e.run_id,e.platform,e.source_key,e.source_generation,e.store_id,e.voice_aspects,e.intelligence_labels
    FROM analysis_runs a
    JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    CROSS JOIN proof p
    WHERE a.workspace_id=$1 AND a.id IN ($2,$3) AND e.happened_on BETWEEN a.from_date AND a.through_date
      AND e.kind=p.kind AND (p.product IS NULL OR e.product_id=p.product)
      AND (p.store IS NULL OR e.store_id=p.store) AND (p.platform IS NULL OR e.platform=p.platform)
      AND (p.competitor_product IS NULL OR e.benchmark_competitor_product_id=p.competitor_product)
      AND (p.benchmark_own IS NOT TRUE OR NOT e.benchmark_has_competitor_target)
      AND (p.rule IS NULL OR e.matched_rules @> jsonb_build_array(jsonb_build_object('id',p.rule)))
      AND (p.exclude_thread IS NULL OR e.platform IS DISTINCT FROM p.exclude_platform OR e.thread_reference IS DISTINCT FROM p.exclude_thread)
), counts AS (
    SELECT s.run_id,
        count(*) FILTER (WHERE $5='' OR CASE WHEN $5 IN ('demand-mini','size-negative','size-positive')
            THEN $5=ANY(s.intelligence_labels) ELSE $5=ANY(s.voice_aspects) END) AS numerator,
        count(*) FILTER (WHERE p.aspect IS NULL OR p.aspect=ANY(s.intelligence_labels)) AS denominator
    FROM sample s CROSS JOIN proof p GROUP BY s.run_id
), coverage AS (
    SELECT DISTINCT run_id,platform,source_key,source_generation,store_id FROM sample
), changed AS (
    (SELECT platform,source_key,source_generation,store_id FROM coverage WHERE run_id=$2
     EXCEPT SELECT platform,source_key,source_generation,store_id FROM coverage WHERE run_id=$3)
    UNION ALL
    (SELECT platform,source_key,source_generation,store_id FROM coverage WHERE run_id=$3
     EXCEPT SELECT platform,source_key,source_generation,store_id FROM coverage WHERE run_id=$2)
)
SELECT coalesce((SELECT numerator FROM counts WHERE run_id=$2),0),
       coalesce((SELECT denominator FROM counts WHERE run_id=$2),0),
       coalesce((SELECT numerator FROM counts WHERE run_id=$3),0),
       coalesce((SELECT denominator FROM counts WHERE run_id=$3),0),
       EXISTS(SELECT 1 FROM changed)
