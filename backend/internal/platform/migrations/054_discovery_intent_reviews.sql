CREATE TABLE discovery_intent_reviews (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    platform text NOT NULL,
    source_key text NOT NULL,
    source_generation bigint NOT NULL,
    reference text NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    intent text NOT NULL CHECK (intent IN ('service','purchase','consideration','promotion','inactive')),
    reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 300),
    actor_id uuid NOT NULL REFERENCES identity_users(id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,platform,source_key,source_generation,reference,revision)
);

ALTER TABLE discovery_intent_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE discovery_intent_reviews FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON discovery_intent_reviews TO nexora_analysis;
CREATE POLICY discovery_intent_review_read ON discovery_intent_reviews FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());
CREATE POLICY discovery_intent_review_write ON discovery_intent_reviews FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND actor_id=nullif(current_setting('nexora.user_id',true),'')::uuid
        AND EXISTS (SELECT 1 FROM workspace_memberships m
            WHERE m.workspace_id=discovery_intent_reviews.workspace_id AND m.user_id=actor_id
              AND m.revoked_at IS NULL AND m.role IN ('owner','editor')));
