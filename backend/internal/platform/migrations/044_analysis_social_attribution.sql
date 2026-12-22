ALTER TABLE analysis_evidence
    ADD COLUMN creator_reference text CHECK (creator_reference IS NULL OR
        (kind='mention' AND source_stream IS NOT NULL AND char_length(creator_reference) BETWEEN 1 AND 300)),
    ADD COLUMN campaign_reference text CHECK (campaign_reference IS NULL OR
        (kind='mention' AND source_stream IS NOT NULL AND char_length(campaign_reference) BETWEEN 1 AND 300));
