WITH run AS (
    SELECT workspace_id,scope,timezone,from_date,through_date
    FROM analysis_runs WHERE workspace_id=$1 AND id=$2 AND scope IN ('business','combined')
), authorized AS (
    SELECT c.workspace_id,c.profile,c.generation,c.platform,p.account,p.stream,p.store_id,p.order_profile
    FROM run a JOIN source_connections c ON c.workspace_id=a.workspace_id
    JOIN jsonb_to_recordset($3::jsonb) AS p(profile text,binding text,account text,stream text,store_id uuid,order_profile text)
      ON p.profile=c.profile AND p.binding=c.binding
    WHERE c.active AND NOT c.authorization_blocked AND c.synced_at IS NOT NULL
), account_stores AS (
    SELECT platform,account, min(store_id::text)::uuid AS store_id
    FROM authorized WHERE stream='orders'
    GROUP BY platform,account
    HAVING count(DISTINCT store_id)=1
), order_records AS (
    SELECT c.account,c.profile,c.generation,c.platform,r.source_id,r.revision,r.source_updated_at,
           CASE WHEN c.platform='shopee' THEN r.payload->'item_list' ELSE r.payload->'line_items' END AS lines,
           nullif(coalesce(r.payload->>'order_status',r.payload->>'status'),'') AS status,
           CASE WHEN r.payload->>'create_time' ~ '^[0-9]{1,12}$'
                THEN to_timestamp((r.payload->>'create_time')::double precision) END AS created_at
    FROM authorized c JOIN source_records r USING (workspace_id,profile,generation,stream)
    WHERE c.stream='orders'
), orders AS (
    SELECT DISTINCT ON (r.platform,r.account,r.source_id) r.*
    FROM order_records r CROSS JOIN run a
    WHERE (r.created_at AT TIME ZONE a.timezone)::date BETWEEN a.from_date AND a.through_date
    ORDER BY r.platform,r.account,r.source_id,r.source_updated_at DESC,r.profile
    LIMIT 100001
), scoped_orders AS (
    SELECT o.*,s.id AS store_id,s.name AS store_name
    FROM orders o CROSS JOIN run a
    LEFT JOIN account_stores mapped USING (platform,account)
    LEFT JOIN store_connections s ON s.workspace_id=a.workspace_id AND s.id=mapped.store_id
      AND s.platform=o.platform AND s.status='active'
), cohort_orders AS MATERIALIZED (
    SELECT o.store_id,o.store_name,o.platform,o.profile,o.generation,o.source_id,o.revision,o.created_at,
           c.profile AS identity_profile,c.generation AS identity_generation,r.revision AS identity_revision,
           CASE WHEN r.revision IS NOT NULL THEN dense_rank() OVER (
               PARTITION BY o.store_id,o.profile,c.profile,c.generation ORDER BY r.payload->>'customer_ref'
           ) END AS customer_group
    FROM scoped_orders o
    LEFT JOIN authorized c ON c.platform=o.platform AND c.account=o.account AND c.stream='purchase_identity' AND c.order_profile=o.profile
      AND EXISTS (SELECT 1 FROM source_records r WHERE r.workspace_id=c.workspace_id AND r.profile=c.profile
          AND r.generation=c.generation AND r.stream=c.stream AND r.source_id=o.source_id
          AND r.payload->>'hidden'='false' AND r.payload->>'platform'=o.platform
          AND r.payload->>'customer_ref' ~ '^cust_[A-Za-z0-9_-]{16,120}$')
    LEFT JOIN source_records r ON r.workspace_id=c.workspace_id AND r.profile=c.profile AND r.generation=c.generation
      AND r.stream=c.stream AND r.source_id=o.source_id
    WHERE o.store_id IS NOT NULL AND (
        (o.platform='shopee' AND o.status='COMPLETED') OR (o.platform<>'shopee' AND o.status IN ('DELIVERED','COMPLETED')))
), capture_cohorts AS (
    INSERT INTO analysis_purchase_cohort_orders
        (workspace_id,run_id,store_id,store_name,platform,order_profile,order_generation,order_reference,
         order_revision,ordered_at,identity_profile,identity_generation,identity_revision,customer_group)
    SELECT $1,$2,store_id,store_name,platform,profile,generation,source_id,revision,created_at,
           identity_profile,identity_generation,identity_revision,customer_group
    FROM cohort_orders
), capture_cohort_count AS (
    UPDATE analysis_runs a SET inputs=a.inputs || jsonb_build_object('purchase_cohort_count',(SELECT count(*) FROM cohort_orders))
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.scope IN ('business','combined')
), order_items AS (
    SELECT o.platform,o.account,o.source_id,items.rows
    FROM scoped_orders o CROSS JOIN run a
    CROSS JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object(
            'line_id',item.line_id,'external_listing_id',item.external_id,'provider_variant_id',item.provider_variant_id,
            'sku',item.sku,'status',item.status,'ordered_quantity',item.ordered_quantity,
            'net_quantity',CASE WHEN o.status='CANCELLED' OR item.status='CANCELLED' THEN 0 END,
            'product_id',p.id,'product_name',p.name,'variant_name',v.name,'listing_revision',l.revision
        ) ORDER BY item.ordinal) AS rows
        FROM (
            SELECT line.ordinal,
                nullif(CASE WHEN o.platform='shopee' THEN line.data->>'order_item_id' ELSE line.data->>'id' END,'') AS line_id,
                nullif(CASE WHEN o.platform='shopee' THEN line.data->>'item_id' ELSE line.data->>'product_id' END,'') AS external_id,
                nullif(CASE WHEN o.platform='shopee' THEN nullif(line.data->>'model_id','0') ELSE line.data->>'sku_id' END,'') AS provider_variant_id,
                CASE WHEN o.platform='shopee' THEN coalesce(nullif(line.data->>'model_sku',''),
                    CASE WHEN coalesce(line.data->>'model_id','0')='0' THEN nullif(line.data->>'item_sku','') END)
                    ELSE nullif(line.data->>'seller_sku','') END AS sku,
                nullif(line.data->>'display_status','') AS status,
                CASE WHEN o.platform<>'shopee' THEN 1
                     WHEN line.data->>'model_quantity_purchased' ~ '^[1-9][0-9]{0,8}$'
                         THEN (line.data->>'model_quantity_purchased')::int END AS ordered_quantity
            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.lines)='array' THEN o.lines ELSE '[]' END)
                 WITH ORDINALITY AS line(data,ordinal)
            WHERE jsonb_typeof(line.data)='object'
        ) item
        LEFT JOIN catalog_listings l ON l.workspace_id=a.workspace_id AND l.store_id=o.store_id
          AND l.external_listing_id=item.external_id AND l.sku=item.sku AND l.archived_at IS NULL
        LEFT JOIN catalog_products p ON p.workspace_id=a.workspace_id AND p.id=l.product_id AND p.archived_at IS NULL
        LEFT JOIN catalog_variants v ON v.workspace_id=a.workspace_id AND v.product_id=p.id AND v.id=l.variant_id
    ) items
), capture_reconciliation AS (
    INSERT INTO analysis_order_reconciliation
        (workspace_id,run_id,order_profile,order_reference,line_id,profile,generation,revision,
         as_of,fulfilled_quantity,physical_returned_quantity,evidence_reference)
    SELECT $1,$2,o.profile,o.source_id,reconciled.line_id,c.profile,c.generation,r.revision,
           (r.payload->>'as_of')::timestamptz,reconciled.fulfilled_quantity,
           reconciled.physical_returned_quantity,reconciled.evidence_reference
    FROM scoped_orders o
    JOIN order_items items USING (platform,account,source_id)
    JOIN authorized c ON c.platform=o.platform AND c.account=o.account AND c.stream='reconciliation' AND c.order_profile=o.profile
    JOIN source_records r ON r.workspace_id=c.workspace_id AND r.profile=c.profile AND r.generation=c.generation
      AND r.stream=c.stream AND r.source_id=o.source_id
    CROSS JOIN LATERAL jsonb_to_recordset(r.payload->'items') AS reconciled(
        line_id text,sku text,ordered_quantity integer,fulfilled_quantity integer,physical_returned_quantity integer,evidence_reference text)
    JOIN LATERAL (
        SELECT candidate FROM (
            SELECT line AS candidate,count(*) OVER () AS matches
            FROM jsonb_array_elements(items.rows) line
            WHERE line->>'line_id'=reconciled.line_id
        ) order_lines WHERE matches=1
    ) matched ON matched.candidate->>'sku'=reconciled.sku
      AND matched.candidate->>'ordered_quantity'=reconciled.ordered_quantity::text
      AND matched.candidate->>'status' IS DISTINCT FROM 'CANCELLED'
    WHERE ((o.platform='shopee' AND o.status='COMPLETED') OR (o.platform<>'shopee' AND o.status IN ('DELIVERED','COMPLETED')))
      AND r.payload->>'platform'=o.platform AND r.payload->>'hidden'='false'
      AND (r.payload->>'as_of')::timestamptz >= o.source_updated_at
), cases AS (
    SELECT DISTINCT ON (r.platform,r.account,r.source_id) r.*,o.store_id,o.store_name
    FROM (
        SELECT c.account,c.profile,c.generation,c.platform,r.source_id,r.revision,r.source_updated_at,
               coalesce(r.payload->>'order_sn',r.payload->>'order_id') AS order_reference,
               nullif(coalesce(r.payload->>'status',r.payload->>'return_status'),'') AS status,
               coalesce(r.payload->>'return_refund_type',r.payload->>'return_type') AS case_type,
               CASE WHEN r.payload->>'create_time' ~ '^[0-9]{1,12}$'
                    THEN to_timestamp((r.payload->>'create_time')::double precision) END AS created_at,
               CASE WHEN c.platform='shopee' THEN r.payload->>'refund_amount' ELSE r.payload#>>'{refund_amount,refund_total}' END AS amount,
               coalesce(r.payload->>'currency',r.payload#>>'{refund_amount,currency}') AS currency,
               CASE WHEN c.platform='shopee' THEN r.payload->'item' ELSE r.payload->'return_line_items' END AS lines,
               CASE WHEN c.platform='shopee' AND r.payload->>'return_delivered_at' ~ '^[1-9][0-9]{0,11}$'
                    THEN to_timestamp((r.payload->>'return_delivered_at')::double precision) END AS return_delivered_at
        FROM authorized c JOIN source_records r USING (workspace_id,profile,generation,stream)
        WHERE c.stream='returns'
    ) r
    JOIN scoped_orders o ON o.platform=r.platform AND o.account=r.account AND o.source_id=r.order_reference
    ORDER BY r.platform,r.account,r.source_id,r.source_updated_at DESC,r.profile
    LIMIT 100001
), case_items AS (
    SELECT c.platform,c.account,c.source_id,items.rows
    FROM cases c
    JOIN order_items o ON o.platform=c.platform AND o.account=c.account AND o.source_id=c.order_reference
    CROSS JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object(
            'case_line_id',item.case_line_id,'order_line_reference',item.order_line_reference,'order_line_id',matched.line->>'line_id',
            'external_listing_id',coalesce(matched.line->>'external_listing_id',item.listing_id),
            'provider_variant_id',coalesce(matched.line->>'provider_variant_id',item.variant_id),
            'sku',coalesce(matched.line->>'sku',item.sku),
            'requested_quantity',item.requested_quantity,
            'refund_amount',CASE WHEN item.amount ~ '^[0-9]{1,18}(\.[0-9]{1,8})?$' THEN item.amount END,
            'currency',CASE WHEN item.currency ~ '^[A-Z]{3}$' THEN item.currency END,
            'linked',matched.line IS NOT NULL,
            'product_id',matched.line->>'product_id','product_name',matched.line->>'product_name',
            'variant_name',matched.line->>'variant_name','listing_revision',matched.line->'listing_revision'
        ) ORDER BY item.ordinal) AS rows
        FROM (
            SELECT source.ordinal,nullif(source.data->>'return_line_item_id','') AS case_line_id,
                   nullif(source.data->>'order_line_item_id','') AS order_line_reference,
                   nullif(source.data->>'sub_order_line_item_id','') AS sub_line_reference,
                   nullif(source.data->>'item_id','') AS listing_id,
                   CASE WHEN c.platform='shopee' THEN nullif(nullif(source.data->>'model_id',''),'0')
                        ELSE nullif(source.data->>'sku_id','') END AS variant_id,
                   nullif(source.data->>'model_id','') IS NOT NULL AS variant_reported,
                   coalesce(nullif(source.data->>'variation_sku',''),
                       CASE WHEN source.data->>'model_id'='0' THEN nullif(source.data->>'item_sku','') END) AS sku,
                   CASE WHEN c.platform='shopee' AND source.data->>'amount' ~ '^[1-9][0-9]{0,8}$'
                        THEN (source.data->>'amount')::int END AS requested_quantity,
                   CASE WHEN c.platform='shopee' THEN source.data->>'refund_amount'
                        ELSE source.data#>>'{refund_amount,refund_total}' END AS amount,
                   CASE WHEN c.platform='shopee' THEN c.currency ELSE source.data#>>'{refund_amount,currency}' END AS currency
            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.lines)='array' THEN c.lines ELSE '[]' END)
                 WITH ORDINALITY AS source(data,ordinal)
            WHERE jsonb_typeof(source.data)='object'
        ) item
        LEFT JOIN LATERAL (
            SELECT match.line FROM (
                SELECT line,count(*) OVER () AS candidates
                FROM jsonb_array_elements(o.rows) line
                WHERE CASE WHEN c.platform='shopee' THEN
                     line->>'external_listing_id'=item.listing_id
                     AND (NOT item.variant_reported OR line->>'provider_variant_id' IS NOT DISTINCT FROM item.variant_id)
                     AND (item.sku IS NULL OR line->>'sku'=item.sku)
                ELSE line->>'line_id'=item.order_line_reference AND item.sub_line_reference IS NULL
                     AND (item.variant_id IS NULL OR line->>'provider_variant_id'=item.variant_id)
                END
            ) match WHERE candidates=1
        ) matched ON true
    ) items
)
INSERT INTO analysis_commerce_evidence
    (workspace_id,run_id,stream,platform,profile,generation,revision,reference,order_reference,
     status,created_at,updated_at,case_type,refund_amount,currency,store_id,store_name,order_items,case_items,return_delivered_at)
