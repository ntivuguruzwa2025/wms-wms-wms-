// Backend API tests: capturer location assignment + capturer-private workers.
// Database: pg-mem (in-memory Postgres stand-in) because no DATABASE_URL/psql is
// available in this environment. The REAL DATABASE/schema.sql is attempted first;
// pg-mem cannot run some constructs (uuid-ossp extension, DO blocks, generated
// columns), so on failure a distilled harness DDL (test-only, same tables/columns/
// constraints the API uses) is used. Production schema is never weakened for tests.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-at-least-16-chars';
// CORS allowlist used by the security tests below.
process.env.FRONTEND_ORIGIN = 'https://wms.example';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { newDb } = require('pg-mem');

const { app, setPool } = require('../server/index.js');

const HARNESS_DDL = `
CREATE TABLE users (
  id TEXT PRIMARY KEY, full_name TEXT NOT NULL, national_id TEXT UNIQUE,
  phone_number TEXT, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','ADMIN','CAPTURER')),
  assigned_location TEXT, assigned_location_id TEXT, assigned_location_name TEXT,
  account_status TEXT NOT NULL DEFAULT 'Active' CHECK (account_status IN ('Active','Inactive')),
  preferred_language TEXT DEFAULT 'en', profile_photo TEXT,
  must_change_password BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_login TIMESTAMPTZ
);
CREATE TABLE locations (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_lower TEXT,
  description TEXT, is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT REFERENCES users(id),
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), archived_at TIMESTAMPTZ
);
CREATE TABLE attendance (
  attendance_id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES workers(worker_id) ON DELETE CASCADE,
  worker_name TEXT, capturer_id TEXT NOT NULL REFERENCES users(id),
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT')),
  recorded_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ,
  UNIQUE (worker_id, attendance_date)
);
CREATE TABLE activity_logs (
  activity_id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), user_name TEXT,
  role TEXT, action TEXT NOT NULL, description TEXT, related_record_id TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(), result TEXT NOT NULL DEFAULT 'SUCCESS'
);
CREATE TABLE security_events (
  event_id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), user_name TEXT,
  event_type TEXT NOT NULL, description TEXT, ip_address TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL, ip_address TEXT, user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ, revoked_reason TEXT
);
`;

let pool, server, base, schemaMode;
const tokens = {};
let worker1Id;

function pgPool(db) {
  // pg-mem v3: db.adapters.createPg().Pool; older v2 had createPgPool().
  if (db.adapters.createPgPool) return db.adapters.createPgPool();
  const { Pool } = db.adapters.createPg();
  return new Pool();
}

function registerCompatFunctions(db) {
  // pg-mem implements few native functions; API duplicate-check uses btrim(text).
  // Correct pg-mem v3 registration shape: args as type strings (probed).
  try {
    db.public.registerFunction({
      name: 'btrim',
      args: ['text'],
      returns: 'text',
      implementation: (v) => (v == null ? null : String(v).trim()),
    });
  } catch (e) { console.log('[test] btrim registration skipped:', e.message); }
}

async function makePool() {
  // Attempt 1: production schema verbatim.
  try {
    const db = newDb();
    const p = pgPool(db);
    const schema = fs.readFileSync(path.join(__dirname, '../../DATABASE/schema.sql'), 'utf8');
    await p.query(schema);
    schemaMode = 'production schema.sql on pg-mem';
    return p;
  } catch (e) {
    console.log(`[test] production schema not runnable on pg-mem (${e.message.split('\n')[0]}); using test-only harness DDL`);
  }
  // Attempt 2: harness DDL (test-only).
  const db = newDb();
  registerCompatFunctions(db);
  const p = pgPool(db);
  await p.query(HARNESS_DDL);
  await p.query("UPDATE locations SET name_lower = lower(name)");
  schemaMode = 'harness DDL (test-only) on pg-mem';
  return p;
}

