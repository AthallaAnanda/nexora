CREATE TABLE analysis_listing_checks (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    id bigint GENERATED ALWAYS AS IDENTITY,
    store_id uuid NOT NULL,
    store_name text NOT NULL,
    product_id uuid NOT NULL,
    product_name text NOT NULL,
    listing_reference text NOT NULL,
    question_count integer NOT NULL CHECK (question_count>=2),
    sample_ids bigint[] NOT NULL CHECK (cardinality(sample_ids) BETWEEN 2 AND 3),
    recommendation text NOT NULL CHECK (recommendation IN ('test_title','size_in_title','manual_review')),
    size_label text,
    content_profile text,
    content_generation bigint,
    content_revision bigint,
    observed_at timestamptz,
    title text,
    description text,
    attributes jsonb,
    PRIMARY KEY (workspace_id,run_id,id),
    UNIQUE (workspace_id,run_id,store_id,listing_reference),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE analysis_listing_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_listing_checks FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON analysis_listing_checks TO nexora_analysis;

CREATE POLICY analysis_listing_checks_capture ON analysis_listing_checks FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace());

CREATE POLICY analysis_listing_checks_visible ON analysis_listing_checks FOR SELECT TO nexora_analysis USING (
    workspace_id=analysis_workspace() AND (content_profile IS NULL OR EXISTS (
        SELECT 1 FROM source_connections c
        JOIN source_records r USING (workspace_id,profile,generation)
        WHERE c.workspace_id=analysis_listing_checks.workspace_id AND c.profile=analysis_listing_checks.content_profile
          AND c.generation=analysis_listing_checks.content_generation
          AND c.platform='shopee' AND c.active AND NOT c.authorization_blocked
          AND r.stream='catalog' AND r.source_id=analysis_listing_checks.listing_reference AND r.payload->>'item_status'='NORMAL'
          AND NOT EXISTS (
              SELECT 1 FROM source_record_revisions h
              WHERE h.workspace_id=r.workspace_id AND h.profile=r.profile AND h.generation=r.generation
                AND h.stream=r.stream AND h.source_id=r.source_id AND h.revision > analysis_listing_checks.content_revision
                AND h.payload->>'item_status' IS DISTINCT FROM 'NORMAL')
    ))
);

CREATE POLICY analysis_review_authorization ON analysis_evidence AS RESTRICTIVE FOR SELECT
    USING (kind<>'review' OR EXISTS (
        SELECT 1 FROM source_connections c
        WHERE c.workspace_id=analysis_evidence.workspace_id AND c.profile=analysis_evidence.source_key
          AND c.generation=analysis_evidence.source_generation AND c.active AND NOT c.authorization_blocked
    ));

CREATE FUNCTION analysis_listing_has_size(body text, amount numeric, unit text) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN EXISTS (
    SELECT 1 FROM regexp_matches(lower(body), '\m([0-9]{1,7}(?:[.,][0-9]{1,3})?)[[:space:]]*(ml|gram|gr|g)\M', 'g') AS token
    WHERE replace(token[1],',','.')::numeric=amount
      AND (CASE WHEN token[2]='ml' THEN 'ml' ELSE 'g' END)=unit
);
