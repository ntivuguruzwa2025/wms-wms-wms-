-- Migration 003: per-user preferred language (i18n persistence).
-- Additive and idempotent; does not touch users/workers/attendance rows.
-- Fresh schema.sql already includes preferred_language; this covers upgraded DBs
-- created before 002/003 (no-op there thanks to IF NOT EXISTS).
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_language TEXT DEFAULT 'en';