async function req(method, url, { token, body, headers: extraHeaders } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extraHeaders || {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch (_) { /* empty body */ }
  return { status: res.status, json };
}

async function seedUser(id, fullName, email, nid, role, locId, locName, status = 'Active') {
  await pool.query(
    `INSERT INTO users (id,full_name,national_id,phone_number,email,password_hash,role,assigned_location,assigned_location_id,assigned_location_name,account_status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, fullName, nid, '0780000000', email, bcrypt.hashSync('demo123', 10), role, locName, locId, locName, status]);
}

before(async () => {
  pool = await makePool();
  setPool(pool);
  await pool.query("INSERT INTO locations (id,name,description,created_by) VALUES ('loc_a','Location A','A',NULL),('loc_b','Location B','B',NULL)");
  if (schemaMode.startsWith('harness')) {
    await pool.query("UPDATE locations SET name_lower = lower(name)");
  }
  await seedUser('u-super', 'Super Admin', 'superadmin@wms.rw', '1000000000000001', 'SUPER_ADMIN', null, null);
  await seedUser('u-admin', 'Admin User', 'admin@wms.rw', '1000000000000002', 'ADMIN', null, null);
  await seedUser('u-cap1', 'Capturer One', 'cap1@wms.rw', '1000000000000003', 'CAPTURER', 'loc_a', 'Location A');
  // KEY SETUP: cap2 shares cap1's location (loc_a) from the start.
  await seedUser('u-cap2', 'Capturer Two', 'cap2@wms.rw', '1000000000000004', 'CAPTURER', 'loc_a', 'Location A');
  await seedUser('u-capx', 'Capturer Inactive', 'capx@wms.rw', '1000000000000005', 'CAPTURER', 'loc_a', 'Location A', 'Inactive');

  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  console.log(`[test] schema mode: ${schemaMode}; base ${base}`);
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (pool && pool.end) await pool.end().catch(() => {});
});

test('health + unauthenticated guard', async () => {
  const h = await req('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.json.ok, true);
  const me = await req('GET', '/api/auth/me');
  assert.equal(me.status, 401);
});

test('login: admin succeeds, wrong password 401, inactive capturer 403', async () => {
  const ok = await req('POST', '/api/auth/login', { body: { email: 'admin@wms.rw', password: 'demo123' } });
  assert.equal(ok.status, 200);
  tokens.admin = ok.json.token;
  assert.equal(ok.json.user.role, 'ADMIN');

  const bad = await req('POST', '/api/auth/login', { body: { email: 'admin@wms.rw', password: 'wrong-password' } });
  assert.equal(bad.status, 401);

  const inactive = await req('POST', '/api/auth/login', { body: { email: 'capx@wms.rw', password: 'demo123' } });
  assert.equal(inactive.status, 403);
  assert.equal(inactive.json.error.code, 'ACCOUNT_INACTIVE');

  const c1 = await req('POST', '/api/auth/login', { body: { email: 'cap1@wms.rw', password: 'demo123' } });
  tokens.cap1 = c1.json.token;
  assert.equal(c1.json.user.assignedLocationName, 'Location A');
  const c2 = await req('POST', '/api/auth/login', { body: { email: 'cap2@wms.rw', password: 'demo123' } });
  tokens.cap2 = c2.json.token;
  assert.equal(c2.json.user.assignedLocationId, 'loc_a');
});

test('me reflects fresh DB row (assigned location visible to capturer)', async () => {
  const me = await req('GET', '/api/auth/me', { token: tokens.cap1 });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.assignedLocationName, 'Location A');
});

test('locations: create, duplicate 409 (case-insensitive), capturer role 403, delete in-use 409 / free 200', async () => {
  const created = await req('POST', '/api/locations', { token: tokens.admin, body: { name: 'Location C' } });
  assert.equal(created.status, 201);
  const locC = created.json.location.id;

  const dup = await req('POST', '/api/locations', { token: tokens.admin, body: { name: 'location c' } });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.error.code, 'LOCATION_EXISTS');

  const capAttempt = await req('POST', '/api/locations', { token: tokens.cap1, body: { name: 'Sneaky' } });
  assert.equal(capAttempt.status, 403);

  const listAsCap = await req('GET', '/api/locations', { token: tokens.cap1 });
  assert.equal(listAsCap.status, 403);

  const delInUse = await req('DELETE', '/api/locations/loc_a', { token: tokens.admin });
  assert.equal(delInUse.status, 409);
  assert.equal(delInUse.json.error.code, 'LOCATION_IN_USE');

  const delFree = await req('DELETE', `/api/locations/${locC}`, { token: tokens.admin });
  assert.equal(delFree.status, 200);
});

test('register capturer: no location 400, nonexistent location 400, password mismatch 400, valid 201 with location persisted', async () => {
  const baseBody = {
    fullName: 'Capturer Three', email: 'cap3@wms.rw', phoneNumber: '0791234567',
    nationalId: '1000000000000006', password: 'secret123', confirmPassword: 'secret123',
    role: 'CAPTURER', accountStatus: 'Active',
  };
  const noLoc = await req('POST', '/api/users', { token: tokens.admin, body: { ...baseBody } });
  assert.equal(noLoc.status, 400);
  assert.equal(noLoc.json.error.code, 'LOCATION_REQUIRED');

  const badLoc = await req('POST', '/api/users', { token: tokens.admin, body: { ...baseBody, assignedLocationId: 'loc_nope' } });
  assert.equal(badLoc.status, 400);
  assert.equal(badLoc.json.error.code, 'LOCATION_NOT_FOUND');

  const mismatch = await req('POST', '/api/users', { token: tokens.admin, body: { ...baseBody, assignedLocationId: 'loc_a', confirmPassword: 'different1' } });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.json.error.code, 'PASSWORD_MISMATCH');

  const ok = await req('POST', '/api/users', { token: tokens.admin, body: { ...baseBody, assignedLocationId: 'loc_a' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.user.assignedLocationId, 'loc_a');
  assert.equal(ok.json.user.assignedLocationName, 'Location A');

  // Duplicate email now rejected (valid location included so the dup check is reached).
  const dupEmail = await req('POST', '/api/users', { token: tokens.admin, body: { ...baseBody, assignedLocationId: 'loc_a', nationalId: '1000000000000007' } });
  assert.equal(dupEmail.status, 409);

  // Capturer cannot register users at all.
  const capReg = await req('POST', '/api/users', { token: tokens.cap1, body: { ...baseBody, email: 'cap9@wms.rw', nationalId: '1000000000000008', assignedLocationId: 'loc_a' } });
  assert.equal(capReg.status, 403);
});

test('worker isolation: same-location capturer gets 403 + empty list; owner succeeds; attendance enforced', async () => {
  const created = await req('POST', '/api/workers', {
    token: tokens.cap1,
    body: { fullName: 'Worker One', phoneNumber: '0787111111', nationalId: '2000000000000001' },
  });
  assert.equal(created.status, 201);
  worker1Id = created.json.worker.worker_id;
  assert.equal(created.json.worker.location_id, 'loc_a');
  assert.equal(created.json.worker.location_name, 'Location A');
  assert.equal(created.json.worker.capturer_id, 'u-cap1');

  // cap2 is in the SAME location (loc_a) but must not access cap1's private worker.
  const otherGet = await req('GET', `/api/workers/${worker1Id}`, { token: tokens.cap2 });
  assert.equal(otherGet.status, 403);
  assert.equal(otherGet.json.error.code, 'FORBIDDEN_WORKER_ACCESS');

  const otherList = await req('GET', '/api/workers', { token: tokens.cap2 });
  assert.equal(otherList.status, 200);
  assert.ok(!otherList.json.workers.some((w) => w.worker_id === worker1Id), 'cap2 list must not contain cap1 worker');

  const ownerList = await req('GET', '/api/workers', { token: tokens.cap1 });
  assert.ok(ownerList.json.workers.some((w) => w.worker_id === worker1Id));

  const otherAtt = await req('POST', '/api/attendance', {
    token: tokens.cap2,
    body: { workerId: worker1Id, attendanceDate: '2026-12-11', status: 'PRESENT' },
  });
  assert.equal(otherAtt.status, 403);

  const ownerAtt = await req('POST', '/api/attendance', {
    token: tokens.cap1,
    body: { workerId: worker1Id, attendanceDate: '2026-12-11', status: 'PRESENT' },
  });
  assert.equal(ownerAtt.status, 201);

  // Capturer cannot register a worker under someone else id.
  const spoof = await req('POST', '/api/workers', {
    token: tokens.cap2,
    body: { fullName: 'Worker Spoof', phoneNumber: '0787222222', nationalId: '2000000000000002', capturerId: 'u-cap1' },
  });
  assert.equal(spoof.status, 403);
});

test('capturer cannot change own location (403 both endpoints); admin reassign works, is audited, isolation persists', async () => {
  const selfPatch = await req('PATCH', '/api/users/u-cap1/location', { token: tokens.cap1, body: { locationId: 'loc_b' } });
  assert.equal(selfPatch.status, 403);

  const genericSelf = await req('PATCH', '/api/users/u-cap1', { token: tokens.cap1, body: { assignedLocationId: 'loc_b' } });
  assert.equal(genericSelf.status, 403);
  assert.equal(genericSelf.json.error.code, 'FORBIDDEN_LOCATION_CHANGE');

  const reassign = await req('PATCH', '/api/users/u-cap2/location', { token: tokens.admin, body: { locationId: 'loc_b' } });
  assert.equal(reassign.status, 200);
  assert.equal(reassign.json.user.assignedLocationId, 'loc_b');
  assert.equal(reassign.json.user.assignedLocationName, 'Location B');

  const auditRows = await pool.query(
    "SELECT action, description FROM activity_logs WHERE action='ASSIGN_LOCATION' AND related_record_id='u-cap2'");
  assert.ok(auditRows.rows.length >= 1, 'ASSIGN_LOCATION audit row must exist');

  // After reassignment cap2 (now loc_b) STILL cannot see cap1's worker.
  const stillForbidden = await req('GET', `/api/workers/${worker1Id}`, { token: tokens.cap2 });
  assert.equal(stillForbidden.status, 403);

  // And cap1's worker location snapshot is unchanged by cap2 reassignment.
  const w = await pool.query('SELECT location_id, location_name FROM workers WHERE worker_id=$1', [worker1Id]);
  assert.equal(w.rows[0].location_id, 'loc_a');
});

test('security events recorded for forbidden worker access', async () => {
  const rows = await pool.query(
    "SELECT event_type, description FROM security_events WHERE event_type='UNAUTHORIZED_ACCESS'");
  assert.ok(rows.rows.length >= 1, 'at least one UNAUTHORIZED_ACCESS security event expected');
});

test('API errors are localized by Accept-Language / ?lang, default English, no technical text', async () => {
  const { CATALOG } = require('../server/errors.js');
  const wrongBody = { email: 'admin@wms.rw', password: 'wrong-password' };

  // Default (no Accept-Language) is English.
  const en = await req('GET', '/api/auth/me');
  assert.equal(en.status, 401);
  assert.equal(en.json.error.code, 'UNAUTHENTICATED');
  assert.equal(en.json.error.message, CATALOG.UNAUTHENTICATED.en);

  const rw = await req('POST', '/api/auth/login', { body: wrongBody, headers: { 'Accept-Language': 'rw' } });
  assert.equal(rw.status, 401);
  assert.equal(rw.json.error.code, 'INVALID_CREDENTIALS');
  assert.equal(rw.json.error.message, CATALOG.INVALID_CREDENTIALS.rw);

  const fr = await req('POST', '/api/auth/login', { body: wrongBody, headers: { 'Accept-Language': 'fr-FR,fr;q=0.9' } });
  assert.equal(fr.status, 401);
  assert.equal(fr.json.error.code, 'INVALID_CREDENTIALS');
  assert.equal(fr.json.error.message, CATALOG.INVALID_CREDENTIALS.fr);

  const queryLang = await req('GET', '/api/auth/me?lang=fr', {});
  assert.equal(queryLang.status, 401);
  assert.equal(queryLang.json.error.message, CATALOG.UNAUTHENTICATED.fr);

  // Unauthenticated guard message also follows the requested language.
  const rwGuard = await req('GET', '/api/auth/me', { headers: { 'Accept-Language': 'rw' } });
  assert.equal(rwGuard.status, 401);
  assert.equal(rwGuard.json.error.code, 'UNAUTHENTICATED');
  assert.equal(rwGuard.json.error.message, CATALOG.UNAUTHENTICATED.rw);

  // Never leak raw DB/technical text on unexpected failures.
  for (const payload of [en, rw, fr]) {
    assert.ok(!/postgres|pg-|ECONNREFUSED|SQL|stack/i.test(payload.json.error.message), 'no technical detail in message');
  }
});

// ---------------------------------------------------------------------------
// Security hardening tests
// ---------------------------------------------------------------------------

async function login(email, password) {
  const r = await req('POST', '/api/auth/login', { body: { email, password } });
  return r;
}

test('sessions: login issues a revocable session; termination (browser refresh) kills the token, other sessions survive', async () => {
  const a = await login('cap1@wms.rw', 'demo123');
  assert.equal(a.status, 200);
  assert.ok(a.json.session && a.json.session.id, 'login must return a session id');

  const b = await login('cap1@wms.rw', 'demo123');
  assert.equal(b.status, 200);
  assert.notEqual(a.json.session.id, b.json.session.id, 'each login must mint a new session id');

  const ok = await req('GET', '/api/auth/me', { token: a.json.token });
  assert.equal(ok.status, 200);

  // Simulates the browser being refreshed: the session is ended server-side.
  const terminated = await req('POST', '/api/auth/session/terminate', { token: a.json.token });
  assert.equal(terminated.status, 200);
  assert.equal(terminated.json.terminated, true);

  // Replaying the same token is now rejected (token alone is not enough).
  const replay = await req('GET', '/api/auth/me', { token: a.json.token });
  assert.equal(replay.status, 401);
  assert.equal(replay.json.error.code, 'UNAUTHENTICATED');

  // The other session of the same user is unaffected.
  const stillValid = await req('GET', '/api/auth/me', { token: b.json.token });
  assert.equal(stillValid.status, 200);

  // Logout revokes too, and the token stops working immediately.
  const out = await req('POST', '/api/auth/logout', { token: b.json.token });
  assert.equal(out.status, 200);
  assert.equal((await req('GET', '/api/auth/me', { token: b.json.token })).status, 401);
  assert.equal((await req('POST', '/api/auth/logout', { token: b.json.token })).status, 401);
});

test('sessions: expired or revoked rows are rejected even with a valid signature', async () => {
  const r = await login('cap2@wms.rw', 'demo123');
  assert.equal(r.status, 200);
  await pool.query('UPDATE sessions SET expires_at = NOW() - INTERVAL \'1 hour\' WHERE id=$1', [r.json.session.id]);
  const expired = await req('GET', '/api/auth/me', { token: r.json.token });
  assert.equal(expired.status, 401);

  const forged = await login('cap2@wms.rw', 'demo123');
  await pool.query("UPDATE sessions SET revoked_at=NOW(), revoked_reason='TEST' WHERE id=$1", [forged.json.session.id]);
  assert.equal((await req('GET', '/api/auth/me', { token: forged.json.token })).status, 401);
});

test('passwords: never returned, change requires current password, and revokes every session', async () => {
  const signIn = await login('cap3@wms.rw', 'secret123');
  assert.equal(signIn.status, 200);
  const token = signIn.json.token;
  const second = await login('cap3@wms.rw', 'secret123');

  for (const payload of [signIn.json.user]) {
    assert.equal(payload.password, undefined);
    assert.equal(payload.password_hash, undefined);
    assert.equal(payload.passwordHash, undefined);
  }
  const me = await req('GET', '/api/auth/me', { token });
  assert.ok(!JSON.stringify(me.json).includes('$2a$') && !JSON.stringify(me.json).includes('$2b$'), 'no bcrypt hash in /me');

  const wrong = await req('POST', '/api/auth/change-password', {
    token, body: { currentPassword: 'not-my-password', newPassword: 'newSecret123' },
  });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.json.error.code, 'PASSWORD_INCORRECT');

  const weak = await req('POST', '/api/auth/change-password', {
    token, body: { currentPassword: 'secret123', newPassword: '123' },
  });
  assert.equal(weak.status, 400);
  assert.equal(weak.json.error.code, 'PASSWORD_WEAK');

  const changed = await req('POST', '/api/auth/change-password', {
    token, body: { currentPassword: 'secret123', newPassword: 'newSecret123' },
  });
  assert.equal(changed.status, 200);

  // Every session of that user is revoked, including the one that changed it.
  assert.equal((await req('GET', '/api/auth/me', { token })).status, 401);
  assert.equal((await req('GET', '/api/auth/me', { token: second.json.token })).status, 401);

  assert.equal((await login('cap3@wms.rw', 'secret123')).status, 401, 'old password must stop working');
  const relogin = await login('cap3@wms.rw', 'newSecret123');
  assert.equal(relogin.status, 200);

  const auditRows = await pool.query("SELECT action FROM activity_logs WHERE action='PASSWORD_CHANGED'");
  assert.ok(auditRows.rows.length >= 1, 'password change is audited');
});

test('brute force: repeated failures are rate limited with 429', async () => {
  let last;
  for (let i = 0; i < 9; i++) {
    last = await login('ratelimit-probe@wms.rw', 'nope-' + i);
  }
  assert.equal(last.status, 429);
  assert.equal(last.json.error.code, 'RATE_LIMITED');
  const failed = await pool.query("SELECT action FROM activity_logs WHERE action='LOGIN_FAILED'");
  assert.ok(failed.rows.length >= 5, 'failed logins are audited');
});

test('role escalation and mass assignment are blocked', async () => {
  const cap = await login('cap1@wms.rw', 'demo123');
  const before = await pool.query("SELECT role, account_status FROM users WHERE id='u-cap1'");

  const patch = await req('PATCH', '/api/users/u-cap1', {
    token: cap.json.token,
    body: { role: 'SUPER_ADMIN', uid: 'u-super', accountStatus: 'Active', password_hash: 'x', isAdmin: true },
  });
  // Either rejected (nothing writable) or accepted-but-ignored; never applied.
  assert.ok([200, 400, 403].includes(patch.status));
  const after = await pool.query("SELECT role, account_status FROM users WHERE id='u-cap1'");
  assert.equal(after.rows[0].role, before.rows[0].role);
  assert.equal(after.rows[0].account_status, before.rows[0].account_status);

  // A capturer cannot edit another user either.
  const other = await req('PATCH', '/api/users/u-cap2', { token: cap.json.token, body: { fullName: 'Hijacked' } });
  assert.equal(other.status, 403);

  // Nor create accounts.
  assert.equal((await req('POST', '/api/users', { token: cap.json.token, body: { fullName: 'X', email: 'x@x.rw', phoneNumber: '0780000000', password: 'secret123', role: 'ADMIN' } })).status, 403);
});

test('audit logs are read-only (no edit/delete endpoint) and admin-only', async () => {
  const cap = await login('cap1@wms.rw', 'demo123');
  assert.equal((await req('GET', '/api/activity-logs', { token: cap.json.token })).status, 403);

  const admin = await login('admin@wms.rw', 'demo123');
  const list = await req('GET', '/api/activity-logs', { token: admin.json.token });
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.json.logs) && list.json.logs.length > 0);

  for (const method of ['DELETE', 'PATCH', 'PUT', 'POST']) {
    const r = await req(method, '/api/activity-logs/act_1', { token: admin.json.token, body: {} });
    assert.equal(r.status, 405, `${method} on audit logs must be refused`);
  }
  const still = await pool.query('SELECT COUNT(*)::int AS n FROM activity_logs');
  assert.ok(still.rows[0].n > 0, 'audit rows intact');
});

test('input validation and injection/XSS payloads are handled safely', async () => {
  // SQL injection attempt in credentials must simply fail authentication.
  const sqli = await login("' OR '1'='1' --", "' OR 1=1 --");
  assert.equal(sqli.status, 401);

  const admin = await login('admin@wms.rw', 'demo123');
  assert.equal(admin.status, 200, 'admin login failed: ' + JSON.stringify(admin.json));
  // Parameterized query: the payload is stored as literal text, tables intact.
  const created = await req('POST', '/api/locations', {
    token: admin.json.token, body: { name: "Test '; DROP TABLE users; --" },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.location.name, "Test '; DROP TABLE users; --");
  const usersStill = await pool.query('SELECT COUNT(*)::int AS n FROM users');
  assert.ok(usersStill.rows[0].n >= 5, 'users table intact after injection payload');

  // XSS payload is returned as JSON data (React escapes it), never as HTML.
  const xss = await req('POST', '/api/locations', {
    token: admin.json.token, body: { name: '<img src=x onerror=alert(1)>' },
  });
  assert.equal(xss.status, 201);
  assert.equal(xss.json.location.name, '<img src=x onerror=alert(1)>');

  // Invalid/oversized/unexpected input is rejected with 4xx, not 500.
  assert.equal((await req('POST', '/api/locations', { token: admin.json.token, body: { name: '   ' } })).status, 400);
  assert.equal((await req('PATCH', '/api/users/u-cap1', { token: admin.json.token, body: { phoneNumber: 'abc' } })).status, 400);
  assert.equal((await req('PATCH', '/api/users/u-cap1', { token: admin.json.token, body: { nationalId: '123' } })).status, 400);
});

test('transport hardening: security headers, no stack traces, CORS allowlist', async () => {
  const res = await fetch(base + '/api/auth/me');
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('content-security-policy') || '', /default-src 'none'/);

  const allowed = await fetch(base + '/api/health', { headers: { Origin: 'https://wms.example' } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://wms.example');

  const denied = await fetch(base + '/api/health', { headers: { Origin: 'https://evil.example' } });
  assert.equal(denied.status, 403);
  const body = await denied.json();
  assert.equal(body.error.code, 'ORIGIN_NOT_ALLOWED');

  // Malformed JSON is a 400, never a stack trace.
  const bad = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json',
  });
  assert.equal(bad.status, 400);
  const badBody = await bad.json();
  assert.equal(badBody.error.code, 'VALIDATION');
  assert.ok(!/at Object|node_modules|\\src\\/.test(JSON.stringify(badBody)));
});

test('capturer isolation holds for every worker/attendance path after hardening', async () => {
  const cap2 = await login('cap2@wms.rw', 'demo123');
  const w = await pool.query('SELECT worker_id FROM workers WHERE capturer_id=$1', ['u-cap1']);
  const workerId = w.rows[0].worker_id;

  const cases = await Promise.all([
    req('GET', `/api/workers/${workerId}`, { token: cap2.json.token }),
    req('POST', '/api/attendance', { token: cap2.json.token, body: { workerId, attendanceDate: '2026-12-12', status: 'PRESENT' } }),
    req('POST', '/api/workers', { token: cap2.json.token, body: { fullName: 'Ghost Worker', phoneNumber: '0789999999', nationalId: '2999999999999999', capturerId: 'u-cap1' } }),
  ]);
  for (const r of cases) assert.equal(r.status, 403);

  const list = await req('GET', '/api/workers', { token: cap2.json.token });
  assert.ok(!list.json.workers.some((x) => x.worker_id === workerId));
});

test('attendance: selected date is honoured, same-day upsert updates status, bulk endpoint removed', async () => {
  const cap1 = await login('cap1@wms.rw', 'demo123');
  const cap2 = await login('cap2@wms.rw', 'demo123');
  assert.equal(cap1.status, 200); assert.equal(cap2.status, 200);

  await pool.query('DELETE FROM attendance');
  const mine = await pool.query('SELECT worker_id FROM workers WHERE capturer_id=$1 AND archived_at IS NULL ORDER BY worker_id', ['u-cap1']);
  assert.ok(mine.rows.length >= 1);
  const w1 = mine.rows[0].worker_id;

  const first = await req('POST', '/api/attendance', { token: cap1.json.token, body: { workerId: w1, attendanceDate: '2026-12-11', status: 'PRESENT' } });
  assert.equal(first.status, 201);
  assert.equal(String(first.json.attendance.attendance_date).slice(0, 10), '2026-12-11');
  assert.equal(first.json.attendance.status, 'PRESENT');

  const upsert = await req('POST', '/api/attendance', { token: cap1.json.token, body: { workerId: w1, attendanceDate: '2026-12-11', status: 'ABSENT' } });
  assert.equal(upsert.status, 201);
  assert.equal(upsert.json.attendance.status, 'ABSENT');
  const rows = await pool.query('SELECT status FROM attendance WHERE worker_id=$1 AND attendance_date=$2', [w1, '2026-12-11']);
  assert.equal(rows.rows.length, 1, 'same worker/date must stay one row');
  assert.equal(rows.rows[0].status, 'ABSENT', 'upsert must update the existing record');

  const otherDay = await req('POST', '/api/attendance', { token: cap1.json.token, body: { workerId: w1, attendanceDate: '2026-12-12', status: 'PRESENT' } });
  assert.equal(otherDay.status, 201);
  const count = await pool.query('SELECT COUNT(*)::int AS n FROM attendance WHERE worker_id=$1', [w1]);
  assert.equal(count.rows[0].n, 2, 'separate dates must create separate attendance rows');

  const foreign = await req('POST', '/api/attendance', { token: cap2.json.token, body: { workerId: w1, attendanceDate: '2026-12-11', status: 'PRESENT' } });
  assert.equal(foreign.status, 403);

  const badStatus = await req('POST', '/api/attendance', { token: cap1.json.token, body: { workerId: w1, attendanceDate: '2026-12-11', status: 'LATE' } });
  assert.equal(badStatus.status, 400);

  const bulk = await req('POST', '/api/attendance/bulk', { token: cap1.json.token, body: { status: 'PRESENT' } });
  assert.equal(bulk.status, 404, 'bulk attendance endpoint must be removed');
});
