-- name: ListSourceConnections :many
SELECT c.workspace_id, c.profile, c.platform, c.binding, c.generation, c.active, c.status, c.synced_at, c.error_code,
    coalesce((
        SELECT jsonb_agg(coverage ORDER BY coverage.stream)
        FROM (
            SELECT r.stream, count(*) AS record_count,
                min(r.source_updated_at) AS oldest_source_update, max(r.source_updated_at) AS latest_source_update
            FROM source_records r
            WHERE c.active AND r.workspace_id = c.workspace_id AND r.profile = c.profile AND r.generation = c.generation
            GROUP BY r.stream
        ) coverage
    ), '[]'::jsonb)::jsonb AS coverage
FROM source_connections c WHERE c.workspace_id = $1 ORDER BY c.profile;

-- name: EnableSourceConnection :one
INSERT INTO source_connections (workspace_id, profile, platform, binding, authorized_by)
VALUES ($1, $2, $3, $4, current_setting('nexora.user_id')::uuid)
ON CONFLICT (workspace_id, profile) DO UPDATE
SET platform = excluded.platform, binding = excluded.binding, active = true,
    authorized_by = excluded.authorized_by, authorized_at = now(), revoked_at = NULL,
    generation = source_connections.generation + 1, status = 'connected',
    cycle_id = NULL, cycle_throttles = 0, last_started_at = NULL, checkpoint = '', cursor = '', cycle_pages = 0, synced_at = NULL, error_code = NULL, authorization_blocked = false
WHERE NOT source_connections.active OR source_connections.binding <> excluded.binding
RETURNING generation;

-- name: DisableSourceConnection :exec
UPDATE source_connections
SET active = false, status = 'disconnected', revoked_at = now(), error_code = NULL
WHERE workspace_id = $1 AND profile = $2 AND active;

-- name: QueueSourceConnection :one
UPDATE source_connections
SET status = 'queued', cycle_id = gen_random_uuid(), cursor = '', cycle_pages = 0, cycle_throttles = 0, last_started_at = now(), error_code = NULL
WHERE workspace_id = $1 AND profile = $2 AND binding = $3 AND active AND status <> 'queued'
    AND (sqlc.narg(due_before)::timestamptz IS NULL OR
         ((last_started_at IS NULL OR last_started_at <= sqlc.narg(due_before)::timestamptz)
          AND error_code IS DISTINCT FROM 'AUTHORIZATION_REQUIRED'))
RETURNING generation, cycle_id;

-- name: GetSourceConnection :one
SELECT * FROM source_connections WHERE workspace_id = $1 AND profile = $2;

-- name: LockSourceConnection :one
SELECT * FROM source_connections WHERE workspace_id = $1 AND profile = $2 FOR UPDATE;

-- name: UpdateSourcePage :exec
UPDATE source_connections
SET checkpoint = CASE WHEN sqlc.arg(complete)::boolean THEN sqlc.arg(next_checkpoint)::text ELSE checkpoint END,
    cursor = sqlc.arg(next_cursor), cycle_pages = cycle_pages + 1, cycle_throttles = 0, error_code = NULL,
    authorization_blocked = authorization_blocked AND NOT sqlc.arg(complete)::boolean,
    status = CASE WHEN sqlc.arg(complete)::boolean THEN 'ready' ELSE 'queued' END,
    synced_at = CASE WHEN sqlc.arg(complete)::boolean THEN now() ELSE synced_at END
WHERE workspace_id = sqlc.arg(workspace_id) AND profile = sqlc.arg(profile);

-- name: FailSourceCycle :exec
UPDATE source_connections SET status = 'failed', error_code = sqlc.arg(error_code),
    authorization_blocked = authorization_blocked OR coalesce(sqlc.arg(error_code)::text = 'AUTHORIZATION_REQUIRED', false)
WHERE workspace_id = sqlc.arg(workspace_id) AND profile = sqlc.arg(profile)
    AND generation = sqlc.arg(generation) AND cycle_id = sqlc.arg(cycle_id) AND status = 'queued' AND active
    AND cursor = sqlc.arg(cursor) AND cycle_pages = sqlc.arg(cycle_pages);

-- name: StoreConnectorRecords :exec
WITH changed AS (
    INSERT INTO source_records (workspace_id, profile, generation, stream, source_id, source_updated_at, payload)
    SELECT sqlc.arg(workspace_id), sqlc.arg(profile), sqlc.arg(generation), c.stream, c.source_id, c.source_updated_at, c.payload
    FROM source_cycle_records c
    WHERE c.workspace_id = sqlc.arg(workspace_id) AND c.profile = sqlc.arg(profile) AND c.cycle_id = sqlc.arg(cycle_id)
      AND (NOT c.existing_only OR EXISTS (
        SELECT 1 FROM source_records prior
        WHERE prior.workspace_id = c.workspace_id AND prior.profile = c.profile AND prior.generation = sqlc.arg(generation)
          AND prior.stream = c.stream AND prior.source_id = c.source_id
      ))
    ON CONFLICT (workspace_id, profile, generation, stream, source_id) DO UPDATE
    SET source_updated_at = excluded.source_updated_at, payload = excluded.payload,
        revision = source_records.revision + (source_records.payload IS DISTINCT FROM excluded.payload)::integer
    WHERE excluded.source_updated_at > source_records.source_updated_at
    RETURNING workspace_id, profile, generation, stream, source_id, revision, source_updated_at, payload
)
INSERT INTO source_record_revisions (
    workspace_id, profile, generation, stream, source_id, revision, cycle_id, source_updated_at, payload
)
SELECT workspace_id, profile, generation, stream, source_id, revision, sqlc.arg(cycle_id), source_updated_at, payload
FROM changed ON CONFLICT DO NOTHING;

