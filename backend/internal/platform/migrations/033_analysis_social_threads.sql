ALTER TABLE analysis_evidence
    ADD COLUMN thread_reference text
        CHECK (thread_reference IS NULL OR (kind = 'mention' AND char_length(thread_reference) BETWEEN 1 AND 300));