SELECT $1,$2,stream,platform,profile,generation,revision,reference,order_reference,
       status,created_at,updated_at,case_type,refund_amount,currency,store_id,store_name,order_items,case_items,return_delivered_at
FROM (
    SELECT 'orders' AS stream,o.platform,o.profile,o.generation,o.revision,o.source_id AS reference,o.source_id AS order_reference,
           o.status,o.created_at,o.source_updated_at AS updated_at,NULL::text AS case_type,NULL::text AS refund_amount,NULL::text AS currency,
           o.store_id,o.store_name,items.rows AS order_items,NULL::jsonb AS case_items,NULL::timestamptz AS return_delivered_at
    FROM scoped_orders o JOIN order_items items USING (platform,account,source_id)
    UNION ALL
    SELECT 'returns',c.platform,c.profile,c.generation,c.revision,c.source_id,c.order_reference,c.status,c.created_at,c.source_updated_at,c.case_type,
           CASE WHEN c.amount ~ '^[0-9]{1,18}(\.[0-9]{1,8})?$' THEN c.amount END,
           CASE WHEN c.currency ~ '^[A-Z]{3}$' THEN c.currency END,c.store_id,c.store_name,NULL::jsonb,items.rows,c.return_delivered_at
    FROM cases c JOIN case_items items USING (platform,account,source_id)
) evidence
LIMIT 100001
