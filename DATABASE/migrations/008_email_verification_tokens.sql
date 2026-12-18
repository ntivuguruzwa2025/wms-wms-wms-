-- Migration 008: SUPER ADMIN email change verification tokens
-- Additive and idempotent: safe to re-run, touches no existing data.
-- Only the SHA-256 hash of each token is stored, never the token itself.
-- The backend also creates this table idempotently at startup
-- (ensureEmailChangeTable), so this file is the canonical record for
-- databases managed manually, matching migration 007's pattern.

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  new_email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  requested_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verification_user
  ON email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_hash
  ON email_verification_tokens(token_hash);

CREATE OR REPLACE VIEW email_change_tokens AS
  SELECT * FROM email_verification_tokens;
