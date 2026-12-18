-- Demo seed data. Password for all demo accounts: demo123 (bcrypt hash below).
-- Existing rows (conflicting email) are left untouched; run migration 002 first on upgraded DBs.
INSERT INTO locations (id, name) VALUES
 ('loc_a', 'Location A'),
 ('loc_b', 'Location B')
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
