INSERT INTO analysis_benchmark_listings (workspace_id,run_id,observation_id,observed_date)
SELECT DISTINCT ON (o.kind,o.product_id,o.evidence->>'marketplace',o.evidence->>'source_reference',o.evidence->>'variant',
                    (o.observed_at AT TIME ZONE a.timezone)::date)
       a.workspace_id,a.id,o.id,(o.observed_at AT TIME ZONE a.timezone)::date
FROM analysis_runs a
JOIN analysis_benchmark_catalog c ON c.workspace_id=a.workspace_id AND c.run_id=a.id
JOIN benchmark_listing_observations o ON o.workspace_id=c.workspace_id AND o.kind=c.kind
  AND o.product_id=c.product_id AND o.dataset_mode=a.dataset_mode
WHERE a.workspace_id=$1 AND a.id=$2
  AND o.observed_at >= (a.from_date::timestamp AT TIME ZONE a.timezone)
  AND o.observed_at < ((a.through_date+1)::timestamp AT TIME ZONE a.timezone)
ORDER BY o.kind,o.product_id,o.evidence->>'marketplace',o.evidence->>'source_reference',o.evidence->>'variant',
    (o.observed_at AT TIME ZONE a.timezone)::date,o.observed_at DESC,o.recorded_at DESC,o.id DESC
