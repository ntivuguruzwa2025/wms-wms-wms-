// Password recovery tests (SUPER ADMIN / ADMIN only) + worker location
// derivation from the assigned capturer.
// Database: pg-mem with a test-only harness DDL (same pattern as the
// location/workforce suites). The mailer is stubbed on the module object so
// tests capture the reset link without any real SMTP credentials.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-at-least-16-chars';
process.env.FRONTEND_ORIGIN = 'https://wms.example';
process.env.FRONTEND_PUBLIC_URL = 'https://wms.example';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { newDb } = require('pg-mem');

const mailer = require('../server/mailer.js');
const sentMails = [];
mailer.sendPasswordResetEmail = async ({ to, resetUrl }) => {
  sentMails.push({ to, resetUrl });
  return { delivered: true };
};
const { app, setPool } = require('../server/index.js');

const HARNESS_DDL = `
CREATE TABLE users (
  id TEXT PRIMARY KEY, full_name TEXT NOT NULL, national_id TEXT UNIQUE,
  phone_number TEXT, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','ADMIN','CAPTURER')),
  assigned_location TEXT, assigned_location_id TEXT, assigned_location_name TEXT,
  account_status TEXT NOT NULL DEFAULT 'Active' CHECK (account_status IN ('Active','Inactive')),
  preferred_language TEXT DEFAULT 'en', profile_photo TEXT,
  must_change_password BOOLEAN DEFAULT FALSE, daily_rate NUMERIC(12,2), team_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_login TIMESTAMPTZ
);
CREATE TABLE locations (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_lower TEXT,
  description TEXT, is_active BOOLEAN NOT NULL DEFAULT TRUE, created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_locations_name_lower ON locations(name_lower);
ALTER TABLE users ADD CONSTRAINT fk_users_assigned_location
  FOREIGN KEY (assigned_location_id) REFERENCES locations(id);
CREATE TABLE workers (
  worker_id TEXT PRIMARY KEY, full_name TEXT NOT NULL, phone_number TEXT NOT NULL,
  national_id TEXT UNIQUE NOT NULL,
  capturer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  capturer_name TEXT, location_id TEXT REFERENCES locations(id), location_name TEXT,
  registered_by TEXT NOT NULL REFERENCES users(id), registration_date DATE NOT NULL,
  worker_type TEXT, daily_rate NUMERIC(12,2), team_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), archived_at TIMESTAMPTZ
);
CREATE TABLE attendance (
  attendance_id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES workers(worker_id) ON DELETE CASCADE,
  worker_name TEXT, capturer_id TEXT NOT NULL REFERENCES users(id),
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT')),
  worker_type TEXT, daily_rate NUMERIC(12,2), earnings NUMERIC(12,2),
  recorded_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ,
  UNIQUE (worker_id, attendance_date)
);
CREATE TABLE worker_type_rates (
  worker_type TEXT PRIMARY KEY, daily_rate NUMERIC(12,2) NOT NULL,
  updated_by TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE capturer_attendance (
  attendance_id TEXT PRIMARY KEY, capturer_id TEXT NOT NULL, capturer_name TEXT,
  attendance_date DATE NOT NULL, status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT')),
  daily_rate NUMERIC(12,2) NOT NULL, earnings NUMERIC(12,2) NOT NULL DEFAULT 0,
  recorded_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ, UNIQUE (capturer_id, attendance_date));
CREATE TABLE tasks (
  task_id TEXT PRIMARY KEY, capturer_id TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT NOT NULL, assigned_date DATE NOT NULL, deadline DATE,
  status TEXT NOT NULL DEFAULT 'PENDING', completed_at TIMESTAMPTZ,
  assigned_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ);
CREATE TABLE payments (
  payment_id TEXT PRIMARY KEY, worker_id TEXT NOT NULL, worker_name TEXT,
  national_id TEXT, phone_number TEXT, capturer_id TEXT NOT NULL, capturer_name TEXT,
  payment_period_start DATE NOT NULL, payment_period_end DATE NOT NULL,
  present_days INT NOT NULL DEFAULT 0, absent_days INT NOT NULL DEFAULT 0,
  daily_rate NUMERIC(12,2) NOT NULL, total_earned NUMERIC(12,2) NOT NULL,
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0, remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0, payment_status TEXT NOT NULL,
  payment_date DATE, recorded_by TEXT, reference TEXT, notes TEXT, member_type TEXT DEFAULT 'WORKER',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE activity_logs (
  activity_id TEXT PRIMARY KEY, user_id TEXT, user_name TEXT, role TEXT,
  action TEXT NOT NULL, description TEXT, related_record_id TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(), result TEXT NOT NULL DEFAULT 'SUCCESS');
CREATE TABLE security_events (
  event_id TEXT PRIMARY KEY, user_id TEXT, user_name TEXT, event_type TEXT NOT NULL,
  description TEXT, ip_address TEXT, timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL, ip_address TEXT, user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ, revoked_reason TEXT);
`;

