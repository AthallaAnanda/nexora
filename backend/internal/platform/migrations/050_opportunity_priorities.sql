ALTER TABLE analysis_opportunity_events
    DROP CONSTRAINT analysis_opportunity_events_action_check,
    ADD CONSTRAINT analysis_opportunity_events_action_check CHECK (
        action IN ('confirm_catalog','monitor','resume_review','save_candidate','prioritize','restore_priority')),
    ADD COLUMN effort text,
    ADD CONSTRAINT analysis_opportunity_events_effort_check CHECK (
        (action='save_candidate' AND effort IS NOT NULL AND effort IN ('low','medium','high'))
        OR (action<>'save_candidate' AND effort IS NULL));

CREATE FUNCTION analysis_opportunity_store_status(store analysis_opportunity_stores) RETURNS text
LANGUAGE sql STABLE
RETURN CASE WHEN store.status='ready' AND NOT EXISTS (
    SELECT 1 FROM source_connections c WHERE c.workspace_id=store.workspace_id AND c.profile=store.profile
      AND c.generation=store.generation AND c.active AND NOT c.authorization_blocked
) THEN 'unavailable' ELSE store.status END;

CREATE FUNCTION analysis_opportunity_verified(
    listing analysis_opportunity_listings, store analysis_opportunity_stores, store_status text
) RETURNS boolean
LANGUAGE sql STABLE
RETURN store_status='manual' OR (listing.source_revision IS NOT NULL AND EXISTS (
    SELECT 1 FROM source_records r
    WHERE r.workspace_id=listing.workspace_id AND r.profile=store.profile AND r.generation=store.generation
      AND r.stream='catalog' AND r.source_id=listing.listing_reference AND analysis_catalog_has_sku(r.payload,listing.sku)
      AND NOT EXISTS (
          SELECT 1 FROM source_record_revisions h WHERE h.workspace_id=r.workspace_id AND h.profile=r.profile
            AND h.generation=r.generation AND h.stream=r.stream AND h.source_id=r.source_id
            AND h.revision>listing.source_revision AND h.payload->>'item_status' IS DISTINCT FROM 'NORMAL')
));

CREATE FUNCTION analysis_opportunity_package_match(packaging jsonb, amount numeric) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN CASE WHEN packaging IS NULL THEN 'check'
     WHEN packaging->>'unit'<>'ml' OR (packaging->>'amount_per_unit')::numeric<>amount THEN 'different'
     WHEN (packaging->>'units_per_pack')::integer=1 AND (packaging->>'tester')::boolean=false THEN 'exact'
     ELSE 'check' END;

CREATE FUNCTION analysis_opportunity_status(
    store_count bigint, incomplete boolean, unverified boolean, exact boolean, ambiguous boolean, confirmed boolean
) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN CASE WHEN store_count=0 THEN 'not-connected'
     WHEN incomplete OR unverified THEN 'partial-import'
     WHEN exact THEN 'sku-matched'
     WHEN ambiguous THEN 'ambiguous-pair'
     WHEN confirmed THEN 'complete-no-match'
     ELSE 'partial-import' END;
