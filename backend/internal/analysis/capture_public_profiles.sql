WITH configured AS (
    SELECT * FROM jsonb_to_recordset($3::jsonb) AS cfg(id text,binding text,adapter text,streams jsonb)
), authors AS (
    SELECT DISTINCT e.platform,e.source_key AS mention_source,e.source_account AS account_id
    FROM analysis_evidence e
    JOIN source_connections c ON c.workspace_id=e.workspace_id AND c.profile=e.source_key AND c.generation=e.source_generation
    JOIN configured cfg ON cfg.id=c.profile AND cfg.binding=c.binding
    WHERE e.workspace_id=$1 AND e.run_id=$2 AND e.kind='mention' AND e.source_stream IS NOT NULL
      AND ((e.platform='x' AND cfg.adapter='x' AND e.source_account ~ '^[0-9]+$')
        OR (e.platform='youtube' AND cfg.adapter='youtube' AND e.source_account ~ '^UC[A-Za-z0-9_-]{22}$'))
), observed AS (
    SELECT DISTINCT ON (c.platform,r.source_id) c.platform,c.profile,c.binding,c.generation,
        r.source_id,r.revision,r.source_updated_at,r.payload,c.authorization_blocked
    FROM configured cfg
    JOIN source_connections c ON c.workspace_id=$1 AND c.profile=cfg.id AND c.binding=cfg.binding AND c.active
    JOIN source_records r ON r.workspace_id=c.workspace_id AND r.profile=c.profile AND r.generation=c.generation AND r.stream='profiles'
    WHERE cfg.streams ? 'profiles' AND c.synced_at IS NOT NULL
      AND ((c.platform='x' AND cfg.adapter='x_profile') OR (c.platform='youtube' AND cfg.adapter='youtube'))
    ORDER BY c.platform,r.source_id,r.source_updated_at DESC,c.profile
), context AS (
    SELECT o.*,
        CASE platform WHEN 'x' THEN nullif(payload->>'name','') ELSE nullif(payload#>>'{snippet,title}','') END AS display_name,
        CASE WHEN platform='x' AND payload->>'username' ~ '^[A-Za-z0-9_]{1,15}$' THEN payload->>'username' END AS username,
        CASE WHEN platform='x' THEN payload#>>'{public_metrics,followers_count}'
             WHEN payload#>>'{statistics,hiddenSubscriberCount}'='false' THEN payload#>>'{statistics,subscriberCount}' END AS follower_count
    FROM observed o
    WHERE NOT authorization_blocked AND payload->>'hidden' IS DISTINCT FROM 'true'
      AND (platform <> 'x' OR payload->>'protected' = 'false')
)
INSERT INTO analysis_public_profiles (workspace_id,run_id,platform,mention_source,account_id,profile,binding,generation,revision,observed_at,display_name,username,followers)
SELECT $1,$2,a.platform,a.mention_source,a.account_id,c.profile,c.binding,c.generation,c.revision,c.source_updated_at,c.display_name,c.username,
       CASE WHEN c.follower_count ~ '^[0-9]{1,15}$' THEN c.follower_count::bigint END
FROM authors a JOIN context c ON c.platform=a.platform AND c.source_id=a.account_id
WHERE c.display_name IS NOT NULL OR c.username IS NOT NULL OR c.follower_count ~ '^[0-9]{1,15}$'
