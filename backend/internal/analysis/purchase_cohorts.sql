WITH allowed AS MATERIALIZED (
    SELECT a.workspace_id,a.id,a.from_date,a.through_date,a.timezone,a.scope,
           (a.inputs->>'purchase_cohort_count')::integer AS expected
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND a.scope IN ('business','combined')
), visible AS MATERIALIZED (
    SELECT e.id,e.platform,e.store_id,e.store_name,e.order_profile,e.order_reference,e.order_revision,e.ordered_at,e.customer_group
    FROM allowed a JOIN analysis_purchase_cohort_orders e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
), stores AS (
    SELECT store_id,store_name,platform,order_profile,count(*) AS eligible_orders,count(customer_group) AS linked_orders
    FROM visible GROUP BY store_id,store_name,platform,order_profile
), customers AS (
    SELECT store_id,order_profile,customer_group,count(*) AS orders
    FROM visible WHERE customer_group IS NOT NULL GROUP BY store_id,order_profile,customer_group
), cohorts AS (
    SELECT s.*,count(c.customer_group) AS customers,
           count(*) FILTER (WHERE c.orders=1) AS single_order_customers,
           count(*) FILTER (WHERE c.orders>1) AS repeat_customers,
           coalesce(sum(c.orders) FILTER (WHERE c.orders>1),0) AS repeat_orders
    FROM stores s LEFT JOIN customers c USING (store_id,order_profile)
    GROUP BY s.store_id,s.store_name,s.platform,s.order_profile,s.eligible_orders,s.linked_orders
), page AS (
    SELECT v.id,v.order_reference,v.order_revision,v.ordered_at,v.customer_group
    FROM visible v JOIN customers c USING (store_id,order_profile,customer_group)
    WHERE v.store_id=$3 AND v.order_profile=$4 AND v.id>$6
      AND (($5='single' AND c.orders=1) OR ($5='repeat' AND c.orders>1))
    ORDER BY v.id LIMIT 51
)
SELECT jsonb_build_object(
    'run',to_jsonb(a)-'workspace_id'-'expected',
    'ready',a.expected IS NOT NULL,
    'cohorts',coalesce((SELECT jsonb_agg(to_jsonb(cohorts) ORDER BY store_name,order_profile) FROM cohorts),'[]'),
    'orders',coalesce((SELECT jsonb_agg(to_jsonb(item) ORDER BY id) FROM (SELECT * FROM page LIMIT 50) item),'[]'),
    'next',(SELECT CASE WHEN count(*)>50 THEN (array_agg(id ORDER BY id))[50]::text END FROM page)
)
FROM allowed a
WHERE coalesce(a.expected,0)=(SELECT count(*) FROM visible)
