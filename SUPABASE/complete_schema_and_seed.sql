-- ============================================================================
-- WORKERS MANAGEMENT SYSTEM (WMS) — SUPABASE MASTER DATABASE SETUP
-- Run this entire script in your Supabase SQL Editor to set up schema, RLS, 
-- strict location uniqueness, and initial demo seed data.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. USERS TABLE
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  national_id TEXT UNIQUE,
  phone_number TEXT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','ADMIN','CAPTURER')),
  assigned_location TEXT,
  assigned_location_id TEXT,
  assigned_location_name TEXT,
  account_status TEXT NOT NULL DEFAULT 'Active' CHECK (account_status IN ('Active','Inactive')),
  preferred_language TEXT DEFAULT 'en',
  profile_photo TEXT,
  must_change_password BOOLEAN DEFAULT FALSE,
  daily_rate NUMERIC(12,2),
  team_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ
);

-- 2. LOCATIONS TABLE
CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_lower TEXT GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_locations_name_lower ON locations(name_lower);

-- Foreign Key: users <-> locations
DO $$
BEGIN
  ALTER TABLE users ADD CONSTRAINT fk_users_assigned_location
    FOREIGN KEY (assigned_location_id) REFERENCES locations(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. WORKERS TABLE
CREATE TABLE IF NOT EXISTS workers (
  worker_id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  national_id TEXT UNIQUE NOT NULL,
  capturer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  capturer_name TEXT,
  location_id TEXT REFERENCES locations(id),
  location_name TEXT,
  registered_by TEXT NOT NULL REFERENCES users(id),
  registration_date DATE NOT NULL,
  worker_type TEXT,
  daily_rate NUMERIC(12,2),
  team_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ
);

-- 4. ATTENDANCE TABLE
CREATE TABLE IF NOT EXISTS attendance (
  attendance_id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES workers(worker_id) ON DELETE CASCADE,
  worker_name TEXT,
  capturer_id TEXT NOT NULL REFERENCES users(id),
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT')),
  worker_type TEXT,
  daily_rate NUMERIC(12,2),
  earnings NUMERIC(12,2),
  recorded_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  UNIQUE (worker_id, attendance_date)
);

-- 5. PAYMENTS TABLE
CREATE TABLE IF NOT EXISTS payments (
  payment_id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES workers(worker_id) ON DELETE CASCADE,
  worker_name TEXT,
  national_id TEXT,
  phone_number TEXT,
  capturer_id TEXT NOT NULL REFERENCES users(id),
  capturer_name TEXT,
  payment_period_start DATE NOT NULL,
  payment_period_end DATE NOT NULL,
  present_days INT NOT NULL DEFAULT 0,
  absent_days INT NOT NULL DEFAULT 0,
  daily_rate NUMERIC(12,2) NOT NULL,
  total_earned NUMERIC(12,2) NOT NULL,
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL,
  payment_date DATE,
  recorded_by TEXT REFERENCES users(id),
  reference TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ACTIVITY LOGS TABLE
CREATE TABLE IF NOT EXISTS activity_logs (
  activity_id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  user_name TEXT,
  role TEXT,
  action TEXT NOT NULL,
  description TEXT,
  related_record_id TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  result TEXT NOT NULL DEFAULT 'SUCCESS'
);

-- 7. SECURITY EVENTS TABLE
CREATE TABLE IF NOT EXISTS security_events (
  event_id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  user_name TEXT,
  event_type TEXT NOT NULL,
  description TEXT,
  ip_address TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. SESSIONS TABLE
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

-- 9. SYSTEM SETTINGS TABLE
CREATE TABLE IF NOT EXISTS system_settings (
  id INT PRIMARY KEY DEFAULT 1,
  app_name TEXT NOT NULL DEFAULT 'Workers Management System',
  organization_name TEXT,
  default_daily_rate NUMERIC(12,2) NOT NULL DEFAULT 3000,
  payment_period_days INT NOT NULL DEFAULT 15,
  theme TEXT DEFAULT 'blue',
  language TEXT DEFAULT 'en'
);

-- 10. WORKER TYPE RATES TABLE
CREATE TABLE IF NOT EXISTS worker_type_rates (
  worker_type TEXT PRIMARY KEY,
  daily_rate NUMERIC(12,2) NOT NULL,
  updated_by TEXT REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. PASSWORD RESET & EMAIL TOKENS TABLES
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  requested_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (notification_id, user_id)
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_workers_capturer ON workers(capturer_id);
CREATE INDEX IF NOT EXISTS idx_workers_location ON workers(location_id);
CREATE INDEX IF NOT EXISTS idx_users_location ON users(assigned_location_id);
CREATE INDEX IF NOT EXISTS idx_locations_active ON locations(is_active);
CREATE INDEX IF NOT EXISTS idx_attendance_worker ON attendance(worker_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_payments_worker ON payments(worker_id);
CREATE INDEX IF NOT EXISTS idx_payments_capturer ON payments(capturer_id);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_security_user ON security_events(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_hash ON sessions(token_hash);

-- ============================================================================
-- STRICT ONE-LOCATION-ONE-CAPTURER ENFORCEMENT (Migration 010)
-- ============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_capturer_location 
ON users (assigned_location_id) 
WHERE account_status = 'Active' AND assigned_location_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.check_location_assignment_exclusivity()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.account_status = 'Active' AND NEW.assigned_location_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM users 
      WHERE assigned_location_id = NEW.assigned_location_id 
        AND id != NEW.id 
        AND account_status = 'Active'
    ) THEN
      RAISE EXCEPTION 'Location % is already assigned to another active capturer', NEW.assigned_location_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_location_exclusivity ON users;
CREATE TRIGGER trg_enforce_location_exclusivity
  BEFORE INSERT OR UPDATE OF assigned_location_id, account_status ON users
  FOR EACH ROW
  EXECUTE FUNCTION public.check_location_assignment_exclusivity();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES (Migration 009)
-- ============================================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_type_rates ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT AS $$
BEGIN
  RETURN COALESCE(
    current_setting('request.jwt.claim.role', true),
    (SELECT role FROM public.users WHERE id = auth.uid()::text),
    'ANONYMOUS'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE POLICY "Users can view their own profile or admins view all" ON users
  FOR SELECT USING (id = auth.uid()::text OR public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Super Admins and Admins manage users" ON users
  FOR ALL USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Everyone authenticated can view active locations" ON locations
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "Super Admins and Admins manage locations" ON locations
  FOR ALL USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Admins view all workers" ON workers
  FOR SELECT USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Capturers view only their own registered workers" ON workers
  FOR SELECT USING (capturer_id = auth.uid()::text OR registered_by = auth.uid()::text);

CREATE POLICY "Admins and Capturers insert workers" ON workers
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN') OR (public.get_user_role() = 'CAPTURER' AND capturer_id = auth.uid()::text)));

CREATE POLICY "Admins and owning capturers update workers" ON workers
  FOR UPDATE USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN') OR capturer_id = auth.uid()::text);

CREATE POLICY "Admins delete workers" ON workers
  FOR DELETE USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Admins view all attendance" ON attendance
  FOR SELECT USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Capturers view attendance for their workers" ON attendance
  FOR SELECT USING (capturer_id = auth.uid()::text OR worker_id IN (SELECT worker_id FROM workers WHERE capturer_id = auth.uid()::text));

CREATE POLICY "Admins and Capturers record attendance for their workers" ON attendance
  FOR ALL USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN') OR capturer_id = auth.uid()::text);

CREATE POLICY "Admins manage all payments" ON payments
  FOR ALL USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Capturers view payments for their team" ON payments
  FOR SELECT USING (capturer_id = auth.uid()::text);

CREATE POLICY "Admins view activity and security logs" ON activity_logs
  FOR SELECT USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Admins view security events" ON security_events
  FOR SELECT USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

CREATE POLICY "Users manage own sessions" ON sessions
  FOR ALL USING (user_id = auth.uid()::text);

CREATE POLICY "Everyone view worker type rates" ON worker_type_rates
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins manage worker type rates" ON worker_type_rates
  FOR ALL USING (public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN'));

-- ============================================================================
-- INITIAL SEED DATA
-- Password for all demo accounts: demo123 (bcrypt hash below)
-- ============================================================================
INSERT INTO locations (id, name, description) VALUES
 ('loc_a', 'Location A', 'Main Construction Site A'),
 ('loc_b', 'Location B', 'Secondary Site B')
ON CONFLICT (name_lower) DO NOTHING;

INSERT INTO users (id, full_name, email, password_hash, role, account_status, assigned_location, assigned_location_id, assigned_location_name)
VALUES
 ('u-super', 'Super Admin', 'superadmin@wms.rw', '$2b$10$xgxOdu2jz6QVPmK06o6wQOVSOUlf0Lyfxn6XiqWtcddQ/4fwduUBe', 'SUPER_ADMIN', 'Active', NULL, NULL, NULL),
 ('u-admin', 'Admin User', 'admin@wms.rw', '$2b$10$xgxOdu2jz6QVPmK06o6wQOVSOUlf0Lyfxn6XiqWtcddQ/4fwduUBe', 'ADMIN', 'Active', NULL, NULL, NULL),
 ('u-capt-a', 'Capturer A', 'capturera@wms.rw', '$2b$10$xgxOdu2jz6QVPmK06o6wQOVSOUlf0Lyfxn6XiqWtcddQ/4fwduUBe', 'CAPTURER', 'Active', 'Location A', 'loc_a', 'Location A'),
 ('u-capt-b', 'Capturer B', 'capturerb@wms.rw', '$2b$10$xgxOdu2jz6QVPmK06o6wQOVSOUlf0Lyfxn6XiqWtcddQ/4fwduUBe', 'CAPTURER', 'Active', 'Location B', 'loc_b', 'Location B')
ON CONFLICT (email) DO NOTHING;

INSERT INTO system_settings (id, app_name, default_daily_rate, payment_period_days, language)
VALUES (1, 'Workers Management System', 3000, 15, 'en')
ON CONFLICT (id) DO NOTHING;

INSERT INTO worker_type_rates (worker_type, daily_rate) VALUES
 ('MASON', 15000),
 ('NORMAL_WORKER', 3000),
 ('CARPENTER', 8000),
 ('ELECTRICIAN', 10000),
 ('PLUMBER', 9000),
 ('PAINTER', 7000),
 ('OTHER', 3000)
ON CONFLICT (worker_type) DO NOTHING;
