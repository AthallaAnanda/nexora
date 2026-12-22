ALTER TABLE analysis_evidence ADD COLUMN published_at timestamptz;
ALTER TABLE analysis_evidence ADD COLUMN variant_name text;

GRANT SELECT ON catalog_variants TO nexora_analysis;
CREATE POLICY analysis_read ON catalog_variants FOR SELECT TO nexora_analysis USING (workspace_id = analysis_workspace());

GRANT SELECT ON source_record_revisions TO nexora_analysis;
CREATE POLICY analysis_read ON source_record_revisions FOR SELECT TO nexora_analysis USING (workspace_id = analysis_workspace());

-- A later source withdrawal of a review must also redact evidence captured before that withdrawal.
ALTER POLICY analysis_visible_evidence ON analysis_evidence USING (
    workspace_id = analysis_workspace() AND CASE kind
    WHEN 'sale' THEN EXISTS (
        SELECT 1 FROM sales_csv_sources g JOIN store_connections s
        ON s.workspace_id = g.workspace_id AND s.id = g.store_id
        WHERE g.workspace_id = analysis_evidence.workspace_id AND g.store_id = analysis_evidence.store_id
          AND g.revision = source_generation AND g.active AND s.status = 'active')
    WHEN 'mention' THEN EXISTS (
        SELECT 1 FROM social_csv_sources g WHERE g.workspace_id = analysis_evidence.workspace_id
          AND g.platform = analysis_evidence.platform AND g.account = source_key
          AND g.generation = source_generation AND g.active)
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