let pool, server, base, schemaMode;

function pgPool(db) {
  if (db.adapters.createPgPool) return db.adapters.createPgPool();
  const { Pool } = db.adapters.createPg();
  return new Pool();
}

async function makePool() {
  try {
    const db = newDb();
    const p = pgPool(db);
    const schema = fs.readFileSync(path.join(__dirname, '../../DATABASE/schema.sql'), 'utf8');
    await p.query(schema);
    schemaMode = 'production schema.sql on pg-mem';
    return p;
  } catch (e) {
    console.log(`[test] production schema not runnable on pg-mem (${e.message.split('\n')[0]}); using harness DDL`);
  }
  const db = newDb();
  try {
    db.public.registerFunction({
      name: 'btrim', args: ['text'], returns: 'text',
      implementation: (v) => (v == null ? null : String(v).trim()),
    });
  } catch (_) { /* already registered or unavailable */ }
  const p = pgPool(db);
  await p.query(HARNESS_DDL);
  schemaMode = 'harness DDL (test-only) on pg-mem';
  return p;
}

async function req(method, url, { token, body } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch (_) { /* empty body */ }
  return { status: res.status, json };
}

async function seedUser(id, fullName, email, nid, role, locId, locName) {
  await pool.query(
    `INSERT INTO users (id,full_name,national_id,phone_number,email,password_hash,role,assigned_location,assigned_location_id,assigned_location_name,account_status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Active')`,
    [id, fullName, nid, '0780000000', email, bcrypt.hashSync('demo123', 10), role, locName, locId, locName]);
}

async function login(email, password = 'demo123') {
  return req('POST', '/api/auth/login', { body: { email, password } });
}

function tokenFromLatestMail(email) {
  const mail = [...sentMails].reverse().find((m) => m.to === email);
  assert.ok(mail, `expected a reset email for ${email}`);
  const m = mail.resetUrl.match(/[?&]token=([0-9a-f]+)/);
  assert.ok(m, 'reset email must carry a token link');
  return m[1];
}

before(async () => {
  pool = await makePool();
  setPool(pool);
  await pool.query("INSERT INTO locations (id,name,description,created_by) VALUES ('loc_kigali','Kigali','K',NULL),('loc_huye','Huye','H',NULL),('loc_musanze','Musanze','M',NULL)");
  if (schemaMode.startsWith('harness')) await pool.query('UPDATE locations SET name_lower = lower(name)');
  await pool.query(`INSERT INTO worker_type_rates (worker_type, daily_rate) VALUES
    ('MASON',15000),('NORMAL_WORKER',3000),('CARPENTER',8000),('ELECTRICIAN',10000),
    ('PLUMBER',9000),('PAINTER',7000),('OTHER',3000) ON CONFLICT (worker_type) DO NOTHING`);
  await seedUser('u-super', 'Super Admin', 'superadmin@wms.rw', '1000000000000001', 'SUPER_ADMIN', null, null);
  await seedUser('u-admin', 'Admin User', 'admin@wms.rw', '1000000000000002', 'ADMIN', null, null);
  await seedUser('u-cap1', 'Capturer Kigali', 'cap1@wms.rw', '1000000000000003', 'CAPTURER', 'loc_kigali', 'Kigali');
  await seedUser('u-cap2', 'Capturer Huye', 'cap2@wms.rw', '1000000000000004', 'CAPTURER', 'loc_huye', 'Huye');
  await pool.query("UPDATE users SET daily_rate=5000, team_id='team_'||id WHERE role='CAPTURER'");

  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  console.log(`[test] schema mode: ${schemaMode}; base ${base}`);
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (pool && pool.end) await pool.end().catch(() => {});
});

test('migration 007 file defines hashed, single-use reset tokens', async () => {
  const mig = fs.readFileSync(path.join(__dirname, '../../DATABASE/migrations/007_password_reset_tokens.sql'), 'utf8');
  assert.ok(mig.includes('CREATE TABLE IF NOT EXISTS password_reset_tokens'));
  assert.ok(mig.includes('token_hash'));
  assert.ok(mig.includes('expires_at'));
  assert.ok(mig.includes('used_at'));
});

