WITH RECURSIVE run AS (
    SELECT * FROM analysis_runs WHERE workspace_id=$1 AND id=$2
), latest_sales AS (
    SELECT DISTINCT ON (s.store_id,s.source_row_id) s.*, d.import_id, g.platform, g.name AS store_name
    FROM run a
    JOIN sales_dataset_revisions d ON d.workspace_id=a.workspace_id AND d.dataset_mode=a.dataset_mode
    JOIN sales_row_revisions s ON s.workspace_id=d.workspace_id AND s.dataset_revision=d.revision
    JOIN sales_csv_sources c ON c.workspace_id=s.workspace_id AND c.store_id=s.store_id AND c.revision=s.source_revision AND c.active
    JOIN store_connections g ON g.workspace_id=s.workspace_id AND g.id=s.store_id AND g.status='active'
    WHERE a.scope IN ('business','combined')
    ORDER BY s.store_id,s.source_row_id,s.dataset_revision DESC
), sales AS (
    SELECT 'sale' AS kind, s.platform, s.store_id::text AS source_key, s.source_revision AS generation,
           s.dataset_revision AS revision, s.import_id::text || ':' || s.source_line AS reference, s.business_date AS day,
           s.store_id, s.store_name, p.id AS product_id, p.name AS product_name, l.listing_id, l.revision AS listing_revision,
           s.sku, s.units_sold AS units, NULL::integer AS rating, NULL::text AS body, NULL::text AS source_url, NULL::jsonb AS rules,
           NULL::timestamptz AS published_at, v.name AS variant_name,
           NULL::text AS source_account, NULL::text AS content_type, NULL::text AS parent_reference,
           NULL::text AS source_listing_reference, NULL::text AS source_variant_reference, NULL::text AS reviewer_visibility, NULL::text AS source_stream, NULL::jsonb AS social_metrics, NULL::text AS thread_reference,
           NULL::text AS creator_reference, NULL::text AS campaign_reference,
           NULL::uuid AS benchmark_competitor_product_id,false AS benchmark_has_competitor_target
    FROM latest_sales s CROSS JOIN run a
    LEFT JOIN catalog_listing_revisions l ON l.workspace_id=s.workspace_id AND l.listing_id=s.listing_id AND l.revision=s.listing_revision
    LEFT JOIN catalog_products p ON p.workspace_id=l.workspace_id AND p.id=l.product_id
    LEFT JOIN catalog_variants v ON v.workspace_id=l.workspace_id AND v.id=l.variant_id AND v.product_id=l.product_id
    WHERE s.business_date BETWEEN a.from_date AND a.through_date
), reviews AS (
    SELECT DISTINCT ON (c.platform,r.source_id)
           'review', c.platform, c.profile, c.generation, r.revision, r.source_id,
           (r.payload->>'published_at')::timestamptz AT TIME ZONE a.timezone AS day,
           mapped.store_id, mapped.store_name, mapped.product_id, mapped.product_name, mapped.listing_id, mapped.revision,
           mapped.sku, NULL::integer,
           CASE WHEN r.payload->>'rating' ~ '^[1-5]$' THEN (r.payload->>'rating')::integer END,
           r.payload->>'text', NULL::text, NULL::jsonb, (r.payload->>'published_at')::timestamptz, NULL::text, NULL::text, NULL::text, NULL::text,
           r.payload->>'source_listing_id', r.payload->>'variant_id',
           CASE WHEN r.payload->>'reviewer_visibility' IN ('anonymous', 'masked', 'public') THEN r.payload->>'reviewer_visibility' END, NULL::text, NULL::jsonb, NULL::text,
           NULL::text, NULL::text,NULL::uuid,false
    FROM run a
    JOIN source_connections c ON c.workspace_id=a.workspace_id AND c.active AND NOT c.authorization_blocked
    JOIN source_records r ON r.workspace_id=c.workspace_id AND r.profile=c.profile AND r.generation=c.generation AND r.stream='reviews'
    LEFT JOIN LATERAL (
        SELECT l.store_id, s.name AS store_name,p.id AS product_id,p.name AS product_name,l.id AS listing_id,
               l.revision,l.sku,count(*) OVER () AS matches
        FROM catalog_listings l JOIN store_connections s ON s.workspace_id=l.workspace_id AND s.id=l.store_id
          AND s.platform=c.platform AND s.status='active'
        JOIN catalog_products p ON p.workspace_id=l.workspace_id AND p.id=l.product_id AND p.archived_at IS NULL
        WHERE l.workspace_id=a.workspace_id AND l.external_listing_id=r.payload->>'source_listing_id' AND l.archived_at IS NULL
        LIMIT 1
    ) mapped ON mapped.matches=1
    WHERE a.scope IN ('business','combined') AND r.payload->>'hidden'='false'
      AND ((r.payload->>'published_at')::timestamptz AT TIME ZONE a.timezone)::date BETWEEN a.from_date AND a.through_date
    ORDER BY c.platform,r.source_id,r.source_updated_at DESC,c.profile
), configured_social AS (
    SELECT * FROM jsonb_to_recordset($3::jsonb) AS cfg(id text, binding text, adapter text, streams jsonb)
), connector_records AS (
    SELECT c.platform, c.profile, c.generation, r.stream, r.source_id, r.revision, r.source_updated_at,
           cfg.adapter, CASE WHEN cfg.adapter='instagram_hashtag' THEN r.payload->'media' ELSE r.payload END AS data
    FROM run a
    JOIN source_connections c ON c.workspace_id=a.workspace_id AND c.active AND NOT c.authorization_blocked
    JOIN configured_social cfg ON cfg.id=c.profile AND cfg.binding=c.binding
    JOIN source_records r ON r.workspace_id=c.workspace_id AND r.profile=c.profile AND r.generation=c.generation
    WHERE a.scope IN ('market','combined') AND r.stream IN ('posts','comments','replies','hashtags','search')
      AND cfg.streams ? r.stream
      AND r.payload->>'hidden' IS DISTINCT FROM 'true'
), connector_fields AS (
    SELECT r.*,
        CASE adapter
            WHEN 'x' THEN data->>'created_at'
            WHEN 'youtube' THEN coalesce(data#>>'{snippet,publishedAt}',data->>'published_at')
            WHEN 'instagram' THEN data->>'timestamp'
            WHEN 'instagram_hashtag' THEN data->>'timestamp'
            WHEN 'licensed_social' THEN data->>'published_at'
        END AS timestamp_text,
        CASE adapter
            WHEN 'tiktok_display' THEN concat_ws(E'\n',nullif(data->>'title',''),nullif(data->>'video_description',''))
            WHEN 'youtube' THEN CASE WHEN stream IN ('posts','search') THEN
                concat_ws(E'\n',nullif(data#>>'{snippet,title}',''),nullif(data#>>'{snippet,description}',''))
                ELSE data->>'text' END
            ELSE coalesce(data->>'text',data->>'caption')
        END AS body,
        CASE adapter
            WHEN 'x' THEN data->>'author_id'
            WHEN 'youtube' THEN CASE WHEN stream IN ('comments','replies') THEN data->>'author_channel_id'
                                     ELSE data#>>'{snippet,channelId}' END
            WHEN 'licensed_social' THEN data->>'source_account'
        END AS account,
        CASE WHEN adapter='x' THEN (
            SELECT ref->>'id' FROM jsonb_array_elements(
                CASE WHEN jsonb_typeof(data->'referenced_tweets')='array' THEN data->'referenced_tweets' ELSE '[]' END
            ) ref WHERE ref->>'type'='replied_to' AND nullif(ref->>'id','') IS NOT NULL LIMIT 1)
            ELSE coalesce(nullif(data->>'parent_id',''),data->>'media_id',data->>'video_id')
        END AS parent_reference
    FROM connector_records r
), connector_mentions AS (
    SELECT r.platform, r.profile AS source_key, r.generation, r.revision, r.source_id, r.source_updated_at,
        CASE
            WHEN timestamp_text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' AND pg_input_is_valid(timestamp_text,'timestamp with time zone')
                THEN timestamp_text::timestamptz
            WHEN adapter='tiktok_display' AND data->>'create_time' ~ '^[0-9]{1,12}$'
                THEN to_timestamp((data->>'create_time')::double precision)
        END AS published_at,
        r.body, r.account AS source_account, r.parent_reference,
        CASE WHEN stream='replies' OR (adapter='x' AND parent_reference IS NOT NULL) THEN 'reply'
             WHEN stream='comments' THEN 'comment' ELSE 'post' END AS content_type,
        CASE
            WHEN adapter='licensed_social' THEN data->>'source_url'
            WHEN adapter='x' AND source_id ~ '^[0-9]+$' THEN 'https://x.com/i/status/' || source_id
            WHEN adapter='youtube' AND stream IN ('posts','search') AND source_id ~ '^[A-Za-z0-9_-]{11}$'
                THEN 'https://www.youtube.com/watch?v=' || source_id
            WHEN adapter IN ('instagram','instagram_hashtag')
                AND data->>'permalink' ~ '^https://(www\.)?instagram\.com/(p|reel|tv)/[A-Za-z0-9_-]+/?$' THEN data->>'permalink'
            WHEN adapter='tiktok_display'
                AND data->>'share_url' ~ '^https://(www\.)?tiktok\.com/@[A-Za-z0-9_.-]+/video/[0-9]+/?([?].*)?$'
                THEN split_part(data->>'share_url','?',1)
        END AS source_url,
        stream AS source_stream, metrics.social_metrics,
        CASE adapter
            WHEN 'x' THEN nullif(data->>'conversation_id','')
            WHEN 'youtube' THEN coalesce(nullif(data->>'video_id',''), CASE WHEN stream IN ('posts','search') THEN source_id END)
            WHEN 'instagram' THEN coalesce(nullif(data->>'media_id',''), CASE WHEN stream='posts' THEN source_id END)
            WHEN 'instagram_hashtag' THEN source_id
            WHEN 'tiktok_display' THEN source_id
            WHEN 'licensed_social' THEN CASE WHEN stream IN ('posts','search','hashtags') THEN source_id ELSE data->>'thread_id' END
        END AS thread_reference,
        CASE WHEN adapter='licensed_social' THEN nullif(data->>'creator_id','') END AS creator_reference,
        CASE WHEN adapter='licensed_social' THEN nullif(data->>'campaign_id','') END AS campaign_reference
    FROM connector_fields r
    CROSS JOIN LATERAL (
        SELECT jsonb_object_agg(name, value::bigint) AS social_metrics
        FROM (VALUES
            ('likes', CASE WHEN adapter='licensed_social' THEN data#>>'{metrics,likes}' ELSE
                coalesce(data#>>'{public_metrics,like_count}',data#>>'{statistics,likeCount}',data->>'like_count') END),
            ('comments', CASE WHEN adapter='licensed_social' THEN data#>>'{metrics,comments}' ELSE
                coalesce(data#>>'{public_metrics,reply_count}',data#>>'{statistics,commentCount}',data->>'comments_count',data->>'comment_count') END),
            ('shares', CASE WHEN adapter='licensed_social' THEN data#>>'{metrics,shares}' ELSE
                coalesce(data#>>'{public_metrics,retweet_count}',data->>'share_count') END),
            ('views', CASE WHEN adapter='licensed_social' THEN data#>>'{metrics,views}' ELSE
                coalesce(data#>>'{public_metrics,impression_count}',data#>>'{statistics,viewCount}',data->>'view_count') END),
            ('followers', CASE WHEN adapter='licensed_social' THEN data#>>'{metrics,followers}' END)
        ) AS counts(name,value) WHERE value ~ '^[0-9]{1,15}$'
    ) metrics
), mention_candidates AS (
    SELECT s.platform, s.account AS source_key, s.generation, 1::bigint AS revision, r.source_id,
           NULL::timestamptz AS source_updated_at, (r.record->>'published_at')::timestamptz AS published_at,
           r.record->>'text' AS body, s.account AS source_account, r.record->>'parent_id' AS parent_reference,
           r.record->>'content_type' AS content_type, r.record->>'source_url' AS source_url, NULL::text AS source_stream,
           NULL::jsonb AS social_metrics,
           CASE WHEN r.record->>'content_type'='post' THEN r.source_id END AS thread_reference,
           NULL::text AS creator_reference,NULL::text AS campaign_reference
    FROM run a
    JOIN social_csv_sources s ON s.workspace_id=a.workspace_id AND s.active
    JOIN social_csv_records r ON r.workspace_id=s.workspace_id AND r.platform=s.platform AND r.account=s.account AND r.generation=s.generation
    JOIN social_csv_imports i ON i.workspace_id=r.workspace_id AND i.id=r.import_id AND i.mode=a.dataset_mode AND i.confirmed_at IS NOT NULL
    WHERE a.scope IN ('market','combined')
    UNION ALL
    SELECT * FROM connector_mentions
), matched_mentions AS (
    SELECT DISTINCT ON (r.platform,r.source_id)
           r.*, (r.published_at AT TIME ZONE a.timezone)::date AS day,
           p.id AS product_id, p.name AS product_name, matched.rules,
           CASE WHEN matched.own_count=0 AND competitor.product_count=1 AND competitor.competitor_count=1
                THEN competitor.product_id END AS benchmark_competitor_product_id,
           competitor.has_target AS benchmark_has_competitor_target
    FROM run a CROSS JOIN mention_candidates r
    JOIN LATERAL (
       SELECT jsonb_agg(jsonb_build_object('id',m.id,'revision',m.revision,'product_id',m.product_id,'term',m.term) ORDER BY m.id) AS rules,
              CASE WHEN count(DISTINCT m.product_id)=1 THEN min(m.product_id::text)::uuid END AS product_id,
              count(DISTINCT m.product_id) AS own_count
       FROM monitoring_rules m
       WHERE m.workspace_id=a.workspace_id AND m.active AND m.archived_at IS NULL AND m.platform=r.platform
          AND CASE m.kind
             WHEN 'account' THEN lower(ltrim(r.source_account,'@'))=ltrim(m.term,'@')
             WHEN 'hashtag' THEN m.term=ANY(regexp_split_to_array(lower(coalesce(r.body,'')), '[^[:alnum:]_#]+'))
             ELSE position(m.term IN lower(coalesce(r.body,''))) > 0
          END
    ) matched ON matched.rules IS NOT NULL
    CROSS JOIN LATERAL (
        SELECT count(*)>0 AS has_target,count(DISTINCT t.competitor_id) AS competitor_count,
               count(DISTINCT t.competitor_product_id) AS product_count,min(p.id::text)::uuid AS product_id
        FROM jsonb_array_elements(matched.rules) rule
        JOIN monitoring_competitor_targets t ON t.workspace_id=a.workspace_id AND t.rule_id=(rule->>'id')::uuid
        LEFT JOIN catalog_competitor_products p ON p.workspace_id=t.workspace_id AND p.id=t.competitor_product_id
          AND p.archived_at IS NULL
    ) competitor
    LEFT JOIN catalog_products p ON p.workspace_id=a.workspace_id AND p.id=matched.product_id
    WHERE (r.published_at AT TIME ZONE a.timezone)::date BETWEEN a.from_date - (a.through_date - a.from_date + 1) AND a.through_date
    ORDER BY r.platform,r.source_id,r.source_updated_at DESC NULLS LAST,r.source_key,r.source_stream
    LIMIT 100001
), csv_ancestry AS (
    SELECT r.platform, r.source_key, r.generation, r.source_id, r.parent_reference AS next_parent,
           ARRAY[r.source_id] AS path, NULL::text AS root
    FROM matched_mentions r
    WHERE r.source_stream IS NULL AND r.thread_reference IS NULL AND r.parent_reference IS NOT NULL
    UNION ALL
    SELECT tree.platform, tree.source_key, tree.generation, tree.source_id, parent.record->>'parent_id',
           array_append(tree.path,parent.source_id),
           CASE WHEN parent.record->>'content_type'='post' THEN parent.source_id END
    FROM csv_ancestry tree CROSS JOIN run a
    JOIN social_csv_records parent ON parent.workspace_id=a.workspace_id AND parent.platform=tree.platform
      AND parent.account=tree.source_key AND parent.generation=tree.generation AND parent.source_id=tree.next_parent
    JOIN social_csv_imports i ON i.workspace_id=parent.workspace_id AND i.id=parent.import_id
      AND i.mode=a.dataset_mode AND i.confirmed_at IS NOT NULL
    WHERE tree.root IS NULL AND cardinality(tree.path)<32 AND NOT parent.source_id=ANY(tree.path)
), mentions AS (
    SELECT 'mention', r.platform, r.source_key, r.generation, r.revision, r.source_id,r.day,
           NULL::uuid,NULL::text,r.product_id,r.product_name,NULL::uuid,NULL::bigint,NULL::text,NULL::integer,NULL::integer,
           r.body,r.source_url,r.rules,r.published_at,NULL::text,
           r.source_account,r.content_type,r.parent_reference,NULL::text,NULL::text,NULL::text,r.source_stream,r.social_metrics,
           CASE WHEN char_length(r.thread_reference) BETWEEN 1 AND 300 THEN r.thread_reference ELSE parent.root END,
           r.creator_reference,r.campaign_reference,r.benchmark_competitor_product_id,r.benchmark_has_competitor_target
    FROM matched_mentions r
    LEFT JOIN csv_ancestry parent ON parent.platform=r.platform AND parent.source_key=r.source_key
      AND parent.generation=r.generation AND parent.source_id=r.source_id AND parent.root IS NOT NULL
)
INSERT INTO analysis_evidence (workspace_id,run_id,kind,platform,source_key,source_generation,source_revision,reference,
    happened_on,store_id,store_name,product_id,product_name,listing_id,listing_revision,sku,units,rating,body,source_url,matched_rules,published_at,variant_name,
    source_account,content_type,parent_reference,source_listing_reference,source_variant_reference,reviewer_visibility,source_stream,social_metrics,thread_reference,
    creator_reference,campaign_reference,benchmark_competitor_product_id,benchmark_has_competitor_target,voice_aspects,intelligence_labels)
SELECT $1,$2,kind,platform,source_key,generation,revision,reference,day::date,store_id,store_name,
    product_id,product_name,listing_id,listing_revision,sku,units,rating,body,source_url,rules,published_at,variant_name,source_account,content_type,parent_reference,source_listing_reference,source_variant_reference,reviewer_visibility,source_stream,social_metrics,thread_reference,
    creator_reference,campaign_reference,benchmark_competitor_product_id,benchmark_has_competitor_target,
    CASE WHEN kind IN ('mention','review') THEN analysis_voice_aspects_v1(body) END,
    CASE WHEN kind IN ('mention','review') THEN analysis_intelligence_labels_v1(kind,body) END
FROM (SELECT * FROM sales UNION ALL SELECT * FROM reviews UNION ALL SELECT * FROM mentions) data
LIMIT 100001
