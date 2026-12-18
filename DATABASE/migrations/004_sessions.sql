-- Migration 004: revocable server-side sessions
-- Additive and idempotent. No existing table, row, user, worker, attendance,
-- payment, location or log is dropped, altered or deleted.
--
-- Why: a JWT alone cannot be revoked. Each login now also creates a row here;
-- the API accepts a token only while its session row is unrevoked and unexpired.
-- Logout, password change and browser refresh revoke the row, so a copied token
-- stops working immediately.
--
-- The backend also runs this DDL on boot (BACKEND/server/sessions.js), so an
-- existing Neon database is upgraded automatically on the next deploy. Running
-- it manually is optional and safe:
--   psql "$DATABASE_URL" -f DATABASE/migrations/004_sessions.sql

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_hash ON sessions(token_hash);
