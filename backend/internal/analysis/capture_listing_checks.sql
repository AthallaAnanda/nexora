WITH configured AS (
    SELECT c.workspace_id,c.profile,c.generation,c.platform,c.binding,p.account,p.stream,p.store_id,
           p.listing_reference,p.listing_review_profile,p.listing_review_binding,p.partner_product_id
    FROM source_connections c
    JOIN jsonb_to_recordset($3::jsonb) AS p(profile text,binding text,account text,stream text,store_id uuid,
        listing_reference text,listing_review_profile text,listing_review_binding text,partner_product_id text)
      ON p.profile=c.profile AND p.binding=c.binding
    WHERE c.workspace_id=$1 AND c.active AND NOT c.authorization_blocked
      AND p.stream IN ('orders','reviews','catalog','product_content')
      AND (c.synced_at IS NOT NULL OR p.stream='product_content')
), scoped_accounts AS (
    SELECT account,min(store_id::text)::uuid AS store_id
    FROM configured WHERE platform='shopee' GROUP BY account HAVING count(DISTINCT store_id)=1
), review_routes AS (
    SELECT c.platform,c.profile,c.generation,c.account,s.store_id,NULL::text AS listing_reference,
           NULL::text AS content_profile,NULL::text AS content_reference
    FROM configured c JOIN scoped_accounts s USING (account)
    WHERE c.platform='shopee' AND c.stream='reviews'
      AND 1=(SELECT count(*) FROM scoped_accounts other WHERE other.store_id=s.store_id)
    UNION ALL
    SELECT c.platform,r.profile,r.generation,c.account,c.store_id,c.listing_reference,c.profile,c.partner_product_id
    FROM configured c JOIN configured r ON r.platform=c.platform AND r.profile=c.listing_review_profile
      AND r.binding=c.listing_review_binding AND r.stream='reviews'
    WHERE c.platform IN ('tiktok_shop','tokopedia') AND c.stream='product_content'
), questions AS (
    SELECT c.platform,c.account,c.store_id,c.content_profile,
           coalesce(c.content_reference,e.source_listing_reference) AS content_reference,
           e.source_listing_reference AS listing_reference,t.topic,count(*)::int AS question_count,
           (array_agg(e.id ORDER BY e.published_at DESC NULLS LAST,e.id))[1:3] AS sample_ids
    FROM analysis_runs a
    JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    JOIN review_routes c ON c.platform=e.platform AND c.profile=e.source_key AND c.generation=e.source_generation
      AND (c.listing_reference IS NULL OR c.listing_reference=e.source_listing_reference)
    JOIN (VALUES
        ('size', '\m(berapa[[:space:]]+(ml|gram|gr|g|ukurannya|isinya)|ukuran(nya)?[[:space:]]+(berapa|apa[[:space:]]+saja)|isi(nya)?[[:space:]]+berapa)\M'),
        ('usage', '\m((bagaimana|gimana)[[:space:]]+cara[[:space:]]+(pakai(nya)?|memakai|menggunakan|penggunaan|pemakaian)|(cara[[:space:]]+(pakai(nya)?|penggunaan(nya)?|pemakaian(nya)?)|pakainya)[[:space:]]+(bagaimana|gimana)|(dipakai|pakainya)[[:space:]]+(kapan|berapa[[:space:]]+kali))\M'),
        ('composition', '\m((komposisi|bahan|kandungan)(nya)?[[:space:]]+apa([[:space:]]+saja)?|apa[[:space:]]+saja[[:space:]]+(komposisi|bahan|kandungan)(nya)?|(terbuat[[:space:]]+dari|mengandung)[[:space:]]+apa)\M')
    ) t(topic,pattern) ON e.body ~* t.pattern
    WHERE a.workspace_id=$1 AND a.id=$2 AND e.kind='review'
      AND e.happened_on BETWEEN a.from_date AND a.through_date
      AND e.source_listing_reference IS NOT NULL
    GROUP BY c.platform,c.account,c.store_id,c.content_profile,c.content_reference,e.source_listing_reference,t.topic HAVING count(*)>=2
), listing AS (
    SELECT q.*,s.name AS store_name,p.id AS product_id,p.name AS product_name,mapped.sku,
           CASE WHEN v.packaging->>'unit' IN ('ml','g') AND v.packaging->>'units_per_pack'='1'
                 AND v.packaging->>'tester'='false' THEN v.packaging->>'amount_per_unit' END AS amount,
           v.packaging->>'unit' AS unit
    FROM questions q
    JOIN store_connections s ON s.workspace_id=$1 AND s.id=q.store_id AND s.platform=q.platform AND s.status='active'
    JOIN LATERAL (
        SELECT min(l.product_id::text)::uuid AS product_id,
               CASE WHEN count(DISTINCT l.variant_id)=1 THEN min(l.variant_id::text)::uuid END AS variant_id,
               CASE WHEN count(*)=1 THEN min(l.sku) END AS sku
        FROM catalog_listings l WHERE l.workspace_id=s.workspace_id AND l.store_id=s.id
          AND l.external_listing_id=q.listing_reference AND l.archived_at IS NULL
        HAVING count(DISTINCT l.product_id)=1
    ) mapped ON true
    JOIN catalog_products p ON p.workspace_id=s.workspace_id AND p.id=mapped.product_id AND p.archived_at IS NULL
    LEFT JOIN catalog_variants v ON v.workspace_id=p.workspace_id AND v.product_id=p.id AND v.id=mapped.variant_id
), content AS (
    SELECT l.*, snapshot.profile,snapshot.generation,snapshot.revision,snapshot.observed_at,snapshot.title,snapshot.description,
           snapshot.single_sku,
           attrs.fields AS attributes,attrs.body AS attribute_text,
           attrs.topic_values,attrs.topic_values_in_description
    FROM listing l
    LEFT JOIN LATERAL (
        SELECT current.profile,current.generation,current.revision,current.observed_at,
               nullif(left(coalesce(current.payload->>'item_name',current.payload->>'title'),600),'') AS title,
               nullif(left(coalesce(current.payload->>'description',current.payload->>'description_text'),4000),'') AS description,
               CASE WHEN l.platform='shopee' THEN current.payload->>'has_model'='false' AND current.payload->>'item_sku'=l.sku
                    WHEN jsonb_typeof(current.payload->'skus')='array' THEN
                        jsonb_array_length(current.payload->'skus')=1 AND current.payload#>>'{skus,0,seller_sku}'=l.sku
               END AS single_sku,
               coalesce(current.payload->'attribute_list',current.payload->'attributes') AS attributes
        FROM (
            SELECT c.profile,c.generation,r.revision,r.source_updated_at AS observed_at,r.payload
            FROM configured c JOIN source_records r ON r.workspace_id=c.workspace_id AND r.profile=c.profile
              AND r.generation=c.generation AND r.stream=c.stream AND r.source_id=l.content_reference
            WHERE c.platform=l.platform AND c.account=l.account
              AND ((l.platform='shopee' AND c.stream='catalog')
                OR (l.platform<>'shopee' AND c.stream='product_content' AND c.profile=l.content_profile))
            ORDER BY r.source_updated_at DESC,c.profile LIMIT 1
        ) current WHERE analysis_listing_content_visible(l.platform,current.payload)
    ) snapshot ON true
    CROSS JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object('name',f.name,'value',left(f.value,200)) ORDER BY f.pos,f.value_pos) AS fields,
               string_agg(left(f.value,200),' | ') AS body,
               count(*) FILTER (WHERE f.relevant) AS topic_values,
               count(*) FILTER (WHERE f.relevant AND
                   strpos(' ' || trim(regexp_replace(lower(snapshot.description),'[^[:alnum:]]+',' ','g')) || ' ',
                          ' ' || trim(regexp_replace(lower(f.value),'[^[:alnum:]]+',' ','g')) || ' ') > 0
               ) AS topic_values_in_description
        FROM (
            SELECT left(attr.name,150) AS name,
                   trim(concat_ws(' ',val.name,v.data->>'value_unit')) AS value,
                   CASE l.topic
                       WHEN 'usage' THEN trim(lower(attr.name)) IN
                           ('cara pakai','cara penggunaan','petunjuk penggunaan','petunjuk pemakaian','usage instructions','directions')
                       WHEN 'composition' THEN trim(lower(attr.name)) IN
                           ('komposisi','bahan','kandungan','bahan utama','ingredients','material')
                       ELSE false
                   END AS relevant,
                   a.pos,v.value_pos
            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(snapshot.attributes)='array'
                                           THEN snapshot.attributes ELSE '[]'::jsonb END) WITH ORDINALITY AS a(data,pos)
            CROSS JOIN LATERAL (SELECT coalesce(a.data->>'original_attribute_name',a.data->>'name') AS name,
                                      coalesce(a.data->'attribute_value_list',a.data->'values') AS entries) attr
            CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(attr.entries)='array'
                                                       THEN attr.entries ELSE '[]'::jsonb END) WITH ORDINALITY AS v(data,value_pos)
            CROSS JOIN LATERAL (SELECT coalesce(v.data->>'original_value_name',v.data->>'name') AS name) val
            WHERE nullif(attr.name,'') IS NOT NULL AND val.name ~ '[[:alnum:]]'
            ORDER BY relevant DESC NULLS LAST,a.pos,v.value_pos LIMIT 20
        ) f
    ) attrs
)
INSERT INTO analysis_listing_checks
    (workspace_id,run_id,store_id,store_name,product_id,product_name,platform,listing_reference,topic,question_count,sample_ids,
     content_reference,
     recommendation,size_label,content_profile,content_generation,content_revision,observed_at,title,description,attributes)
SELECT $1,$2,store_id,store_name,product_id,product_name,platform,listing_reference,topic,question_count,sample_ids,
       content_reference,
       CASE WHEN topic IN ('usage','composition') THEN CASE
                WHEN topic_values=0 THEN 'manual_review'
                WHEN topic_values=topic_values_in_description THEN 'attribute_in_description'
                ELSE 'review_description' END
            WHEN title IS NULL OR amount IS NULL THEN 'manual_review'
            WHEN analysis_listing_has_size(title,amount::numeric,unit) THEN 'size_in_title'
            WHEN single_sku AND title !~* '\m[0-9]+([.,][0-9]+)?[[:space:]]*(ml|gram|gr|g)\M'
             AND (analysis_listing_has_size(description,amount::numeric,unit) OR
                  analysis_listing_has_size(attribute_text,amount::numeric,unit)) THEN 'test_title'
            ELSE 'manual_review' END,
       CASE WHEN topic='size' THEN amount || ' ' || unit END,profile,generation,revision,observed_at,title,description,attributes
FROM content
