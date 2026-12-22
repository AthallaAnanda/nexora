ALTER TABLE analysis_evidence
    ADD COLUMN source_account text,
    ADD COLUMN content_type text CHECK (content_type IN ('post', 'comment', 'reply')),
    ADD COLUMN parent_reference text,
    ADD COLUMN source_listing_reference text,
    ADD COLUMN source_variant_reference text,
    ADD COLUMN reviewer_visibility text CHECK (reviewer_visibility IN ('anonymous', 'masked', 'public'));
