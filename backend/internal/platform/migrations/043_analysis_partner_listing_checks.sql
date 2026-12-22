ALTER TABLE analysis_listing_checks
    ADD COLUMN platform text NOT NULL DEFAULT 'shopee'
        CHECK (platform IN ('shopee','tiktok_shop','tokopedia')),
    ADD COLUMN content_reference text;

CREATE FUNCTION analysis_listing_content_visible(platform text, payload jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN coalesce(CASE
    WHEN platform='shopee' THEN payload->>'item_status'='NORMAL'
    WHEN platform IN ('tiktok_shop','tokopedia') THEN
        payload->>'marketplace'=platform AND payload->>'channel_present'='true' AND payload->>'status'='ACTIVATE'
END,false);

ALTER POLICY analysis_listing_checks_visible ON analysis_listing_checks USING (
    workspace_id=analysis_workspace() AND (content_profile IS NULL OR EXISTS (
        SELECT 1 FROM source_connections c
        JOIN source_records r USING (workspace_id,profile,generation)
        WHERE c.workspace_id=analysis_listing_checks.workspace_id AND c.profile=analysis_listing_checks.content_profile
          AND c.generation=analysis_listing_checks.content_generation
          AND c.platform=analysis_listing_checks.platform AND c.active AND NOT c.authorization_blocked
          AND r.stream=CASE WHEN c.platform='shopee' THEN 'catalog' ELSE 'product_content' END
          AND r.source_id=coalesce(analysis_listing_checks.content_reference,analysis_listing_checks.listing_reference)
          AND analysis_listing_content_visible(c.platform,r.payload)
          AND NOT EXISTS (
              SELECT 1 FROM source_record_revisions h
              WHERE h.workspace_id=r.workspace_id AND h.profile=r.profile AND h.generation=r.generation
                AND h.stream=r.stream AND h.source_id=r.source_id AND h.revision > analysis_listing_checks.content_revision
                AND NOT analysis_listing_content_visible(c.platform,h.payload))
    ))
);
