CREATE TABLE analysis_public_profiles (
    workspace_id uuid NOT NULL,
    run_id uuid NOT NULL,
    platform text NOT NULL CHECK (platform IN ('x','youtube')),
    mention_source text NOT NULL,
    account_id text NOT NULL,
    profile text NOT NULL,
    binding text NOT NULL,
    generation bigint NOT NULL,
    revision bigint NOT NULL,
    observed_at timestamptz NOT NULL,
    display_name text,
    username text,
    followers bigint CHECK (followers BETWEEN 0 AND 999999999999999),
    PRIMARY KEY (workspace_id,run_id,platform,mention_source,account_id),
    FOREIGN KEY (workspace_id,run_id) REFERENCES analysis_runs(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE analysis_public_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_public_profiles FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON analysis_public_profiles TO nexora_analysis;

CREATE POLICY analysis_public_profile_capture ON analysis_public_profiles FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id = analysis_workspace());

CREATE POLICY analysis_public_profile_visible ON analysis_public_profiles FOR SELECT TO nexora_analysis USING (
    workspace_id = analysis_workspace() AND EXISTS (
        SELECT 1
        FROM source_connections c
        JOIN source_records r USING (workspace_id,profile,generation)
        WHERE c.workspace_id = analysis_public_profiles.workspace_id AND c.profile = analysis_public_profiles.profile
          AND c.binding = analysis_public_profiles.binding AND c.generation = analysis_public_profiles.generation
          AND c.platform = analysis_public_profiles.platform AND c.active AND NOT c.authorization_blocked
          AND r.stream = 'profiles' AND r.source_id = analysis_public_profiles.account_id
          AND r.payload->>'hidden' IS DISTINCT FROM 'true'
          AND (c.platform <> 'x' OR r.payload->>'protected' = 'false')
          AND (analysis_public_profiles.followers IS NULL OR r.payload#>>'{statistics,hiddenSubscriberCount}' IS DISTINCT FROM 'true')
          AND NOT EXISTS (
              SELECT 1 FROM source_record_revisions h
              WHERE h.workspace_id = r.workspace_id AND h.profile = r.profile AND h.generation = r.generation
                AND h.stream = 'profiles' AND h.source_id = r.source_id AND h.revision > analysis_public_profiles.revision
                AND (h.payload->>'hidden' = 'true' OR (c.platform = 'x' AND h.payload->>'protected' = 'true')
                  OR (analysis_public_profiles.followers IS NOT NULL AND h.payload#>>'{statistics,hiddenSubscriberCount}' = 'true'))
          )
    )
);
