WITH completed AS (
    SELECT a.id,a.workspace_id,(a.inputs->>'commerce_count')::bigint AS expected
    FROM analysis_runs a WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed'
), visible AS (
    SELECT e.id,e.stream,e.platform,e.profile,e.revision,e.reference,e.order_reference,
           e.status,e.created_at,e.updated_at,e.case_type,e.refund_amount,e.currency,e.store_id,e.store_name,e.order_items,e.case_items,
           e.return_delivered_at
    FROM completed a JOIN analysis_commerce_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
), scoped AS (
    SELECT * FROM visible
    WHERE ($5::uuid IS NULL OR
        coalesce(order_items,case_items) @> jsonb_build_array(jsonb_build_object('product_id',$5::uuid)))
      AND ($6::uuid IS NULL OR store_id=$6)
), totals AS (
    SELECT count(*) FILTER (WHERE stream='orders') AS orders,
           count(status) FILTER (WHERE stream='orders') AS statuses,
           count(*) FILTER (WHERE stream='orders' AND status='CANCELLED') AS cancelled,
           count(*) FILTER (WHERE stream='returns') AS cases,
           count(return_delivered_at) AS delivered_return_cases,
           count(*) FILTER (WHERE stream='orders' AND
             coalesce(jsonb_array_length(order_items),0)=0) AS orders_without_lines
    FROM scoped
), order_lines AS MATERIALIZED (
    SELECT o.id,item.ordinal,
           CASE WHEN o.status='CANCELLED' OR item.data->>'status'='CANCELLED' THEN 0
                ELSE r.fulfilled_quantity-r.physical_returned_quantity END AS net_quantity,
           r.fulfilled_quantity,r.physical_returned_quantity,r.evidence_reference,r.as_of,r.profile,r.revision
    FROM scoped o
    CROSS JOIN LATERAL jsonb_array_elements(o.order_items) WITH ORDINALITY AS item(data,ordinal)
    LEFT JOIN analysis_order_reconciliation r ON r.workspace_id=$1 AND r.run_id=$2
      AND r.order_profile=o.profile AND r.order_reference=o.reference AND r.line_id=item.data->>'line_id'
      AND o.status IS DISTINCT FROM 'CANCELLED' AND item.data->>'status' IS DISTINCT FROM 'CANCELLED'
    WHERE o.stream='orders' AND ($5::uuid IS NULL OR item.data->>'product_id'=$5::text)
), net_totals AS (
    SELECT count(*) AS lines,count(net_quantity) AS covered_lines,sum(net_quantity)::text AS covered_units,
           min(as_of) AS earliest_cutoff,max(as_of) AS latest_cutoff
    FROM order_lines
), page AS (
    SELECT * FROM scoped WHERE id > $4 AND (
        ($3='orders' AND stream='orders') OR ($3='cancelled' AND stream='orders' AND status='CANCELLED')
        OR ($3='cases' AND stream='returns') OR ($3='delivered' AND return_delivered_at IS NOT NULL))
    ORDER BY id LIMIT 51
), page_order_items AS (
    SELECT p.id,jsonb_agg(item.data || jsonb_build_object('net_quantity',l.net_quantity)
        || CASE WHEN l.as_of IS NULL THEN '{}'::jsonb ELSE jsonb_build_object(
            'reconciliation',jsonb_build_object('fulfilled_quantity',l.fulfilled_quantity,
                'physical_returned_quantity',l.physical_returned_quantity,'evidence_reference',l.evidence_reference,
                'as_of',l.as_of,'source_profile',l.profile,'source_revision',l.revision)
        ) END ORDER BY item.ordinal) AS rows
    FROM page p
    CROSS JOIN LATERAL jsonb_array_elements(p.order_items) WITH ORDINALITY AS item(data,ordinal)
    JOIN order_lines l ON l.id=p.id AND l.ordinal=item.ordinal
    GROUP BY p.id
), items_for_page AS (
    SELECT p.id,stream,platform,profile,revision,reference,order_reference,status,created_at,updated_at,case_type,store_id,store_name,return_delivered_at,
        CASE WHEN $5::uuid IS NULL THEN refund_amount END AS refund_amount,
        CASE WHEN $5::uuid IS NULL THEN currency END AS currency,
        orders.rows AS order_items,cases.rows AS case_items
    FROM page p LEFT JOIN page_order_items orders ON orders.id=p.id
    CROSS JOIN LATERAL (
        SELECT jsonb_agg(item.data ORDER BY item.ordinal) AS rows
        FROM jsonb_array_elements(p.case_items) WITH ORDINALITY AS item(data,ordinal)
        WHERE $5::uuid IS NULL OR item.data->>'product_id'=$5::text
    ) cases
)
SELECT CASE WHEN a.expected IS DISTINCT FROM (SELECT count(*) FROM visible) THEN
    jsonb_build_object('state',CASE WHEN a.expected IS NULL THEN 'unavailable' ELSE 'access_revoked' END)
    WHEN totals.orders=0 THEN jsonb_build_object('state','unavailable')
    ELSE jsonb_build_object(
        'state','available',
        'orders',totals.orders,
        'orders_with_status',totals.statuses,
        'cancelled',CASE WHEN totals.statuses>0 THEN totals.cancelled END,
        'cases',nullif(totals.cases,0),
        'delivered_return_cases',nullif(totals.delivered_return_cases,0),
        'net_units',jsonb_build_object(
            'units',CASE WHEN net_totals.lines=net_totals.covered_lines AND totals.orders_without_lines=0
                         THEN net_totals.covered_units END,
            'covered_units',net_totals.covered_units,
            'lines',net_totals.lines,
            'covered_lines',net_totals.covered_lines,
            'orders_without_lines',totals.orders_without_lines,
            'earliest_cutoff',net_totals.earliest_cutoff,
            'latest_cutoff',net_totals.latest_cutoff
        ),
        'records',coalesce((SELECT jsonb_agg(to_jsonb(records)-'id' ORDER BY id)
                            FROM (SELECT * FROM items_for_page ORDER BY id LIMIT 50) records),'[]'),
        'next',CASE WHEN (SELECT count(*) FROM page)>50 THEN (SELECT id::text FROM page ORDER BY id OFFSET 49 LIMIT 1) END)
    END
FROM completed a CROSS JOIN totals CROSS JOIN net_totals
