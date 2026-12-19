-- ============================================================================
-- WMS Migration 010: Strict One-Location-One-Capturer Database Enforcement
-- Ensures at the database level that no two active users/capturers share the same assigned location.
-- ============================================================================

-- Create a unique partial index on users where account_status = 'Active' and assigned_location_id is not null
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_capturer_location 
ON users (assigned_location_id) 
WHERE account_status = 'Active' AND assigned_location_id IS NOT NULL;

-- Function to safely validate location assignment before insert/update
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

-- Drop trigger if exists and recreate
DROP TRIGGER IF EXISTS trg_enforce_location_exclusivity ON users;
CREATE TRIGGER trg_enforce_location_exclusivity
  BEFORE INSERT OR UPDATE OF assigned_location_id, account_status ON users
  FOR EACH ROW
  EXECUTE FUNCTION public.check_location_assignment_exclusivity();
