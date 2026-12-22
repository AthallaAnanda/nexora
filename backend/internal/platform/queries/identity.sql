-- name: DeleteExpiredLoginAttempts :exec
DELETE FROM identity_login_attempts WHERE expires_at <= now();

-- name: DeleteExpiredSessions :exec
DELETE FROM identity_sessions WHERE expires_at <= now();

-- name: CreateLoginAttempt :exec
INSERT INTO identity_login_attempts (token_hash, verifier, nonce, expires_at)
VALUES ($1, $2, $3, $4);

-- name: ConsumeLoginAttempt :one
DELETE FROM identity_login_attempts
WHERE token_hash = $1 AND expires_at > now()
RETURNING verifier, nonce;

-- name: UpsertIdentityUser :one
INSERT INTO identity_users (issuer, subject, email, display_name)
VALUES ($1, $2, $3, $4)
ON CONFLICT (issuer, subject) DO UPDATE
SET email = excluded.email, display_name = excluded.display_name
RETURNING id;

-- name: CreateSession :exec
INSERT INTO identity_sessions (token_hash, user_id, expires_at)
VALUES ($1, $2, $3);

-- name: GetSessionUser :one
SELECT u.id, u.email, u.display_name
FROM identity_sessions s
JOIN identity_users u ON u.id = s.user_id
WHERE s.token_hash = $1 AND s.expires_at > now();

-- name: DeleteSession :exec
DELETE FROM identity_sessions WHERE token_hash = $1;
