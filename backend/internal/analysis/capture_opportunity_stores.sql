WITH profiles AS (
    SELECT * FROM jsonb_to_recordset($3::jsonb) AS p(profile text,binding text,store_id uuid)
), configured AS (
    SELECT p.store_id,count(*) AS profiles,min(p.profile) AS profile,min(p.binding) AS binding
    FROM profiles p GROUP BY p.store_id
)
INSERT INTO analysis_opportunity_stores (workspace_id,run_id,store_id,store_name,platform,status,profile,generation,synced_at)
SELECT a.workspace_id,a.id,s.id,s.name,s.platform,
       CASE WHEN p.profiles IS NULL THEN 'manual'
            WHEN p.profiles<>1 OR c.profile IS NULL OR NOT c.active OR c.authorization_blocked THEN 'unavailable'
            WHEN c.status='failed' THEN 'failed'
            WHEN c.synced_at IS NULL OR c.status<>'ready' THEN 'pending'
            ELSE 'ready' END,
       c.profile,c.generation,c.synced_at
FROM analysis_runs a JOIN store_connections s ON s.workspace_id=a.workspace_id AND s.status='active'
LEFT JOIN configured p ON p.store_id=s.id
LEFT JOIN source_connections c ON p.profiles=1 AND c.workspace_id=s.workspace_id
  AND c.platform=s.platform AND c.profile=p.profile AND c.binding=p.binding
WHERE a.workspace_id=$1 AND a.id=$2
