CREATE TABLE analysis_commerce_evidence (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    id bigint GENERATED ALWAYS AS IDENTITY,
    stream text NOT NULL CHECK (stream IN ('orders','returns')),
    platform text NOT NULL CHECK (platform IN ('shopee','tiktok_shop','tokopedia')),
    profile text NOT NULL,
    generation bigint NOT NULL,
    revision bigint NOT NULL,
    reference text NOT NULL,
    order_reference text NOT NULL,
    status text,
    created_at timestamptz,
    updated_at timestamptz NOT NULL,
    case_type text,
    refund_amount text,
    currency text,
    PRIMARY KEY (workspace_id,run_id,id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE analysis_commerce_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_commerce_evidence FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON analysis_commerce_evidence TO nexora_analysis;

CREATE POLICY commerce_capture ON analysis_commerce_evidence FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id = analysis_workspace());

CREATE POLICY commerce_owner_evidence ON analysis_commerce_evidence FOR SELECT TO nexora_analysis USING (
    workspace_id = analysis_workspace()
    AND EXISTS (
        SELECT 1 FROM workspace_memberships m
        WHERE m.workspace_id=analysis_commerce_evidence.workspace_id
          AND m.user_id=nullif(current_setting('nexora.user_id',true),'')::uuid
          AND m.revoked_at IS NULL AND m.role='owner')
    AND EXISTS (
        SELECT 1 FROM source_connections c JOIN source_records r USING (workspace_id,profile,generation)
        WHERE c.workspace_id=analysis_commerce_evidence.workspace_id AND c.platform=analysis_commerce_evidence.platform
          AND c.profile=analysis_commerce_evidence.profile AND c.generation=analysis_commerce_evidence.generation
          AND c.active AND NOT c.authorization_blocked
          AND r.stream=analysis_commerce_evidence.stream AND r.source_id=analysis_commerce_evidence.reference)
);
