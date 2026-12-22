CREATE TABLE analysis_classification_jobs (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    model text NOT NULL,
    prompt_version text NOT NULL,
    taxonomy_version text NOT NULL,
    configuration jsonb NOT NULL,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed')),
    execution integer NOT NULL DEFAULT 1 CHECK (execution > 0),
    candidates bigint NOT NULL CHECK (candidates >= 0),
    eligible bigint NOT NULL CHECK (eligible BETWEEN 0 AND candidates),
    processed bigint NOT NULL DEFAULT 0 CHECK (processed BETWEEN 0 AND eligible),
    cursor_id bigint NOT NULL DEFAULT 0,
    failure_code text,
    created_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    PRIMARY KEY (workspace_id,run_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);

CREATE TABLE analysis_classification_labels (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    evidence_id bigint NOT NULL,
    sentiment text NOT NULL CHECK (sentiment IN ('positive','negative','neutral','unclassified')),
    topics text[] NOT NULL,
    aspects text[] NOT NULL,
    needs text[] NOT NULL,
    PRIMARY KEY (workspace_id,run_id,evidence_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_classification_jobs(workspace_id,run_id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id,run_id,evidence_id) REFERENCES analysis_evidence(workspace_id,run_id,id) ON DELETE CASCADE
);

ALTER TABLE analysis_classification_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_classification_jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE analysis_classification_labels ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_classification_labels FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON analysis_classification_jobs TO nexora_analysis;
GRANT SELECT, INSERT ON analysis_classification_labels TO nexora_analysis;
CREATE POLICY analysis_classification_job_scope ON analysis_classification_jobs TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());
CREATE POLICY analysis_classification_label_scope ON analysis_classification_labels TO nexora_analysis
    USING (workspace_id=analysis_workspace()) WITH CHECK (workspace_id=analysis_workspace());
