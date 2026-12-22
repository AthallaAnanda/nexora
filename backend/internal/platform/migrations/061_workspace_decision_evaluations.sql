CREATE TABLE workspace_decision_evaluations (
    workspace_id uuid NOT NULL,
    decision_id uuid NOT NULL,
    id uuid NOT NULL,
    decision_revision integer NOT NULL,
    run_id uuid NOT NULL,
    reviewer_id uuid NOT NULL REFERENCES identity_users(id),
    metric jsonb NOT NULL CHECK (jsonb_typeof(metric)='object'),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,decision_id,id),
    FOREIGN KEY (workspace_id,decision_id,decision_revision)
        REFERENCES workspace_decision_events(workspace_id,decision_id,revision) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX workspace_decision_evaluations_latest ON workspace_decision_evaluations
    (workspace_id,decision_id,created_at DESC,id DESC);
ALTER TABLE workspace_decision_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_decision_evaluations FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON workspace_decision_evaluations TO nexora_analysis;
CREATE POLICY workspace_decision_evaluation_read ON workspace_decision_evaluations FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY workspace_decision_evaluation_write ON workspace_decision_evaluations FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND reviewer_id=nullif(current_setting('nexora.user_id',true),'')::uuid
      AND EXISTS (SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=workspace_decision_evaluations.workspace_id
        AND m.user_id=reviewer_id AND m.revoked_at IS NULL AND m.role='owner'));
