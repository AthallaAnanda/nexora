CREATE TABLE analysis_saved_insights (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    id uuid NOT NULL,
    sequence bigint GENERATED ALWAYS AS IDENTITY,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    template text NOT NULL CHECK (template IN ('product-complaints','competitor-comparison','variant-opportunities')),
    configuration jsonb NOT NULL CHECK (jsonb_typeof(configuration)='object'),
    result jsonb NOT NULL CHECK (jsonb_typeof(result)='object'),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX analysis_saved_insights_sequence ON analysis_saved_insights (workspace_id,sequence DESC);
ALTER TABLE analysis_saved_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_saved_insights FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON analysis_saved_insights TO nexora_analysis;
CREATE POLICY analysis_saved_insight_read ON analysis_saved_insights FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY analysis_saved_insight_write ON analysis_saved_insights FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid
        AND EXISTS (SELECT 1 FROM workspace_memberships m
            WHERE m.workspace_id=analysis_saved_insights.workspace_id AND m.user_id=actor_id
              AND m.revoked_at IS NULL AND m.role IN ('owner','editor')));
