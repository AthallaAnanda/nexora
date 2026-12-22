ALTER TABLE analysis_evidence ADD COLUMN intelligence_labels text[];

GRANT SELECT (workspace_id,status) ON store_connections TO nexora_analysis;
CREATE POLICY analysis_discovery_store_scope ON store_connections FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());

CREATE FUNCTION analysis_intelligence_labels_v1(kind text, body text) RETURNS text[]
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN (
    WITH clauses AS (
        SELECT clause
        FROM regexp_split_to_table(lower(body), '[.!;,\n]+|(?<=\?)|\m(tapi|tetapi|namun|sedangkan)\M') clause
    ), cues AS (
        SELECT array_agg(DISTINCT rule.label ORDER BY rule.label) AS labels
        FROM clauses
        CROSS JOIN (VALUES
            ('mention','need-trial','\m(coba dulu|buat (nyoba|coba)|uji coba|sebelum beli (full size|ukuran besar))\M'),
            ('mention','need-travel','\m(buat|untuk|pas|dibawa)\M[[:space:]]+(dibawa[[:space:]]+)?(travel(l)?ing|bepergian|liburan|mudik)\M|\m(masuk|muat) (pouch|tas kecil)\M'),
            ('mention','need-budget','\m(budget terbatas|hemat biaya|sesuai budget|buat hemat)\M'),
            ('mention','need-gift','\m(buat|untuk)[[:space:]]+(hadiah|kado|hampers)\M'),
            ('mention','demand-mini','\m(minta|butuh|ingin|mau|pengen|mencari|cari)\M[[:space:]]+(ada[[:space:]]+)?((ukuran|varian)[[:space:]]+)?(mini|travel[ -]size)\M'),
            ('review','size-positive','\m(ukuran(nya)?|size|varian mini)\M[[:space:]]+(sangat[[:space:]]+)?(pas|ideal|praktis)\M'),
            ('review','size-negative','\m(ukuran(nya)?|size|varian mini)\M[[:space:]]+(terlalu[[:space:]]+(kecil|besar)|kekecilan|kebesaran)\M'),
            ('review','size-neutral','\m(ukuran(nya)?|size|varian mini)\M[[:space:]]+(standar|biasa saja)\M')
        ) AS rule(record_kind,label,phrase)
        WHERE rule.record_kind=kind AND (
            (clause ~ rule.phrase AND clause !~ '\m(tidak|tak|gak|ga|nggak|ngga|enggak|bukan|belum|jangan)\M')
            OR (rule.label='demand-mini' AND clause ~ '^[[:space:]]*ada[[:space:]]+((yang|yg|ukuran|varian)[[:space:]]+)?(mini|travel[ -]size)\M([[:space:]]+(ga|gak|nggak|ngga))?([[:space:]]+kak)?[[:space:]]*\?')
        )
    )
    SELECT CASE
        WHEN kind='mention' THEN coalesce(labels,ARRAY[]::text[])
            || CASE WHEN cardinality(array_remove(labels,'demand-mini'))>1 THEN ARRAY['need-overlap'] ELSE ARRAY[]::text[] END
        WHEN labels @> ARRAY['size-negative','size-positive'] THEN ARRAY['size-conflict']
        WHEN labels && ARRAY['size-positive'] THEN ARRAY['size-rated','size-positive']
        WHEN labels && ARRAY['size-negative'] THEN ARRAY['size-rated','size-negative']
        WHEN labels && ARRAY['size-neutral'] THEN ARRAY['size-rated','size-neutral']
        ELSE ARRAY[]::text[]
    END
    FROM cues
);
