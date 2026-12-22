-- name: InsertWorkspaceInvitation :execrows
INSERT INTO workspace_invitations (token_hash, workspace_id, email, role, invited_by, expires_at)
SELECT sqlc.arg(token_hash), m.workspace_id, sqlc.arg(email), sqlc.arg(role), m.user_id, sqlc.arg(expires_at)
FROM workspace_memberships m
WHERE m.workspace_id = sqlc.arg(workspace_id)
  AND m.user_id = sqlc.arg(invited_by)
  AND m.role = 'owner'
  AND m.revoked_at IS NULL;

-- name: ClaimWorkspaceInvitation :one
UPDATE workspace_invitations
SET accepted_at = now(), accepted_by = sqlc.arg(user_id)
WHERE token_hash = sqlc.arg(token_hash) AND expires_at > now() AND accepted_at IS NULL AND revoked_at IS NULL
RETURNING workspace_id, role;

-- name: InsertInvitedMembership :execrows
INSERT INTO workspace_memberships (workspace_id, user_id, role)
VALUES ($1, $2, $3)
ON CONFLICT (workspace_id, user_id) DO NOTHING;

-- name: ListWorkspaceInvitations :many
SELECT id, email, role, expires_at, CASE
    WHEN accepted_at IS NOT NULL THEN 'accepted'
    WHEN revoked_at IS NOT NULL THEN 'revoked'
    WHEN expires_at <= now() THEN 'expired'
    ELSE 'pending'
END::text AS status
FROM workspace_invitations
WHERE workspace_id = $1
ORDER BY expires_at DESC, id;

-- name: RevokeWorkspaceInvitation :execrows
UPDATE workspace_invitations
SET revoked_at = now()
WHERE workspace_id = $1 AND id = $2
  AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now();
