CREATE TABLE identity_users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issuer text NOT NULL,
    subject text NOT NULL,
    email text NOT NULL,
    display_name text NOT NULL,
    UNIQUE (issuer, subject)
);

CREATE TABLE identity_login_attempts (
    token_hash bytea PRIMARY KEY,
    verifier text NOT NULL,
    nonce text NOT NULL,
    expires_at timestamptz NOT NULL
);

CREATE TABLE identity_sessions (
    token_hash bytea PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
