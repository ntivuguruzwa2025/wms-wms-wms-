-- ============================================================================
-- WMS Supabase Row Level Security (RLS) & Security Policies
-- Phase 1: Database and Security Hardening
-- ============================================================================

-- Enable RLS across all core tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_type_rates ENABLE ROW LEVEL SECURITY;

-- Helper function to get current user role from JWT claims or session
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

-- ----------------------------------------------------------------------------
-- USERS TABLE POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Users can view their own profile or admins view all" ON users
  FOR SELECT USING (
    id = auth.uid()::text 
    OR public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

CREATE POLICY "Super Admins and Admins manage users" ON users
  FOR ALL USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

-- ----------------------------------------------------------------------------
-- LOCATIONS TABLE POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Everyone authenticated can view active locations" ON locations
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "Super Admins and Admins manage locations" ON locations
  FOR ALL USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

-- ----------------------------------------------------------------------------
-- WORKERS TABLE POLICIES (Strict Capturer Isolation)
-- ----------------------------------------------------------------------------
CREATE POLICY "Admins view all workers" ON workers
  FOR SELECT USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

CREATE POLICY "Capturers view only their own registered workers" ON workers
  FOR SELECT USING (
    capturer_id = auth.uid()::text
    OR registered_by = auth.uid()::text
  );

CREATE POLICY "Admins and Capturers insert workers" ON workers
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (
      public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
      OR (public.get_user_role() = 'CAPTURER' AND capturer_id = auth.uid()::text)
    )
  );

CREATE POLICY "Admins and owning capturers update workers" ON workers
  FOR UPDATE USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
    OR capturer_id = auth.uid()::text
  );

CREATE POLICY "Admins delete workers" ON workers
  FOR DELETE USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

-- ----------------------------------------------------------------------------
-- ATTENDANCE TABLE POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Admins view all attendance" ON attendance
  FOR SELECT USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

CREATE POLICY "Capturers view attendance for their workers" ON attendance
  FOR SELECT USING (
    capturer_id = auth.uid()::text
    OR worker_id IN (SELECT worker_id FROM workers WHERE capturer_id = auth.uid()::text)
  );

CREATE POLICY "Admins and Capturers record attendance for their workers" ON attendance
  FOR ALL USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
    OR capturer_id = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- PAYMENTS TABLE POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Admins manage all payments" ON payments
  FOR ALL USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

CREATE POLICY "Capturers view payments for their team" ON payments
  FOR SELECT USING (
    capturer_id = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- LOGS & SESSIONS POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Admins view activity and security logs" ON activity_logs
  FOR SELECT USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

CREATE POLICY "Admins view security events" ON security_events
  FOR SELECT USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

CREATE POLICY "Users manage own sessions" ON sessions
  FOR ALL USING (
    user_id = auth.uid()::text
  );

CREATE POLICY "Everyone view worker type rates" ON worker_type_rates
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins manage worker type rates" ON worker_type_rates
  FOR ALL USING (
    public.get_user_role() IN ('SUPER_ADMIN', 'ADMIN')
  );
