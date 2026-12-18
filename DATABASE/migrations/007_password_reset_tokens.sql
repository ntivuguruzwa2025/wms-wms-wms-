-- Migration 007: password reset tokens (SUPER ADMIN / ADMIN recovery only)
-- Additive and idempotent: safe to re-run, touches no existing data.
-- Only the SHA-256 hash of each token is stored, never the token itself.
-- The backend also creates this table idempotently at startup
-- (ensurePasswordResetTable), so this file is the canonical record for
-- databases managed manually, matching migration 004's pattern.
--
-- Apply manually against Neon when DATABASE_URL credentials are available:
--   psql "$DATABASE_URL" -f DATABASE/migrations/007_password_reset_tokens.sql

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  requested_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user
  ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_hash
  ON password_reset_tokens(token_hash);
