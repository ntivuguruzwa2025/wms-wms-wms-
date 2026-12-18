-- Migration 006: Worker types & daily rates, capturer teams, capturer
-- attendance and capturer tasks (additive, idempotent, non-destructive).
--
-- Apply manually by the database owner (never automatically on boot):
--   psql "$DATABASE_URL" -f DATABASE/migrations/006_workforce_rates_teams_tasks.sql
--
-- Guarantees:
--   * No table is dropped or rebuilt; existing rows keep all current values.
--   * Every statement is safe to re-run (IF NOT EXISTS / ON CONFLICT DO NOTHING).
--   * Rate snapshots are taken at attendance-recording time (see server), so
--     later rate changes never rewrite historical earnings.
--   * A team's leader is its capturer: users.team_id = 'team_' || users.id.

-- ---------------------------------------------------------------------------
-- Users: capturer daily rate + team identity
-- ---------------------------------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_rate NUMERIC(12,2);
ALTER TABLE users ADD COLUMN IF NOT EXISTS team_id TEXT;

-- Backfill for existing capturers only (admins keep NULL rates).
UPDATE users SET daily_rate = 5000 WHERE role = 'CAPTURER' AND daily_rate IS NULL;
UPDATE users SET team_id = 'team_' || id WHERE role = 'CAPTURER' AND team_id IS NULL;

-- ---------------------------------------------------------------------------
-- Workers: type, personal daily rate, team identity
-- ---------------------------------------------------------------------------
ALTER TABLE workers ADD COLUMN IF NOT EXISTS worker_type TEXT;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS daily_rate NUMERIC(12,2);
ALTER TABLE workers ADD COLUMN IF NOT EXISTS team_id TEXT;

-- Backfill legacy workers as NORMAL_WORKER at the type's default rate.
UPDATE workers SET worker_type = 'NORMAL_WORKER' WHERE worker_type IS NULL;
UPDATE workers SET daily_rate = 3000 WHERE daily_rate IS NULL;
UPDATE workers SET team_id = 'team_' || capturer_id WHERE team_id IS NULL;

-- ---------------------------------------------------------------------------
-- Attendance: snapshot worker type/rate and earned amount per day
-- ---------------------------------------------------------------------------
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS worker_type TEXT;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS daily_rate NUMERIC(12,2);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS earnings NUMERIC(12,2);

-- Backfill historical rows from the worker's current rate without changing status.
UPDATE attendance a
SET worker_type = w.worker_type,
    daily_rate = COALESCE(w.daily_rate, 3000),
    earnings = CASE WHEN a.status = 'PRESENT' THEN COALESCE(w.daily_rate, 3000) ELSE 0 END
FROM workers w
WHERE a.worker_id = w.worker_id AND a.daily_rate IS NULL;

-- ---------------------------------------------------------------------------
-- Worker type default rates (admin-configurable; new records only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS worker_type_rates (
  worker_type TEXT PRIMARY KEY,
  daily_rate NUMERIC(12,2) NOT NULL CHECK (daily_rate > 0),
  updated_by TEXT REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO worker_type_rates (worker_type, daily_rate) VALUES
  ('MASON', 15000),
  ('NORMAL_WORKER', 3000),
  ('CARPENTER', 8000),
  ('ELECTRICIAN', 10000),
  ('PLUMBER', 9000),
  ('PAINTER', 7000),
  ('OTHER', 3000)
ON CONFLICT (worker_type) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Capturer attendance (one row per capturer per day; rate snapshot kept)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS capturer_attendance (
  attendance_id TEXT PRIMARY KEY,
  capturer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  capturer_name TEXT,
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT')),
  daily_rate NUMERIC(12,2) NOT NULL,
  earnings NUMERIC(12,2) NOT NULL DEFAULT 0,
  recorded_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  UNIQUE (capturer_id, attendance_date)
);

-- ---------------------------------------------------------------------------
-- Capturer tasks (assigned by admins, tracked by the owning capturer)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  task_id TEXT PRIMARY KEY,
  capturer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  assigned_date DATE NOT NULL,
  deadline DATE,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','IN_PROGRESS','COMPLETED','CANCELLED')),
  completed_at TIMESTAMPTZ,
  assigned_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

-- ---------------------------------------------------------------------------
-- Payments: distinguish worker vs capturer payment rows
-- ---------------------------------------------------------------------------
ALTER TABLE payments ADD COLUMN IF NOT EXISTS member_type TEXT NOT NULL DEFAULT 'WORKER';

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_capturer_attendance_capturer ON capturer_attendance(capturer_id);
CREATE INDEX IF NOT EXISTS idx_capturer_attendance_date ON capturer_attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_tasks_capturer ON tasks(capturer_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_workers_team ON workers(team_id);
CREATE INDEX IF NOT EXISTS idx_users_team ON users(team_id);
