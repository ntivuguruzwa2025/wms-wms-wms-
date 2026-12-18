-- WMS PostgreSQL Schema (Neon)
-- Run: psql $DATABASE_URL -f db/schema.sql

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  national_id TEXT UNIQUE,
  phone_number TEXT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','ADMIN','CAPTURER')),
  assigned_location TEXT,
  account_status TEXT NOT NULL DEFAULT 'Active' CHECK (account_status IN ('Active','Inactive')),
  preferred_language TEXT DEFAULT 'en',
  profile_photo TEXT,
  must_change_password BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS workers (
  worker_id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  national_id TEXT UNIQUE NOT NULL,
  capturer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  capturer_name TEXT,
  registered_by TEXT NOT NULL REFERENCES users(id),
  registration_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS attendance (
  attendance_id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES workers(worker_id) ON DELETE CASCADE,
  worker_name TEXT,
  capturer_id TEXT NOT NULL REFERENCES users(id),
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT')),
  recorded_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  UNIQUE (worker_id, attendance_date)
);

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

CREATE TABLE IF NOT EXISTS security_events (
  event_id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  user_name TEXT,
  event_type TEXT NOT NULL,
  description TEXT,
  ip_address TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  id INT PRIMARY KEY DEFAULT 1,
  app_name TEXT NOT NULL DEFAULT 'Workers Management System',
  organization_name TEXT,
  default_daily_rate NUMERIC(12,2) NOT NULL DEFAULT 3000,
  payment_period_days INT NOT NULL DEFAULT 15,
  theme TEXT DEFAULT 'blue',
  language TEXT DEFAULT 'en'
);

CREATE INDEX IF NOT EXISTS idx_workers_capturer ON workers(capturer_id);
CREATE INDEX IF NOT EXISTS idx_attendance_worker ON attendance(worker_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_payments_worker ON payments(worker_id);
CREATE INDEX IF NOT EXISTS idx_payments_capturer ON payments(capturer_id);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_security_user ON security_events(user_id);
