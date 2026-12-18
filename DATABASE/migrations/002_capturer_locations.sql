-- Migration 002: Capturer location assignment (idempotent, non-destructive)
-- Existing users/workers/attendance are NEVER deleted or rewritten except:
--   (a) a locations row is created for each distinct legacy users.assigned_location text
--   (b) users.assigned_location_id is backfilled from that text (matched by name)
--   (c) workers.location_id/name snapshot is backfilled from the worker's capturer
-- Note: frontend demo ids (u_capturer_a) differ from seed.sql ids (u-capt-a).
-- Backfill therefore joins on the location NAME, never on user id assumptions.

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_lower TEXT GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Duplicate guard: same name (case/space-insensitive) cannot exist twice.
CREATE UNIQUE INDEX IF NOT EXISTS uq_locations_name_lower ON locations(name_lower);

ALTER TABLE users ADD COLUMN IF NOT EXISTS assigned_location_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS assigned_location_name TEXT;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS location_id TEXT;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS location_name TEXT;

DO $$
BEGIN
  ALTER TABLE users ADD CONSTRAINT fk_users_assigned_location
    FOREIGN KEY (assigned_location_id) REFERENCES locations(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE workers ADD CONSTRAINT fk_workers_location
    FOREIGN KEY (location_id) REFERENCES locations(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Backfill locations from legacy free-text assigned_location values.
INSERT INTO locations (id, name)
SELECT 'loc_' || md5(lower(btrim(assigned_location))), btrim(assigned_location)
FROM users
WHERE assigned_location IS NOT NULL AND btrim(assigned_location) <> ''
ON CONFLICT (name_lower) DO NOTHING;

-- Backfill users FK + snapshot name from legacy text.
UPDATE users u SET
  assigned_location_id = l.id,
  assigned_location_name = l.name
FROM locations l
WHERE u.assigned_location_id IS NULL
  AND u.assigned_location IS NOT NULL
  AND l.name_lower = lower(btrim(u.assigned_location));

-- Backfill worker location snapshot from each worker's capturer (capturer-private workers keep their capturer).
UPDATE workers w SET
  location_id = u.assigned_location_id,
  location_name = u.assigned_location_name
FROM users u
WHERE w.capturer_id = u.id AND w.location_id IS NULL AND u.assigned_location_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_location ON users(assigned_location_id);
CREATE INDEX IF NOT EXISTS idx_workers_location ON workers(location_id);
CREATE INDEX IF NOT EXISTS idx_locations_active ON locations(is_active);
