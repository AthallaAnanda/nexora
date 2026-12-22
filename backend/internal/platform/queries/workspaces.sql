-- name: ListMemberWorkspaces :many
SELECT w.id, w.name, w.timezone, w.dataset_mode, m.role
FROM workspaces w
JOIN workspace_memberships m ON m.workspace_id = w.id
ORDER BY w.name, w.id;

-- name: GetMemberWorkspace :one
SELECT w.id, w.name, w.timezone, w.dataset_mode, m.role
FROM workspaces w
JOIN workspace_memberships m ON m.workspace_id = w.id
WHERE w.id = $1;

-- name: InsertOwnedWorkspace :one
INSERT INTO workspaces (id, name, dataset_mode, created_by)
VALUES ($1, $2, 'actual', $3)
ON CONFLICT (id) DO NOTHING
RETURNING id, name, timezone, dataset_mode;

-- name: InsertInitialOwner :exec
INSERT INTO workspace_memberships (workspace_id, user_id, role)
VALUES ($1, $2, 'owner');
