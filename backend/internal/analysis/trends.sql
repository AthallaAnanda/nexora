WITH allowed AS MATERIALIZED (
    SELECT a.workspace_id,a.id,a.from_date,a.through_date,a.timezone,a.dataset_mode,a.scope
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND a.scope IN ('market','combined')
      AND coalesce((a.inputs->>'evidence_count')::bigint,0)=(
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), mentions AS MATERIALIZED (
    SELECT e.platform,e.source_key,e.source_generation,e.thread_reference,e.campaign_reference,e.matched_rules,
           e.happened_on<a.from_date AS previous,
           $5<>'' AND strpos(lower(coalesce(e.body,'')),lower($5))>0 AS matches_topic
    FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    WHERE e.kind='mention' AND ($3='' OR e.product_id::text=$3) AND ($4='' OR e.platform=$4)
), rules AS (
    SELECT DISTINCT item->>'id' AS id,item->>'term' AS term,m.platform
    FROM mentions m CROSS JOIN LATERAL jsonb_array_elements(m.matched_rules) item
    WHERE item->>'id' IS NOT NULL AND item->>'term' IS NOT NULL
), sample AS MATERIALIZED (
    SELECT * FROM mentions
    WHERE $6='' OR matched_rules @> jsonb_build_array(jsonb_build_object('id',$6::text))
), dominant AS (
    SELECT platform,thread_reference,count(*) AS mentions,count(*) FILTER (WHERE matches_topic) AS topic_mentions
    FROM sample
    WHERE NOT previous AND thread_reference IS NOT NULL
    GROUP BY platform,thread_reference HAVING count(*) FILTER (WHERE matches_topic)>0
    ORDER BY topic_mentions DESC,mentions DESC,platform,thread_reference
    LIMIT 1
), sample_marked AS MATERIALIZED (
    SELECT s.*,EXISTS (SELECT 1 FROM dominant d WHERE d.platform=s.platform AND d.thread_reference=s.thread_reference) AS excluded
    FROM sample s
), comparison AS (
    SELECT variant.adjusted,
           jsonb_build_object(
               'previous',jsonb_build_object('mentions',stats.previous_mentions,'topic_mentions',stats.previous_topic,
                   'linked_mentions',stats.previous_linked,'linked_topic_mentions',stats.previous_linked_topic,
                   'campaign_mentions',stats.previous_campaign,'sources',coverage.previous_sources),
               'current',jsonb_build_object('mentions',stats.current_mentions,'topic_mentions',stats.current_topic,
                   'linked_mentions',stats.current_linked,'linked_topic_mentions',stats.current_linked_topic,
                   'campaign_mentions',stats.current_campaign,'sources',coverage.current_sources),
               'shared_sources',coverage.shared_sources,
               'comparable',coverage.shared_sources>0 AND coverage.previous_sources=coverage.shared_sources
                                                     AND coverage.current_sources=coverage.shared_sources) AS data
    FROM (VALUES (false),(true)) variant(adjusted)
    CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE previous) AS previous_mentions,
               count(*) FILTER (WHERE NOT previous) AS current_mentions,
               count(*) FILTER (WHERE previous AND matches_topic) AS previous_topic,
               count(*) FILTER (WHERE NOT previous AND matches_topic) AS current_topic,
               count(thread_reference) FILTER (WHERE previous) AS previous_linked,
               count(thread_reference) FILTER (WHERE NOT previous) AS current_linked,
               count(thread_reference) FILTER (WHERE previous AND matches_topic) AS previous_linked_topic,
               count(thread_reference) FILTER (WHERE NOT previous AND matches_topic) AS current_linked_topic,
               count(campaign_reference) FILTER (WHERE previous) AS previous_campaign,
               count(campaign_reference) FILTER (WHERE NOT previous) AS current_campaign
        FROM sample_marked WHERE NOT variant.adjusted OR NOT excluded
    ) stats
    CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE had_previous) AS previous_sources,
               count(*) FILTER (WHERE has_current) AS current_sources,
               count(*) FILTER (WHERE had_previous AND has_current) AS shared_sources
        FROM (
            SELECT bool_or(previous) AS had_previous,bool_or(NOT previous) AS has_current
            FROM sample_marked WHERE NOT variant.adjusted OR NOT excluded
            GROUP BY platform,source_key,source_generation
        ) sources
    ) coverage
)
SELECT jsonb_build_object(
    'run',to_jsonb(a)-'workspace_id',
    'previous_from', a.from_date-(a.through_date-a.from_date+1),
    'previous_through', a.from_date-1,
    'rules',coalesce((SELECT jsonb_agg(to_jsonb(rules) ORDER BY platform,term,id) FROM rules),'[]'),
    'observed',(SELECT data FROM comparison WHERE NOT adjusted),
    'dominant_thread',(SELECT to_jsonb(dominant) FROM dominant),
    'without_dominant',CASE WHEN EXISTS (SELECT 1 FROM dominant) THEN (SELECT data FROM comparison WHERE adjusted) END
)
FROM allowed a
