CREATE POLICY analysis_social_withdrawals ON analysis_evidence AS RESTRICTIVE FOR SELECT
    USING (kind <> 'mention' OR source_stream IS NULL OR NOT EXISTS (
        SELECT 1 FROM source_record_revisions h
        WHERE h.workspace_id = analysis_evidence.workspace_id AND h.profile = analysis_evidence.source_key
          AND h.generation = analysis_evidence.source_generation AND h.stream = analysis_evidence.source_stream
          AND h.source_id = analysis_evidence.reference AND h.revision > analysis_evidence.source_revision
          AND h.payload->>'hidden' = 'true'
    ));
