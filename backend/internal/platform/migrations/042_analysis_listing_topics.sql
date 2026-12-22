ALTER TABLE analysis_listing_checks
    ADD COLUMN topic text NOT NULL DEFAULT 'size'
        CHECK (topic IN ('size','usage','composition')),
    DROP CONSTRAINT analysis_listing_checks_workspace_id_run_id_store_id_listin_key,
    ADD CONSTRAINT analysis_listing_checks_listing_topic_key
        UNIQUE (workspace_id,run_id,store_id,listing_reference,topic),
    DROP CONSTRAINT analysis_listing_checks_recommendation_check,
    ADD CONSTRAINT analysis_listing_checks_recommendation_check CHECK (
        recommendation='manual_review'
        OR (topic='size' AND recommendation IN ('test_title','size_in_title'))
        OR (topic IN ('usage','composition') AND recommendation IN ('review_description','attribute_in_description'))
    );
