-- name: GrantSalesAdminStore :execrows
INSERT INTO sales_admin_store_grants (workspace_id, store_id, user_id)
SELECT s.workspace_id, s.id, m.user_id
FROM store_connections s
JOIN workspace_memberships m ON m.workspace_id = s.workspace_id
WHERE s.workspace_id = sqlc.arg(workspace_id) AND s.id = sqlc.arg(store_id) AND s.status <> 'archived'
  AND m.user_id = sqlc.arg(user_id) AND m.role = 'viewer' AND m.task_only AND m.revoked_at IS NULL
ON CONFLICT (workspace_id, store_id, user_id) DO UPDATE SET revoked_at = NULL;

-- name: RestrictViewerToTasks :execrows
UPDATE workspace_memberships
SET task_only = true
WHERE workspace_id = $1 AND user_id = $2 AND role = 'viewer' AND revoked_at IS NULL;

-- name: RevokeSalesAdminStore :execrows
UPDATE sales_admin_store_grants
SET revoked_at = now()
WHERE workspace_id = $1 AND store_id = $2 AND user_id = $3 AND revoked_at IS NULL;

-- name: RevokeAllSalesAdminStores :exec
UPDATE sales_admin_store_grants
SET revoked_at = now()
WHERE workspace_id = $1 AND user_id = $2 AND revoked_at IS NULL;

-- name: FlagSalesAdminTasks :exec
UPDATE conversation_tasks
SET status = 'needs_reassignment'
WHERE workspace_id = $1 AND assignee_id = $2 AND status = 'assigned'
  AND store_id = $3;

-- name: GetAssignedSalesAdminTask :one
SELECT id, store_id, status
FROM conversation_tasks
WHERE workspace_id = $1 AND id = $2;

-- name: FlagAllGrantedSalesAdminTasks :exec
UPDATE conversation_tasks t
SET status = 'needs_reassignment'
WHERE t.workspace_id = sqlc.arg(workspace_id) AND t.assignee_id = sqlc.arg(assignee_id) AND t.status = 'assigned'
  AND EXISTS (
      SELECT 1 FROM sales_admin_store_grants g
      WHERE g.workspace_id = t.workspace_id AND g.store_id = t.store_id
        AND g.user_id = t.assignee_id AND g.revoked_at IS NULL
  );
