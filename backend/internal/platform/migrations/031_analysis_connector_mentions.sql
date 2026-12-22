ALTER TABLE analysis_evidence
    ADD COLUMN source_stream text CHECK (source_stream IS NULL OR (kind = 'mention' AND source_stream IN ('posts', 'comments', 'replies', 'hashtags', 'search'))),
    ADD COLUMN social_metrics jsonb CHECK (social_metrics IS NULL OR (kind = 'mention' AND jsonb_typeof(social_metrics) = 'object'));

ALTER TABLE source_connections ADD COLUMN authorization_blocked boolean NOT NULL DEFAULT false;
UPDATE source_connections SET authorization_blocked = true WHERE error_code = 'AUTHORIZATION_REQUIRED';

ALTER POLICY analysis_visible_evidence ON analysis_evidence USING (
    workspace_id = analysis_workspace() AND CASE kind
    WHEN 'sale' THEN EXISTS (
        SELECT 1 FROM sales_csv_sources g JOIN store_connections s
        ON s.workspace_id = g.workspace_id AND s.id = g.store_id
        WHERE g.workspace_id = analysis_evidence.workspace_id AND g.store_id = analysis_evidence.store_id
          AND g.revision = source_generation AND g.active AND s.status = 'active')
    WHEN 'mention' THEN CASE WHEN source_stream IS NULL THEN EXISTS (
        SELECT 1 FROM social_csv_sources g WHERE g.workspace_id = analysis_evidence.workspace_id
          AND g.platform = analysis_evidence.platform AND g.account = source_key
          AND g.generation = source_generation AND g.active)
        ELSE EXISTS (
            SELECT 1 FROM source_connections g JOIN source_records r
              ON r.workspace_id = g.workspace_id AND r.profile = g.profile AND r.generation = g.generation
            WHERE g.workspace_id = analysis_evidence.workspace_id AND g.platform = analysis_evidence.platform
              AND g.profile = source_key AND g.generation = source_generation AND g.active
              AND NOT g.authorization_blocked
              AND r.stream = source_stream AND r.source_id = reference
              AND r.payload->>'hidden' IS DISTINCT FROM 'true')
        END
    WHEN 'review' THEN EXISTS (
        SELECT 1 FROM source_connections g JOIN source_records r
          ON r.workspace_id = g.workspace_id AND r.profile = g.profile AND r.generation = g.generation
        WHERE g.workspace_id = analysis_evidence.workspace_id AND g.platform = analysis_evidence.platform
          AND g.profile = source_key AND g.generation = source_generation AND g.active
          AND r.stream = 'reviews' AND r.source_id = reference AND r.payload->>'hidden' = 'false'
          AND NOT EXISTS (
              SELECT 1 FROM source_record_revisions h
              WHERE h.workspace_id = r.workspace_id AND h.profile = r.profile AND h.generation = r.generation
                AND h.stream = r.stream AND h.source_id = r.source_id AND h.revision > analysis_evidence.source_revision
                AND h.payload->>'hidden' = 'true'))
    ELSE false END
);
