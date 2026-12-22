CREATE TABLE analysis_order_reconciliation (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    order_profile text NOT NULL,
    order_reference text NOT NULL,
    line_id text NOT NULL,
    profile text NOT NULL,
    generation bigint NOT NULL,
    revision bigint NOT NULL,
    as_of timestamptz NOT NULL,
    fulfilled_quantity integer NOT NULL CHECK (fulfilled_quantity >= 0),
    physical_returned_quantity integer NOT NULL CHECK (physical_returned_quantity BETWEEN 0 AND fulfilled_quantity),
    evidence_reference text NOT NULL,
    PRIMARY KEY (workspace_id,run_id,order_profile,order_reference,line_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE analysis_order_reconciliation ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_order_reconciliation FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON analysis_order_reconciliation TO nexora_analysis;

CREATE POLICY analysis_order_reconciliation_capture ON analysis_order_reconciliation FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace());

CREATE INDEX analysis_commerce_order_reference
    ON analysis_commerce_evidence (workspace_id,run_id,profile,reference) WHERE stream='orders';

CREATE POLICY analysis_order_reconciliation_visible ON analysis_order_reconciliation FOR SELECT TO nexora_analysis USING (
    workspace_id=analysis_workspace()
    AND EXISTS (
        SELECT 1 FROM analysis_commerce_evidence e
        WHERE e.workspace_id=analysis_order_reconciliation.workspace_id AND e.run_id=analysis_order_reconciliation.run_id
          AND e.profile=analysis_order_reconciliation.order_profile AND e.reference=analysis_order_reconciliation.order_reference
          AND e.stream='orders')
    AND EXISTS (
        SELECT 1 FROM source_connections c
        JOIN source_records r USING (workspace_id,profile,generation)
        WHERE c.workspace_id=analysis_order_reconciliation.workspace_id AND c.profile=analysis_order_reconciliation.profile
          AND c.generation=analysis_order_reconciliation.generation AND c.active AND NOT c.authorization_blocked
          AND r.stream='reconciliation' AND r.source_id=analysis_order_reconciliation.order_reference AND r.payload->>'hidden'='false'
          AND NOT EXISTS (
              SELECT 1 FROM source_record_revisions h
              WHERE h.workspace_id=r.workspace_id AND h.profile=r.profile AND h.generation=r.generation
                AND h.stream=r.stream AND h.source_id=r.source_id AND h.revision > analysis_order_reconciliation.revision
                AND h.payload->>'hidden'='true')
    )
);
