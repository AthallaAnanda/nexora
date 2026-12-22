-- name: ListActiveWorkspaceMembers :many
SELECT user_id, role
FROM workspace_memberships
WHERE workspace_id = $1 AND revoked_at IS NULL
ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, user_id;

-- name: ListIdentityProfiles :many
SELECT id, display_name, email
FROM identity_users
WHERE id = ANY(sqlc.arg(user_ids)::uuid[]);

-- name: ChangeWorkspaceMemberRole :execrows
UPDATE workspace_memberships
SET role = sqlc.arg(member_role), task_only = task_only AND sqlc.arg(member_role) = 'viewer'
WHERE workspace_id = $1 AND user_id = $2 AND role IN ('editor', 'viewer') AND revoked_at IS NULL;

-- name: RevokeWorkspaceMember :execrows
UPDATE workspace_memberships
SET revoked_at = now()
WHERE workspace_id = $1 AND user_id = $2 AND role IN ('editor', 'viewer') AND revoked_at IS NULL;
