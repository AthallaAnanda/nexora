CREATE TABLE workspace_decisions (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL,
    run_id uuid NOT NULL,
    sequence bigint GENERATED ALWAYS AS IDENTITY,
    creator_id uuid NOT NULL REFERENCES identity_users(id),
    assignee_id uuid NOT NULL REFERENCES identity_users(id),
    source_kind text NOT NULL CHECK (source_kind IN ('insight','opportunity')),
    source_id uuid NOT NULL,
    product_id uuid NOT NULL,
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 150),
    review_on date NOT NULL,
    baseline jsonb NOT NULL CHECK (jsonb_typeof(baseline)='object'),
    status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','planned','postponed','implemented','cancelled')),
    revision integer NOT NULL DEFAULT 1 CHECK (revision>0),
    execution jsonb CHECK (execution IS NULL OR jsonb_typeof(execution)='object'),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((status='implemented')=(execution IS NOT NULL)),
    PRIMARY KEY (workspace_id,id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);

CREATE INDEX workspace_decisions_sequence ON workspace_decisions (workspace_id,sequence DESC);

CREATE TABLE workspace_decision_events (
    workspace_id uuid NOT NULL,
    decision_id uuid NOT NULL,
    revision integer NOT NULL,
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    action text NOT NULL CHECK (action IN ('propose','approve','reassign','postpone','resume','cancel','implement','correct')),
    request jsonb NOT NULL,
    details jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,decision_id,revision),
    FOREIGN KEY (workspace_id,decision_id) REFERENCES workspace_decisions(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE workspace_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_decisions FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_decision_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_decision_events FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON workspace_decisions,workspace_decision_events TO nexora_analysis;
GRANT UPDATE (assignee_id,review_on,status,revision,execution,updated_at) ON workspace_decisions TO nexora_analysis;
GRANT USAGE ON SEQUENCE workspace_decisions_sequence_seq TO nexora_analysis;

CREATE POLICY workspace_decision_read ON workspace_decisions FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY workspace_decision_propose ON workspace_decisions FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND creator_id=nullif(current_setting('nexora.user_id',true),'')::uuid
      AND EXISTS (SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=workspace_decisions.workspace_id
        AND m.user_id=creator_id AND m.revoked_at IS NULL AND m.role IN ('owner','editor')));
CREATE POLICY workspace_decision_update ON workspace_decisions FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND EXISTS (
        SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=workspace_decisions.workspace_id
          AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid AND m.revoked_at IS NULL AND m.role IN ('owner','editor')))
    WITH CHECK (workspace_id=analysis_workspace());
CREATE POLICY workspace_decision_event_read ON workspace_decision_events FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY workspace_decision_event_write ON workspace_decision_events FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid
      AND EXISTS (SELECT 1 FROM workspace_memberships m WHERE m.workspace_id=workspace_decision_events.workspace_id
        AND m.user_id=actor_id AND m.revoked_at IS NULL AND m.role IN ('owner','editor')));