test('worker registration: no location required; location derived from the assigned capturer', async () => {
  const cap1 = await login('cap1@wms.rw');
  assert.equal(cap1.status, 200);
  // No locationId / locationName in the body at all.
  const created = await req('POST', '/api/workers', {
    token: cap1.json.token,
    body: { fullName: 'Kigali Worker', phoneNumber: '0787111001', nationalId: '4000000000000001' },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  assert.equal(created.json.worker.capturer_id, 'u-cap1');
  assert.equal(created.json.worker.location_id, 'loc_kigali', 'location must come from the capturer');
  assert.equal(created.json.worker.location_name, 'Kigali');

  // A conflicting location value from the client is ignored (never trusted, never fatal).
  const cap2 = await login('cap2@wms.rw');
  const sneaky = await req('POST', '/api/workers', {
    token: cap2.json.token,
    body: { fullName: 'Huye Worker', phoneNumber: '0787111002', nationalId: '4000000000000002', locationId: 'loc_kigali', locationName: 'Kigali' },
  });
  assert.equal(sneaky.status, 201, JSON.stringify(sneaky.json));
  assert.equal(sneaky.json.worker.location_id, 'loc_huye');
  assert.equal(sneaky.json.worker.location_name, 'Huye');
  assert.equal(sneaky.json.worker.capturer_id, 'u-cap2');

  // Admin registering for a capturer also derives location from that capturer.
  const admin = await login('admin@wms.rw');
  const byAdmin = await req('POST', '/api/workers', {
    token: admin.json.token,
    body: { fullName: 'Admin Assigned Worker', phoneNumber: '0787111003', nationalId: '4000000000000003', capturerId: 'u-cap2' },
  });
  assert.equal(byAdmin.status, 201, JSON.stringify(byAdmin.json));
  assert.equal(byAdmin.json.worker.location_name, 'Huye');

  // But a capturer naming ANOTHER capturer is still rejected (isolation preserved).
  const spoof = await req('POST', '/api/workers', {
    token: cap1.json.token,
    body: { fullName: 'Spoof Worker', phoneNumber: '0787111004', nationalId: '4000000000000004', capturerId: 'u-cap2' },
  });
  assert.equal(spoof.status, 403);
});

test('forgot password: unknown email gets the neutral response and no email is sent', async () => {
  const before = sentMails.length;
  const r = await req('POST', '/api/auth/forgot-password', { body: { email: 'nobody@wms.rw' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(sentMails.length, before, 'no mail may be sent for unknown emails');
});

test('forgot password: CAPTURER is denied with the restricted message (role never trusted from client)', async () => {
  const before = sentMails.length;
  const r = await req('POST', '/api/auth/forgot-password', {
    body: { email: 'cap1@wms.rw', role: 'SUPER_ADMIN' },
  });
  assert.equal(r.status, 403);
  assert.equal(r.json.error.code, 'PASSWORD_RESET_UNAVAILABLE');
  assert.equal(r.json.error.message, 'Password recovery is not available for this account. Please contact your administrator.');
  assert.equal(sentMails.length, before, 'no reset mail for capturers');
  const auditRows = await pool.query("SELECT action FROM activity_logs WHERE action='PASSWORD_RESET_DENIED'");
  assert.ok(auditRows.rows.length >= 1, 'capturer denial must be audited');
});

test('forgot password: ADMIN gets a hashed 15-minute token emailed (never stored in plaintext)', async () => {
  const r = await req('POST', '/api/auth/forgot-password', { body: { email: 'admin@wms.rw' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.ok(!JSON.stringify(r.json).includes('token'), 'response must not leak the token');

  const token = tokenFromLatestMail('admin@wms.rw');
  const rows = await pool.query('SELECT * FROM password_reset_tokens WHERE user_id=$1', ['u-admin']);
  assert.ok(rows.rows.length >= 1);
  const row = rows.rows[rows.rows.length - 1];
  assert.notEqual(row.token_hash, token, 'only the hash may be stored');
  assert.equal(row.token_hash, require('crypto').createHash('sha256').update(token).digest('hex'));
  const ttlMs = new Date(row.expires_at).getTime() - Date.now();
  assert.ok(ttlMs > 14 * 60 * 1000 && ttlMs <= 15 * 60 * 1000, `token should expire in ~15 minutes, got ${ttlMs}ms`);
});

test('reset password: full flow — new password works, old password rejected, sessions invalidated, token single-use', async () => {
  // Open a live session for the admin first (must die on reset).
  const sessionA = await login('admin@wms.rw');
  assert.equal(sessionA.status, 200);
  await req('POST', '/api/auth/forgot-password', { body: { email: 'admin@wms.rw' } });
  const token = tokenFromLatestMail('admin@wms.rw');

  // Weak password rejected; token NOT consumed.
  const weak = await req('POST', '/api/auth/reset-password', {
    body: { token, newPassword: '123', confirmPassword: '123' },
  });
  assert.equal(weak.status, 400);
  assert.equal(weak.json.error.code, 'PASSWORD_WEAK');

  // Mismatched confirmation rejected.
  const mismatch = await req('POST', '/api/auth/reset-password', {
    body: { token, newPassword: 'newSecret123', confirmPassword: 'different123' },
  });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.json.error.code, 'PASSWORD_MISMATCH');

  // Correct reset succeeds.
  const ok = await req('POST', '/api/auth/reset-password', {
    body: { token, newPassword: 'newSecret123', confirmPassword: 'newSecret123' },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal(ok.json.ok, true);

  // Old password rejected, new password works.
  assert.equal((await login('admin@wms.rw', 'demo123')).status, 401);
  const relogin = await login('admin@wms.rw', 'newSecret123');
  assert.equal(relogin.status, 200);
  assert.equal(relogin.json.user.role, 'ADMIN', 'role must be unchanged by recovery');

  // The pre-reset session is invalidated.
  const replay = await req('GET', '/api/auth/me', { token: sessionA.json.token });
  assert.equal(replay.status, 401);

  // The used token cannot be replayed.
  const reuse = await req('POST', '/api/auth/reset-password', {
    body: { token, newPassword: 'anotherSecret1', confirmPassword: 'anotherSecret1' },
  });
  assert.equal(reuse.status, 400);
  assert.equal(reuse.json.error.code, 'RESET_TOKEN_INVALID');

  const auditRows = await pool.query("SELECT action FROM activity_logs WHERE action='PASSWORD_RESET'");
  assert.ok(auditRows.rows.length >= 1, 'completed reset must be audited');
});

test('reset password: wrong token and expired token are rejected', async () => {
  const wrong = await req('POST', '/api/auth/reset-password', {
    body: { token: 'deadbeef'.repeat(8), newPassword: 'someSecret123', confirmPassword: 'someSecret123' },
  });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.json.error.code, 'RESET_TOKEN_INVALID');

  await req('POST', '/api/auth/forgot-password', { body: { email: 'superadmin@wms.rw' } });
  const token = tokenFromLatestMail('superadmin@wms.rw');
  // Simulate expiry (in production this is simply 15 minutes passing).
  await pool.query('UPDATE password_reset_tokens SET expires_at = NOW() - INTERVAL \'1 minute\' WHERE user_id=$1 AND used_at IS NULL', ['u-super']);
  const expired = await req('POST', '/api/auth/reset-password', {
    body: { token, newPassword: 'someSecret123', confirmPassword: 'someSecret123' },
  });
  assert.equal(expired.status, 400);
  assert.equal(expired.json.error.code, 'RESET_TOKEN_INVALID');

  // Super admin password untouched by the failed attempts.
  assert.equal((await login('superadmin@wms.rw')).status, 200);
});

test('reset password: a new request invalidates earlier unused tokens', async () => {
  await req('POST', '/api/auth/forgot-password', { body: { email: 'superadmin@wms.rw' } });
  const first = tokenFromLatestMail('superadmin@wms.rw');
  await req('POST', '/api/auth/forgot-password', { body: { email: 'superadmin@wms.rw' } });
  const second = [...sentMails].reverse().find((m) => m.to === 'superadmin@wms.rw').resetUrl.match(/[?&]token=([0-9a-f]+)/)[1];
  assert.notEqual(first, second);

  const stale = await req('POST', '/api/auth/reset-password', {
    body: { token: first, newPassword: 'superSecret123', confirmPassword: 'superSecret123' },
  });
  assert.equal(stale.status, 400);
  assert.equal(stale.json.error.code, 'RESET_TOKEN_INVALID');

  const fresh = await req('POST', '/api/auth/reset-password', {
    body: { token: second, newPassword: 'superSecret123', confirmPassword: 'superSecret123' },
  });
  assert.equal(fresh.status, 200, JSON.stringify(fresh.json));
  assert.equal((await login('superadmin@wms.rw', 'demo123')).status, 401);
  assert.equal((await login('superadmin@wms.rw', 'superSecret123')).status, 200);
});