-- name: HoldSourceCycle :one
UPDATE source_connections
SET cycle_throttles = cycle_throttles + 1, error_code = 'RATE_LIMITED',
    status = CASE WHEN cycle_throttles >= 7 THEN 'failed' ELSE status END
WHERE workspace_id = $1 AND profile = $2 AND generation = $3 AND cycle_id = $4
    AND status = 'queued' AND active AND cursor = $5 AND cycle_pages = $6
RETURNING status;

-- name: StageConnectorRecords :exec
INSERT INTO source_cycle_records (workspace_id, profile, cycle_id, stream, source_id, source_updated_at, payload, existing_only)
SELECT sqlc.arg(workspace_id), sqlc.arg(profile), sqlc.arg(cycle_id), c.stream, c.source_id, c.source_updated_at, c.payload, coalesce(c.existing_only, false)
FROM jsonb_to_recordset(sqlc.arg(records)::jsonb) AS c(
    stream text, source_id text, source_updated_at timestamptz, payload jsonb, existing_only boolean
)
ON CONFLICT (workspace_id, profile, cycle_id, stream, source_id) DO UPDATE
SET source_updated_at = excluded.source_updated_at, payload = excluded.payload, existing_only = excluded.existing_only
WHERE excluded.source_updated_at > source_cycle_records.source_updated_at;

-- name: ClearConnectorStaging :exec
DELETE FROM source_cycle_records WHERE workspace_id = $1 AND profile = $2;


-- name: GetMarketplaceOrderEvidence :one
WITH authorized_returns AS (
    SELECT c.profile, c.generation, c.synced_at
    FROM source_connections c
    JOIN jsonb_to_recordset(sqlc.arg(return_profiles)::jsonb) AS p(profile text, binding text)
        ON p.profile = c.profile AND p.binding = c.binding
    WHERE c.workspace_id = sqlc.arg(workspace_id) AND c.active AND c.synced_at IS NOT NULL
), order_record AS (
    SELECT r.source_id, r.payload, r.source_updated_at, r.revision
    FROM source_records r
    JOIN source_connections c USING (workspace_id, profile, generation)
    WHERE r.workspace_id = sqlc.arg(workspace_id) AND r.profile = sqlc.arg(order_profile)
        AND c.binding = sqlc.arg(order_binding) AND c.active AND r.stream = 'orders'
        AND r.source_id = sqlc.arg(order_id)
), deduplicated AS (
    SELECT DISTINCT ON (r.source_id) r.source_id, r.payload, r.source_updated_at
    FROM order_record o
    JOIN source_records r ON coalesce(r.payload->>'order_sn', r.payload->>'order_id') = o.source_id
    JOIN authorized_returns c USING (profile, generation)
    WHERE r.workspace_id = sqlc.arg(workspace_id) AND r.stream = 'returns'
    ORDER BY r.source_id, r.source_updated_at DESC, r.profile
), cases AS (
    SELECT * FROM deduplicated ORDER BY source_updated_at DESC, source_id LIMIT 101
)
SELECT o.payload AS order_payload, o.source_updated_at AS order_updated_at, o.revision AS order_revision,
    (SELECT max(synced_at) FROM authorized_returns)::timestamptz AS returns_synced_at,
    coalesce((SELECT jsonb_agg(payload ORDER BY source_updated_at DESC, source_id) FROM cases), '[]'::jsonb)::jsonb AS return_payloads
FROM order_record o;


-- name: PreviewSourceReviews :one
SELECT coalesce((
    SELECT jsonb_agg(reviews.payload ORDER BY reviews.source_updated_at DESC, reviews.source_id)
    FROM (
        SELECT r.payload, r.source_updated_at, r.source_id
        FROM source_records r
        WHERE r.workspace_id = c.workspace_id AND r.profile = c.profile
            AND r.generation = c.generation AND r.stream = 'reviews'
        ORDER BY r.source_updated_at DESC, r.source_id
        LIMIT 20
    ) reviews
), '[]'::jsonb)::jsonb AS reviews
FROM source_connections c
WHERE c.workspace_id = sqlc.arg(workspace_id) AND c.profile = sqlc.arg(profile)
    AND c.binding = sqlc.arg(binding) AND c.active AND c.synced_at IS NOT NULL;
