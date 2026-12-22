ALTER TABLE analysis_evidence ADD COLUMN voice_aspects text[];

-- Conservative Indonesian phrase rules. Each cue is counted once per record.
-- Split contrasting clauses so an explicit negation does not cross into another aspect.
CREATE FUNCTION analysis_voice_aspects_v1(body text) RETURNS text[]
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN ARRAY(
    SELECT DISTINCT rules.aspect
    FROM regexp_split_to_table(lower(body), '[.!?;,\n]+|\m(tapi|tetapi|namun|sedangkan)\M') clause
    CROSS JOIN (VALUES
        ('texture-praise', '\mtekstur\M[[:space:]]+(nya[[:space:]]+)?(sangat[[:space:]]+)?(ringan|lembut|halus|enak|bagus)\M|\mteksturnya\M[[:space:]]+(sangat[[:space:]]+)?(ringan|lembut|halus|enak|bagus)\M|\m(suka|senang)\M[[:space:]]+(dengan[[:space:]]+)?tekstur(nya)?\M', true),
        ('packaging-leak', '\m(tutup(nya)?|botol(nya)?|kemasan(nya)?)\M.{0,24}\m(bocor|rembes)\M|\m(bocor|rembes)\M.{0,18}\m(tutup|botol|kemasan)\M', true),
        ('price-motivation', '\m(beli|pilih|checkout)\M[[:space:]]+karena[[:space:]]+(harga(nya)?[[:space:]]+)?(murah|terjangkau|diskon|promo)\M', true),
        ('avoid-purchase', '\mkapok\M[[:space:]]+(beli|checkout)\M', true),
        ('avoid-purchase', '\m(tidak|gak|nggak|enggak|tak)\M[[:space:]]+(mau|akan)[[:space:]]+(beli|checkout)\M', false),
        ('variant-request', '\m(minta|butuh|ingin|mau|pengen|harap)\M[[:space:]]+(ada[[:space:]]+)?(varian|ukuran|warna|aroma)\M', true),
        ('return-intent', '\m(mau|ingin|pengen|hendak)\M[[:space:]]+(retur|return|mengembalikan)\M', true)
    ) AS rules(aspect, phrase, exclude_negation)
    WHERE clause ~ rules.phrase
      AND (NOT rules.exclude_negation OR clause !~ '\m(tidak|tak|gak|ga|nggak|ngga|enggak|gatau|bukan|belum|kurang|jangan)\M')
    ORDER BY rules.aspect
);
