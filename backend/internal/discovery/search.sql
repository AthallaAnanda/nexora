WITH allowed AS MATERIALIZED (
    SELECT a.workspace_id,a.id,a.from_date,a.through_date,a.timezone,a.dataset_mode,a.scope
    FROM analysis_runs a
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.status='completed' AND a.scope IN ('market','combined')
      AND coalesce((a.inputs->>'evidence_count')::bigint,0) = (
          SELECT count(*) FROM analysis_evidence e WHERE e.workspace_id=a.workspace_id AND e.run_id=a.id
      )
), semantic AS MATERIALIZED (
    SELECT scores.* FROM allowed a CROSS JOIN LATERAL discovery_embedding_scores(a.workspace_id,a.id,$12::real[],$13::double precision) scores
), records AS (
    SELECT e.id,e.platform,e.reference,e.happened_on,e.published_at,e.source_url,e.content_type,
           e.thread_reference,e.product_id,e.product_name,e.body,e.store_id AS evidence_store_id,
           CASE WHEN task.id IS NOT NULL THEN jsonb_build_object(
               'id',task.id,'store_id',task.store_id,'store_name',task_store.name,'assignee_id',task.assignee_id,
               'assignee_name',task_user.display_name,'revision',task.revision,
               'status',CASE WHEN provider.reply IS NOT NULL THEN 'closed'
                   WHEN task.status='assigned' AND task_store.status='archived' THEN 'needs_reassignment' ELSE task.status END
           ) END AS assignment,
           discovery_effective_response(response,provider.reply) AS first_response,
           discovery_response_summary(response) AS manual_response,
           review.intent AS reviewed_intent,review.reason AS review_reason,coalesce(review.revision,0) AS intent_revision,
           lower(e.body) AS text,
           ' '||btrim(regexp_replace(lower(concat_ws(' ',e.body,e.product_name)), '[^[:alnum:]#]+',' ','g'))||' ' AS searchable,
           ' '||btrim(regexp_replace(lower(e.body), '[^[:alnum:]#]+',' ','g'))||' ' AS quote
    FROM allowed a JOIN analysis_evidence e ON e.workspace_id=a.workspace_id AND e.run_id=a.id
    LEFT JOIN conversation_tasks task ON task.workspace_id=e.workspace_id AND task.source_platform=e.platform
      AND task.source_key=(CASE WHEN e.source_stream IS NULL THEN 'csv:' ELSE 'connector:' END)||e.source_key
      AND task.source_generation=e.source_generation AND task.source_reference=e.reference
    LEFT JOIN LATERAL (SELECT discovery_provider_first_response(task) AS reply) provider ON true
    LEFT JOIN discovery_first_responses response ON response.workspace_id=task.workspace_id AND response.task_id=task.id
      AND EXISTS (SELECT 1 FROM analysis_evidence linked WHERE linked.workspace_id=task.workspace_id
                  AND linked.run_id=task.run_id AND linked.id=task.evidence_id)
    LEFT JOIN store_connections task_store ON task_store.workspace_id=task.workspace_id AND task_store.id=task.store_id
    LEFT JOIN identity_users task_user ON task_user.id=task.assignee_id
    LEFT JOIN LATERAL (
        SELECT v.intent,v.reason,v.revision FROM discovery_intent_reviews v
        WHERE v.workspace_id=e.workspace_id AND v.platform=e.platform AND v.source_key=e.source_key
          AND v.source_generation=e.source_generation AND v.reference=e.reference
        ORDER BY v.revision DESC LIMIT 1
    ) review ON true
    WHERE e.kind='mention' AND e.body ~ '[^[:space:]]'
      AND e.happened_on BETWEEN greatest(a.from_date,$3::date) AND least(a.through_date,$4::date)
      AND ($5::text='' OR e.platform=$5)
), matches AS (
    SELECT r.*, NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements($6::jsonb) g
        WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(g.value) term
                          WHERE strpos(r.quote,' '||term||' ')>0)
    ) AS quote_match,
    matching.lexical,
    semantic.similarity,
    CASE WHEN semantic.similarity IS NULL THEN 'lexical'
         WHEN matching.lexical THEN 'both' ELSE 'semantic' END AS matched_by,
    coalesce(r.reviewed_intent,classified.intent) AS intent,classified.cue
    FROM records r
    LEFT JOIN semantic ON semantic.evidence_id=r.id
    CROSS JOIN LATERAL (
        SELECT NOT EXISTS (SELECT 1 FROM jsonb_array_elements($6::jsonb) g
            WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(g.value) term
                              WHERE strpos(r.searchable,' '||term||' ')>0)) AS lexical
    ) matching
    LEFT JOIN LATERAL (
        SELECT rule.intent,substring(r.text FROM rule.pattern) AS cue
        FROM (VALUES
            (1,'service','\m(?:(?:belum|blm|nggak|gak|ga|tidak)\s+(?:dikirim|sampai|datang|nyampe)|pesanan\s+(?:salah|rusak|hilang|belum|blm)|barang\s+(?:salah|rusak|hilang)|refund|retur|resi)\M'),
            (2,'promotion','\m(?:give[ -]?away|gratisan|komen\s+(?:biar|untuk)\s+menang|bagi[ -]bagi\s+hadiah)\M'),
            (3,'inactive','\m(?:(?:udah|dah|sudah)\s+(?:dapet|dapat|ketemu|beli|checkout|co)|nggak\s+jadi|gak\s+jadi|ga\s+jadi|tidak\s+jadi|batal\s+beli)\M'),
            (4,'inactive','\m(?:nggak|gak|ga|tidak|bukan)\s+(?:mau|pengen|ingin|butuh|nyari|cari|minta)\M'),
            (5,'purchase','\m(?:spill\s+link|link\s+(?:dong|beli|pembelian)|minta\s+link|beli\s+(?:di mana|dimana)|ada\s+stok|stok\s+ada|ready\s+stok|harga\s+berapa|berapa\s+harga)\M'),
            (6,'consideration','\m(?:rekomen(?:dasi)?|saran|nyari|cari|butuh|mau\s+(?:coba|nyoba|beli)|pengen\s+(?:coba|nyoba|beli)|ada\s+(?:yang|yg|ukuran|varian)\s+(?:mini|kecil)|ukuran\s+kecil)\M')
        ) rule(priority,intent,pattern)
        WHERE r.text ~ rule.pattern
        ORDER BY rule.priority
        LIMIT 1
    ) classified ON true
    WHERE (matching.lexical OR semantic.similarity IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM unnest($7::text[]) term WHERE strpos(r.quote,' '||term||' ')>0)
), eligible AS MATERIALIZED (
    SELECT m.* FROM matches m
    WHERE m.intent IS NOT NULL AND ($8::text='' OR m.intent=$8)
      AND ($9::boolean OR m.intent IN ('service','purchase','consideration'))
      AND ($11::text='' OR coalesce(m.assignment->>'status','unassigned')=$11)
), page AS (
    SELECT m.*,
       CASE m.intent WHEN 'service' THEN 1 WHEN 'purchase' THEN 2 WHEN 'consideration' THEN 3 ELSE 4 END AS priority,
       CASE WHEN m.quote_match THEN 1 WHEN m.matched_by='both' THEN 2 ELSE 3 END AS match_priority
    FROM eligible m
    ORDER BY priority,match_priority,m.similarity DESC NULLS LAST,(m.product_id IS NOT NULL) DESC,m.happened_on DESC,m.published_at DESC NULLS LAST,m.id DESC
    LIMIT 20 OFFSET $10::int
), results AS (
    SELECT p.*, coalesce((
        SELECT jsonb_agg(to_jsonb(skus) ORDER BY skus.store_name,skus.sku,skus.variant_name)
        FROM (
            SELECT DISTINCT s.store_name,l.sku,l.variant_name
            FROM allowed a JOIN analysis_opportunity_listings l ON l.workspace_id=a.workspace_id AND l.run_id=a.id
            JOIN analysis_opportunity_stores s ON s.workspace_id=l.workspace_id AND s.run_id=l.run_id AND s.store_id=l.store_id
            JOIN store_connections current_store ON current_store.workspace_id=s.workspace_id AND current_store.id=s.store_id
            CROSS JOIN LATERAL (SELECT analysis_opportunity_store_status(s) AS status) visible
            WHERE l.product_id=p.product_id AND current_store.status='active' AND visible.status IN ('manual','ready')
              AND analysis_opportunity_verified(l,s,visible.status)
            ORDER BY s.store_name,l.sku,l.variant_name
            LIMIT 5
        ) skus
    ),'[]') AS candidates
    FROM page p
)
SELECT jsonb_build_object(
    'run',to_jsonb(allowed)-'workspace_id',
    'total',(SELECT count(*) FROM eligible),
    'records',coalesce((SELECT jsonb_agg(to_jsonb(r)-'priority'-'match_priority'-'lexical'-'searchable'-'quote'-'text'-'reviewed_intent'
          ORDER BY r.priority,r.match_priority,r.similarity DESC NULLS LAST,(r.product_id IS NOT NULL) DESC,r.happened_on DESC,r.published_at DESC NULLS LAST,r.id DESC)
          FROM results r),'[]')
)
FROM allowed
