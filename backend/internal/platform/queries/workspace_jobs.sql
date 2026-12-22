-- name: RecordWorkspaceProbe :one
WITH allowed AS (
    SELECT workspace_id, user_id
    FROM workspace_memberships
    WHERE workspace_memberships.workspace_id = sqlc.arg(scope_workspace_id) AND workspace_memberships.user_id = sqlc.arg(scope_actor_id)
), recorded AS (
    INSERT INTO workspace_job_receipts (workspace_id, actor_id, job_id)
    SELECT allowed.workspace_id, allowed.user_id, sqlc.arg(receipt_job_id)::bigint FROM allowed
    ON CONFLICT DO NOTHING
)
SELECT EXISTS (SELECT 1 FROM allowed) AS authorized;
