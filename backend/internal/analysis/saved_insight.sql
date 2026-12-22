SELECT jsonb_build_object('id',s.id,'created_at',s.created_at,'report',s.result)
FROM analysis_saved_insights s JOIN analysis_runs a ON a.workspace_id=s.workspace_id AND a.id=s.run_id
WHERE s.workspace_id=$1 AND s.id=$2 AND a.status='completed'
  AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
      SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=s.workspace_id AND e.run_id=s.run_id
  )
