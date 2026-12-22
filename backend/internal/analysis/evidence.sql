WITH allowed AS MATERIALIZED (
    SELECT a.id, a.workspace_id, a.from_date, a.through_date, a.timezone, a.dataset_mode,
           a.completed_at, a.model_version, a.scope
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed'
      -- The same all-or-nothing visibility check as the run result.
      AND coalesce((a.inputs->>'evidence_count')::bigint,0) = (
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id)
), contribution AS (
    SELECT * FROM jsonb_to_record(CASE WHEN jsonb_typeof($21::jsonb)='object' THEN $21::jsonb END)
        AS c(kind text,reference text,platform text,source text,page int)
), trend_filter AS (
    SELECT * FROM jsonb_to_record(CASE WHEN jsonb_typeof($22::jsonb)='object' THEN $22::jsonb END)
        AS t(rule text,topic text,exclude_thread text,exclude_platform text)
), benchmark_filter AS (
    SELECT * FROM jsonb_to_record(CASE WHEN jsonb_typeof($23::jsonb)='object' THEN $23::jsonb END)
        AS t(own_product boolean,competitor_product uuid)
), filtered AS (
    SELECT e.id,e.kind,e.platform,e.reference,e.happened_on,e.store_id,e.store_name,e.product_id,e.product_name,
           e.listing_id,e.listing_revision,e.sku,e.units,e.rating,e.body,e.source_url,e.matched_rules,e.source_revision,
           e.published_at,e.variant_name,e.source_account,e.content_type,e.parent_reference,
           e.source_listing_reference,e.source_variant_reference,e.reviewer_visibility,
           CASE WHEN p.followers IS NULL THEN e.social_metrics
                ELSE coalesce(e.social_metrics,'{}'::jsonb) || jsonb_build_object('followers',p.followers) END AS social_metrics,
           e.voice_aspects,
           CASE WHEN ml.evidence_id IS NOT NULL THEN jsonb_build_object(
               'sentiment',ml.sentiment,'topics',ml.topics,'aspects',ml.aspects,'needs',ml.needs
           ) END AS model_labels,
           e.thread_reference,e.creator_reference,e.campaign_reference,
           CASE WHEN e.creator_reference IS NOT NULL OR e.campaign_reference IS NOT NULL THEN e.source_key END AS attribution_source,
           CASE WHEN p.account_id IS NOT NULL THEN jsonb_build_object(
               'display_name',p.display_name,'username',p.username,'observed_at',p.observed_at,'source_revision',p.revision
           ) END AS public_profile
    FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    LEFT JOIN analysis_public_profiles p ON e.kind='mention' AND e.source_stream IS NOT NULL
      AND p.workspace_id=e.workspace_id AND p.run_id=e.run_id AND p.platform=e.platform
      AND p.mention_source=e.source_key AND p.account_id=e.source_account
    LEFT JOIN analysis_classification_jobs mj ON mj.workspace_id=e.workspace_id AND mj.run_id=e.run_id AND mj.status='completed'
    LEFT JOIN analysis_classification_labels ml ON ml.workspace_id=mj.workspace_id AND ml.run_id=mj.run_id AND ml.evidence_id=e.id
    WHERE ($3='' OR e.kind=$3) AND ($4='' OR e.product_id::text=$4) AND ($5='' OR e.store_id::text=$5)
      AND ($6='all' OR (e.happened_on < a.from_date)=($6='previous'))
      AND ($7='' OR strpos(lower(concat_ws(' ',e.body,e.sku,e.product_name)),lower($7))>0)
      AND ($8='' OR strpos(lower(concat_ws(' ',e.body,e.sku,e.product_name)),lower($8))=0)
      AND ($10='' OR (e.kind='mention' AND e.body ~* '\mtutup\M.{0,40}\mbocor\M'))
      AND ($12='' OR (e.kind='mention' AND coalesce(cardinality(e.voice_aspects),0)=0)) AND ($13='' OR e.platform=$13) AND ($14='' OR e.content_type=$14)
      AND ($16='' OR $16=ANY(e.voice_aspects) OR $16=ANY(e.intelligence_labels)
          OR $16='model-sentiment-' || ml.sentiment
          OR (starts_with($16,'model-topic-') AND substr($16,13)=ANY(ml.topics))
          OR (starts_with($16,'model-aspect-') AND substr($16,14)=ANY(ml.aspects))
          OR (starts_with($16,'model-need-') AND substr($16,12)=ANY(ml.needs))) AND (NOT $17::boolean OR e.product_id IS NULL)
      AND ($11='' OR e.rating::text=$11)
      AND NOT EXISTS (SELECT 1 FROM trend_filter t WHERE
          (t.rule IS NOT NULL AND coalesce(e.matched_rules,'[]'::jsonb) @> jsonb_build_array(jsonb_build_object('id',t.rule)) IS NOT TRUE)
          OR (t.topic IS NOT NULL AND strpos(lower(coalesce(e.body,'')),lower(t.topic))=0)
          OR (t.exclude_thread=e.thread_reference AND t.exclude_platform=e.platform))
      AND NOT EXISTS (SELECT 1 FROM benchmark_filter b WHERE
          (b.own_product AND e.benchmark_has_competitor_target)
          OR (b.competitor_product IS NOT NULL AND e.benchmark_competitor_product_id IS DISTINCT FROM b.competitor_product))
), thread_totals AS (
    SELECT count(*) AS mentions, count(thread_reference) AS linked
    FROM filtered WHERE $3='mention'
), thread_groups AS (
    SELECT platform, thread_reference, count(*) AS mentions
    FROM filtered WHERE $3='mention' AND thread_reference IS NOT NULL
    GROUP BY platform, thread_reference
), thread_page AS (
    SELECT * FROM thread_groups ORDER BY mentions DESC, platform, thread_reference
    LIMIT 5 OFFSET (5 * ($20::int - 1))
), contribution_groups AS (
    SELECT f.platform,f.attribution_source AS source,
           CASE c.kind WHEN 'creator' THEN f.creator_reference ELSE f.campaign_reference END AS reference,
           count(*) AS mentions
    FROM filtered f CROSS JOIN contribution c
    WHERE $3='mention' AND (
        (c.kind='creator' AND f.creator_reference IS NOT NULL)
        OR (c.kind='campaign' AND f.campaign_reference IS NOT NULL)
    )
    GROUP BY f.platform,f.attribution_source,3
), contribution_page AS (
    SELECT * FROM contribution_groups ORDER BY mentions DESC,platform,source,reference
    LIMIT 5 OFFSET (5 * ((SELECT coalesce(page,1) FROM contribution)-1))
), ranked AS (
    SELECT filtered.*, row_number() OVER (ORDER BY
        CASE WHEN $15='rating-high' THEN rating END DESC NULLS LAST,
        CASE WHEN $15 IN ('likes','comments','shares','views','followers') THEN (social_metrics->>$15)::bigint END DESC NULLS LAST,
        CASE WHEN $15='rating-low' THEN rating END ASC NULLS LAST,
        CASE WHEN $15 IN ('latest','rating-high','rating-low','likes','comments','shares','views','followers') THEN happened_on END DESC,
        CASE WHEN $15 IN ('latest','rating-high','rating-low','likes','comments','shares','views','followers') THEN published_at END DESC NULLS LAST,
        CASE WHEN $15='oldest' THEN happened_on END ASC,
        CASE WHEN $15='oldest' THEN published_at END ASC NULLS LAST,
        id) AS position
    FROM filtered
    WHERE ($18='' OR (thread_reference=$18 AND platform=$19))
      AND NOT EXISTS (SELECT 1 FROM contribution c WHERE c.reference IS NOT NULL AND (
          c.platform IS DISTINCT FROM filtered.platform OR c.source IS DISTINCT FROM filtered.attribution_source
          OR c.reference IS DISTINCT FROM CASE c.kind WHEN 'creator' THEN filtered.creator_reference ELSE filtered.campaign_reference END))
), page AS (
    SELECT * FROM ranked
    WHERE position > CASE WHEN $9::bigint=0 THEN 0 ELSE coalesce((SELECT position FROM ranked WHERE id=$9), 0) END
    ORDER BY position LIMIT 51
), distribution AS (
    SELECT rating, count(*) AS records FROM ranked WHERE kind='review' AND rating BETWEEN 1 AND 5 GROUP BY rating
)
SELECT jsonb_build_object(
    'total',(SELECT count(*) FROM ranked),
    'records',coalesce((SELECT jsonb_agg(to_jsonb(items)-'position' ORDER BY position)
                       FROM (SELECT * FROM page ORDER BY position LIMIT 50) items),'[]'),
    'next',CASE WHEN (SELECT count(*) FROM page)>50 THEN (SELECT id FROM page ORDER BY position OFFSET 49 LIMIT 1) END,
    'threads',CASE WHEN $3='mention' THEN jsonb_build_object(
        'mentions',(SELECT mentions FROM thread_totals),
        'linked',(SELECT linked FROM thread_totals),
        'total',(SELECT count(*) FROM thread_groups),
        'page_size',5,
        'items',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY mentions DESC, platform, thread_reference) FROM thread_page t),'[]')
    ) END,
    'contributions',CASE WHEN $3='mention' AND (SELECT kind FROM contribution) IN ('creator','campaign') THEN jsonb_build_object(
        'mentions',(SELECT mentions FROM thread_totals),
        'linked',(SELECT coalesce(sum(mentions),0) FROM contribution_groups),
        'total',(SELECT count(*) FROM contribution_groups),
        'page_size',5,
        'items',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY mentions DESC,platform,source,reference) FROM contribution_page g),'[]')
    ) END,
    'rating_distribution',coalesce((SELECT jsonb_object_agg(rating,records) FROM distribution),'{}'),
    'run',to_jsonb(allowed)-'workspace_id')
FROM allowed
