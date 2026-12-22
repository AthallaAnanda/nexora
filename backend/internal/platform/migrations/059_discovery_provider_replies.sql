CREATE TABLE discovery_reply_bindings (
    workspace_id uuid NOT NULL,
    profile text NOT NULL,
    generation bigint NOT NULL,
    binding text NOT NULL,
    store_id uuid NOT NULL,
    account_id text NOT NULL,
    PRIMARY KEY (workspace_id,profile),
    FOREIGN KEY (workspace_id,profile) REFERENCES source_connections(workspace_id,profile) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id,store_id) REFERENCES store_connections(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE discovery_reply_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE discovery_reply_bindings FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON discovery_reply_bindings TO nexora_source_connector;
GRANT SELECT ON discovery_reply_bindings TO nexora_analysis;
CREATE POLICY connector_discovery_reply_binding ON discovery_reply_bindings TO nexora_source_connector
    USING (workspace_id=nullif(current_setting('nexora.connector_workspace_id',true),'')::uuid)
    WITH CHECK (workspace_id=nullif(current_setting('nexora.connector_workspace_id',true),'')::uuid);
CREATE POLICY analysis_discovery_reply_binding ON discovery_reply_bindings FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace());

GRANT SELECT (workspace_id,id,status) ON store_connections TO nexora_source_connector;
CREATE POLICY connector_discovery_store_scope ON store_connections FOR SELECT TO nexora_source_connector
    USING (workspace_id=nullif(current_setting('nexora.connector_workspace_id',true),'')::uuid);

CREATE INDEX discovery_source_reply_parent ON source_records (
    workspace_id,profile,generation,(payload->>'parent_id')
) WHERE stream='replies' AND payload->'human_response'='true'::jsonb AND payload->'hidden'='false'::jsonb;

CREATE FUNCTION discovery_provider_first_response(task conversation_tasks) RETURNS jsonb
LANGUAGE sql STABLE STRICT
RETURN (
    SELECT jsonb_build_object(
        'reference',reply.source_id,
        'origin','provider_verified',
        'question_at',reply.question_at,
        'answered_at',reply.answered_at,
        'recorded_at',proof.observed_at,
        'verified_at',proof.observed_at,
        'actor_id',NULL,
        'verified_by',NULL,
        'provider_account',reply.account_id,
        'source_url',reply.payload->>'source_url',
        'minutes',extract(epoch FROM reply.answered_at-reply.question_at)/60,
        'answered_within_24h',reply.answered_at<=reply.question_at+interval '24 hours'
    )
    FROM (
        SELECT r.*,e.published_at AS question_at,stamp.answered_at,b.account_id
        FROM analysis_evidence e
        JOIN discovery_reply_bindings b ON b.workspace_id=e.workspace_id AND b.profile=e.source_key
          AND b.generation=e.source_generation AND b.store_id=task.store_id
        JOIN source_connections c ON c.workspace_id=b.workspace_id AND c.profile=b.profile
          AND c.generation=b.generation AND c.binding=b.binding AND c.platform=e.platform AND c.active
          AND NOT c.authorization_blocked AND c.synced_at IS NOT NULL
        JOIN store_connections s ON s.workspace_id=b.workspace_id AND s.id=b.store_id AND s.status<>'archived'
        JOIN source_records r ON r.workspace_id=b.workspace_id AND r.profile=b.profile AND r.generation=b.generation
          AND r.stream='replies' AND r.payload->>'parent_id'=e.reference
          AND r.payload->'human_response'='true'::jsonb AND r.payload->'hidden'='false'::jsonb
          AND r.payload->>'source_account'=b.account_id AND r.source_id<>e.reference
        CROSS JOIN LATERAL (SELECT CASE WHEN pg_input_is_valid(r.payload->>'published_at','timestamptz')
            THEN (r.payload->>'published_at')::timestamptz END AS answered_at) stamp
        WHERE e.workspace_id=task.workspace_id AND e.run_id=task.run_id AND e.id=task.evidence_id
          AND e.kind='mention' AND e.source_stream IS NOT NULL AND e.published_at IS NOT NULL
          AND e.source_account<>b.account_id AND e.platform=task.source_platform
          AND task.source_key='connector:'||e.source_key AND task.source_generation=e.source_generation AND task.source_reference=e.reference
          AND stamp.answered_at BETWEEN e.published_at AND now()
    ) reply
    CROSS JOIN LATERAL (
        -- Preserve the first observation of the current attestation through text edits.
        SELECT min(h.observed_at) AS observed_at
        FROM source_record_revisions h
        WHERE h.workspace_id=reply.workspace_id AND h.profile=reply.profile AND h.generation=reply.generation
          AND h.stream=reply.stream AND h.source_id=reply.source_id AND h.revision<=reply.revision
          AND h.revision>coalesce((
              SELECT max(history.revision) FROM source_record_revisions history
              WHERE history.workspace_id=reply.workspace_id AND history.profile=reply.profile AND history.generation=reply.generation
                AND history.stream=reply.stream AND history.source_id=reply.source_id AND history.revision<reply.revision
                AND (history.payload->'hidden' IS DISTINCT FROM 'false'::jsonb
                  OR history.payload->'human_response' IS DISTINCT FROM 'true'::jsonb
                  OR history.payload->>'parent_id' IS DISTINCT FROM reply.payload->>'parent_id'
                  OR history.payload->>'source_account' IS DISTINCT FROM reply.account_id
                  OR history.payload->>'published_at' IS DISTINCT FROM reply.payload->>'published_at')
          ),0)
    ) proof
    WHERE proof.observed_at>=reply.answered_at
    ORDER BY reply.answered_at,reply.source_id
    LIMIT 1
);

CREATE FUNCTION discovery_effective_response(manual discovery_first_responses, provider jsonb) RETURNS jsonb
LANGUAGE sql STABLE
RETURN CASE WHEN provider IS NOT NULL AND (manual.verified_at IS NULL
    OR (provider->>'answered_at')::timestamptz<manual.answered_at)
    THEN provider ELSE discovery_response_summary(manual) END;
