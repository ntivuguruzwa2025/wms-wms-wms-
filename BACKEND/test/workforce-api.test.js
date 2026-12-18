// Workforce API tests: worker types/rates (+snapshot earnings),
// capturer daily rates/teams, capturer attendance and capturer tasks.
// Database: pg-mem with a test-only harness DDL mirroring the production
// schema PLUS migration 006 (the production schema.sql is attempted first and
// the 006 additions are applied on top when the base schema loads).
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-at-least-16-chars';
process.env.FRONTEND_ORIGIN = 'https://wms.example';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { newDb } = require('pg-mem');

const { app, setPool } = require('../server/index.js');

const MIGRATION_006_DDL = `
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_rate NUMERIC(12,2);
ALTER TABLE users ADD COLUMN IF NOT EXISTS team_id TEXT;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS worker_type TEXT;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS daily_rate NUMERIC(12,2);
ALTER TABLE workers ADD COLUMN IF NOT EXISTS team_id TEXT;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS worker_type TEXT;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS daily_rate NUMERIC(12,2);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS earnings NUMERIC(12,2);
CREATE TABLE IF NOT EXISTS worker_type_rates (
  worker_type TEXT PRIMARY KEY, daily_rate NUMERIC(12,2) NOT NULL,
  updated_by TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE IF NOT EXISTS capturer_attendance (
  attendance_id TEXT PRIMARY KEY, capturer_id TEXT NOT NULL, capturer_name TEXT,
  attendance_date DATE NOT NULL, status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT')),
  daily_rate NUMERIC(12,2) NOT NULL, earnings NUMERIC(12,2) NOT NULL DEFAULT 0,
  recorded_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ, UNIQUE (capturer_id, attendance_date));
CREATE TABLE IF NOT EXISTS tasks (
  task_id TEXT PRIMARY KEY, capturer_id TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT NOT NULL, assigned_date DATE NOT NULL, deadline DATE,
  status TEXT NOT NULL DEFAULT 'PENDING', completed_at TIMESTAMPTZ,
  assigned_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ);
`;

// Harness used only when the production schema cannot run on pg-mem
// (same failure mode the location tests document).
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
  description TEXT, is_active BOOLEAN NOT NULL DEFAULT TRUE, created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_locations_name_lower ON locations(name_lower);
ALTER TABLE users ADD CONSTRAINT fk_users_assigned_location
  FOREIGN KEY (assigned_location_id) REFERENCES locations(id);
CREATE TABLE workers (
  worker_id TEXT PRIMARY KEY, full_name TEXT NOT NULL, phone_number TEXT NOT NULL,
  national_id TEXT UNIQUE NOT NULL, capturer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
CREATE TABLE payments (
  payment_id TEXT PRIMARY KEY, worker_id TEXT NOT NULL, worker_name TEXT,
  national_id TEXT, phone_number TEXT, capturer_id TEXT NOT NULL, capturer_name TEXT,
  payment_period_start DATE NOT NULL, payment_period_end DATE NOT NULL,
  present_days INT NOT NULL DEFAULT 0, absent_days INT NOT NULL DEFAULT 0,
  daily_rate NUMERIC(12,2) NOT NULL, total_earned NUMERIC(12,2) NOT NULL,
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0, remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0, payment_status TEXT NOT NULL,
  payment_date DATE, recorded_by TEXT, reference TEXT, notes TEXT,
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
const tokens = {};
let masonWorkerId, capTeamId;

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
    await p.query(MIGRATION_006_DDL);
    const mig = fs.readFileSync(path.join(__dirname, '../../DATABASE/migrations/006_workforce_rates_teams_tasks.sql'), 'utf8');
    assert.ok(mig.includes('worker_type_rates') && mig.includes('capturer_attendance'),
      'migration 006 file must define new tables');
    schemaMode = 'production schema.sql + 006 additions on pg-mem';
    return p;
  } catch (e) {
    console.log(`[test] production schema not runnable on pg-mem (${e.message.split('\n')[0]}); using harness DDL + 006 additions`);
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
  await p.query(MIGRATION_006_DDL);
  schemaMode = 'harness DDL + 006 additions (test-only) on pg-mem';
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

async function seedUser(id, fullName, email, nid, role, locId, locName, dailyRate, teamId) {
  await pool.query(
    `INSERT INTO users (id,full_name,national_id,phone_number,email,password_hash,role,assigned_location,assigned_location_id,assigned_location_name,account_status,daily_rate,team_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Active',$11,$12)`,
    [id, fullName, nid, '0780000000', email, bcrypt.hashSync('demo123', 10), role, locName, locId, locName, dailyRate, teamId]);
}

before(async () => {
  pool = await makePool();
  setPool(pool);
  await pool.query("INSERT INTO locations (id,name,description,created_by) VALUES ('loc_a','Location A','A',NULL),('loc_b','Location B','B',NULL)");
  if (schemaMode.startsWith('harness')) await pool.query('UPDATE locations SET name_lower = lower(name)');
  await pool.query(`INSERT INTO worker_type_rates (worker_type, daily_rate) VALUES
    ('MASON',15000),('NORMAL_WORKER',3000),('CARPENTER',8000),('ELECTRICIAN',10000),
    ('PLUMBER',9000),('PAINTER',7000),('OTHER',3000) ON CONFLICT (worker_type) DO NOTHING`);
  await seedUser('u-admin', 'Admin User', 'admin@wms.rw', '1000000000000002', 'ADMIN', null, null, null, null);
  await seedUser('u-cap1', 'Capturer One', 'cap1@wms.rw', '1000000000000003', 'CAPTURER', 'loc_a', 'Location A', 5000, 'team_u-cap1');
  await seedUser('u-cap2', 'Capturer Two', 'cap2@wms.rw', '1000000000000004', 'CAPTURER', 'loc_a', 'Location A', 6000, 'team_u-cap2');
  capTeamId = 'team_u-cap1';

  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  console.log(`[test] schema mode: ${schemaMode}; base ${base}`);

  for (const [key, email] of [['admin', 'admin@wms.rw'], ['cap1', 'cap1@wms.rw'], ['cap2', 'cap2@wms.rw']]) {
    const r = await req('POST', '/api/auth/login', { body: { email, password: 'demo123' } });
    assert.equal(r.status, 200, `login failed for ${email}: ${JSON.stringify(r.json)}`);
    tokens[key] = r.json.token;
  }
  // publicUser must expose the new fields.
  const me = await req('GET', '/api/auth/me', { token: tokens.cap1 });
  assert.equal(me.json.user.dailyRate, 5000);
  assert.equal(me.json.user.teamId, 'team_u-cap1');
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (pool && pool.end) await pool.end().catch(() => {});
});

test('worker-type rates: defaults listed, admin updates, capturer cannot update, invalid rejected', async () => {
  const list = await req('GET', '/api/worker-type-rates', { token: tokens.cap1 });
  assert.equal(list.status, 200);
  const mason = list.json.rates.find((r) => r.workerType === 'MASON');
  assert.equal(mason.dailyRate, 15000);
  assert.equal(list.json.rates.find((r) => r.workerType === 'NORMAL_WORKER').dailyRate, 3000);

  const bad = await req('PUT', '/api/worker-type-rates/MASON', { token: tokens.admin, body: { dailyRate: 0 } });
  assert.equal(bad.status, 400);

  const upd = await req('PUT', '/api/worker-type-rates/MASON', { token: tokens.admin, body: { dailyRate: 16000 } });
  assert.equal(upd.status, 200);
  assert.equal(upd.json.rate.dailyRate, 16000);

  const capAttempt = await req('PUT', '/api/worker-type-rates/MASON', { token: tokens.cap1, body: { dailyRate: 1 } });
  assert.equal(capAttempt.status, 403);

  // Restore for later tests that rely on the original default.
  await req('PUT', '/api/worker-type-rates/MASON', { token: tokens.admin, body: { dailyRate: 15000 } });
});

test('worker registration: type default rate applied, explicit rate kept, invalid rate rejected, team stamped', async () => {
  const mason = await req('POST', '/api/workers', {
    token: tokens.cap1,
    body: { fullName: 'Mason Worker', phoneNumber: '0787111111', nationalId: '3000000000000001', workerType: 'MASON' },
  });
  assert.equal(mason.status, 201);
  masonWorkerId = mason.json.worker.worker_id;
  assert.equal(mason.json.worker.worker_type, 'MASON');
  assert.equal(Number(mason.json.worker.daily_rate), 15000);
  assert.equal(mason.json.worker.team_id, capTeamId);

  const explicit = await req('POST', '/api/workers', {
    token: tokens.cap1,
    body: { fullName: 'Explicit Worker', phoneNumber: '0787222222', nationalId: '3000000000000002', workerType: 'NORMAL_WORKER', dailyRate: 4500 },
  });
  assert.equal(explicit.status, 201);
  assert.equal(Number(explicit.json.worker.daily_rate), 4500);

  const badRate = await req('POST', '/api/workers', {
    token: tokens.cap1,
    body: { fullName: 'Bad Rate', phoneNumber: '0787333333', nationalId: '3000000000000003', workerType: 'OTHER', dailyRate: -5 },
  });
  assert.equal(badRate.status, 400);
});

test('attendance: PRESENT earns snapshot, ABSENT earns 0, snapshot survives later rate change', async () => {
  const present = await req('POST', '/api/attendance', {
    token: tokens.cap1,
    body: { workerId: masonWorkerId, attendanceDate: '2026-12-01', status: 'PRESENT' },
  });
  assert.equal(present.status, 201);
  assert.equal(Number(present.json.attendance.daily_rate), 15000);
  assert.equal(Number(present.json.attendance.earnings), 15000);

  // Change the worker's personal rate afterwards...
  await pool.query('UPDATE workers SET daily_rate=20000 WHERE worker_id=$1', [masonWorkerId]);

  // ...a same-day correction keeps the ORIGINAL snapshot (15000), not 20000.
  const absent = await req('POST', '/api/attendance', {
    token: tokens.cap1,
    body: { workerId: masonWorkerId, attendanceDate: '2026-12-01', status: 'ABSENT' },
  });
  assert.equal(absent.status, 201);
  assert.equal(Number(absent.json.attendance.daily_rate), 15000, 'historical snapshot must not change');
  assert.equal(Number(absent.json.attendance.earnings), 0);

  const back = await req('POST', '/api/attendance', {
    token: tokens.cap1,
    body: { workerId: masonWorkerId, attendanceDate: '2026-12-01', status: 'PRESENT' },
  });
  assert.equal(Number(back.json.attendance.earnings), 15000);

  // A NEW day uses the new rate.
  const nextDay = await req('POST', '/api/attendance', {
    token: tokens.cap1,
    body: { workerId: masonWorkerId, attendanceDate: '2026-12-02', status: 'PRESENT' },
  });
  assert.equal(Number(nextDay.json.attendance.daily_rate), 20000);
  assert.equal(Number(nextDay.json.attendance.earnings), 20000);

  const rows = await pool.query('SELECT COUNT(*)::int AS n FROM attendance WHERE worker_id=$1', [masonWorkerId]);
  assert.equal(rows.rows[0].n, 2, 'upsert must keep one row per day');
});

test('capturer registration: invalid daily rate rejected; valid creates unique team with capturer as leader', async () => {
  const baseBody = {
    fullName: 'Capturer Three', email: 'cap3@wms.rw', phoneNumber: '0791234567',
    nationalId: '1000000000000006', password: 'secret123', confirmPassword: 'secret123',
    role: 'CAPTURER', accountStatus: 'Active', assignedLocationId: 'loc_a',
  };
  const bad = await req('POST', '/api/users', { token: tokens.admin, body: { ...baseBody, dailyRate: 0 } });
  assert.equal(bad.status, 400);

  const ok = await req('POST', '/api/users', { token: tokens.admin, body: { ...baseBody, dailyRate: 7000 } });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.user.dailyRate, 7000);
  assert.ok(ok.json.user.teamId.startsWith('team_'), 'capturer must get a team id');
  assert.equal(ok.json.user.teamId, 'team_' + ok.json.user.id, 'capturer is the team leader (team keyed by capturer id)');

  // A second capturer gets a DIFFERENT team (no shared/duplicated team).
  const ok2 = await req('POST', '/api/users', {
    token: tokens.admin,
    body: { ...baseBody, fullName: 'Capturer Four', email: 'cap4@wms.rw', nationalId: '1000000000000007', dailyRate: 5000 },
  });
  assert.equal(ok2.status, 201);
  assert.notEqual(ok2.json.user.teamId, ok.json.user.teamId);

  // Admin rate edit via PATCH works and stays positive-only.
  const patchBad = await req('PATCH', `/api/users/${ok.json.user.id}`, { token: tokens.admin, body: { dailyRate: -1 } });
  assert.equal(patchBad.status, 400);
  const patchOk = await req('PATCH', `/api/users/${ok.json.user.id}`, { token: tokens.admin, body: { dailyRate: 8000 } });
  assert.equal(patchOk.status, 200);
  assert.equal(patchOk.json.user.dailyRate, 8000);
});

test('capturer attendance: owner records self, admin records any, cross-capturer 403, snapshot kept', async () => {
  const self = await req('POST', '/api/capturer-attendance', {
    token: tokens.cap1,
    body: { attendanceDate: '2026-12-05', status: 'PRESENT' },
  });
  assert.equal(self.status, 201);
  assert.equal(Number(self.json.attendance.daily_rate), 5000);
  assert.equal(Number(self.json.earnings), 5000);

  const cross = await req('POST', '/api/capturer-attendance', {
    token: tokens.cap2,
    body: { capturerId: 'u-cap1', attendanceDate: '2026-12-05', status: 'PRESENT' },
  });
  assert.equal(cross.status, 403);

  const byAdmin = await req('POST', '/api/capturer-attendance', {
    token: tokens.admin,
    body: { capturerId: 'u-cap2', attendanceDate: '2026-12-05', status: 'ABSENT' },
  });
  assert.equal(byAdmin.status, 201);
  assert.equal(Number(byAdmin.json.attendance.daily_rate), 6000);
  assert.equal(Number(byAdmin.json.earnings), 0);

  // Rate change after snapshot: same-day upsert keeps original snapshot.
  await pool.query('UPDATE users SET daily_rate=9000 WHERE id=$1', ['u-cap1']);
  const corrected = await req('POST', '/api/capturer-attendance', {
    token: tokens.admin,
    body: { capturerId: 'u-cap1', attendanceDate: '2026-12-05', status: 'ABSENT' },
  });
  assert.equal(Number(corrected.json.attendance.daily_rate), 5000);
  assert.equal(Number(corrected.json.earnings), 0);

  // Capturer lists only own attendance; admin can list all.
  const own = await req('GET', '/api/capturer-attendance', { token: tokens.cap2 });
  assert.ok(own.json.attendance.every((a) => a.capturer_id === 'u-cap2'));
  assert.equal(own.json.attendance.length, 1);
  const all = await req('GET', '/api/capturer-attendance', { token: tokens.admin });
  assert.ok(all.json.attendance.length >= 2);
});

test('tasks: admin assigns, capturer cannot assign, owner updates status, other capturer 403', async () => {
  const created = await req('POST', '/api/tasks', {
    token: tokens.admin,
    body: { capturerId: 'u-cap1', title: 'Register site workers', description: 'Register 5 workers at Location A', deadline: '2026-12-20' },
  });
  assert.equal(created.status, 201);
  const taskId = created.json.task.task_id;
  assert.equal(created.json.task.status, 'PENDING');
  assert.equal(created.json.task.capturer_id, 'u-cap1');

  const capAssign = await req('POST', '/api/tasks', {
    token: tokens.cap1,
    body: { capturerId: 'u-cap1', title: 'Self task', description: 'must fail' },
  });
  assert.equal(capAssign.status, 403);

  const notFound = await req('POST', '/api/tasks', {
    token: tokens.admin,
    body: { capturerId: 'u-nope', title: 'Ghost', description: 'must fail' },
  });
  assert.equal(notFound.status, 404);

  const otherStatus = await req('PATCH', `/api/tasks/${taskId}/status`, { token: tokens.cap2, body: { status: 'COMPLETED' } });
  assert.equal(otherStatus.status, 403);

  const ownStatus = await req('PATCH', `/api/tasks/${taskId}/status`, { token: tokens.cap1, body: { status: 'IN_PROGRESS' } });
  assert.equal(ownStatus.status, 200);
  assert.equal(ownStatus.json.task.status, 'IN_PROGRESS');

  const done = await req('PATCH', `/api/tasks/${taskId}/status`, { token: tokens.cap1, body: { status: 'COMPLETED' } });
  assert.equal(done.status, 200);
  assert.ok(done.json.task.completed_at, 'completion stamps completed_at');

  const badStatus = await req('PATCH', `/api/tasks/${taskId}/status`, { token: tokens.cap1, body: { status: 'MAYBE' } });
  assert.equal(badStatus.status, 400);

  // Capturer task list is own-only; admin sees all / filtered.
  const ownList = await req('GET', '/api/tasks', { token: tokens.cap2 });
  assert.ok(!ownList.json.tasks.some((t) => t.task_id === taskId));
  const adminList = await req('GET', '/api/tasks?capturerId=u-cap1', { token: tokens.admin });
  assert.ok(adminList.json.tasks.some((t) => t.task_id === taskId));
});

test('capturer dashboard: admin views any scoped, capturer self-only, audit logged, no impersonation', async () => {
  const asAdmin = await req('GET', '/api/capturers/u-cap1/dashboard', { token: tokens.admin });
  assert.equal(asAdmin.status, 200, JSON.stringify(asAdmin.json));
  assert.equal(asAdmin.json.capturer.id, 'u-cap1');
  assert.equal(asAdmin.json.capturer.fullName, 'Capturer One');
  assert.ok(Array.isArray(asAdmin.json.workers));
  assert.ok(asAdmin.json.workers.length >= 1);
  assert.ok(asAdmin.json.workers.every((w) => w.capturer_id === 'u-cap1'), 'workers scoped to selected capturer');
  assert.ok(asAdmin.json.workers.some((w) => w.full_name === 'Mason Worker'), 'raw worker rows returned');
  assert.ok(asAdmin.json.attendance.every((a) => a.capturer_id === 'u-cap1'));
  assert.ok(asAdmin.json.tasks.every((t) => t.capturer_id === 'u-cap1'));
  assert.equal(asAdmin.json.stats.totalWorkers, asAdmin.json.workers.length);

  // Switching capturers: admin can view cap2 too, with its own scoping.
  const asAdmin2 = await req('GET', '/api/capturers/u-cap2/dashboard', { token: tokens.admin });
  assert.equal(asAdmin2.status, 200);
  assert.equal(asAdmin2.json.capturer.id, 'u-cap2');
  assert.ok(asAdmin2.json.workers.every((w) => w.capturer_id === 'u-cap2'));

  // Audit recorded under the ADMIN identity (no impersonation/session change).
  const logs = await pool.query("SELECT user_id, action, related_record_id FROM activity_logs WHERE action='VIEW_CAPTURER_DASHBOARD' AND related_record_id='u-cap1' ORDER BY activity_id DESC LIMIT 5");
  assert.ok(logs.rows.length >= 1, 'VIEW_CAPTURER_DASHBOARD audit row must exist');
  assert.ok(logs.rows.some((r) => r.user_id === 'u-admin'), 'audit row must carry admin identity');

  // Admin session untouched: still authenticated as ADMIN afterwards.
  const me = await req('GET', '/api/auth/me', { token: tokens.admin });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.id, 'u-admin');
  assert.equal(me.json.user.role, 'ADMIN');

  // Self view allowed.
  const self = await req('GET', '/api/capturers/u-cap1/dashboard', { token: tokens.cap1 });
  assert.equal(self.status, 200);
  assert.equal(self.json.capturer.id, 'u-cap1');

  // Cross-capturer denied, even for unknown ids (403 before existence check).
  const cross = await req('GET', '/api/capturers/u-cap2/dashboard', { token: tokens.cap1 });
  assert.equal(cross.status, 403);
  const crossUnknown = await req('GET', '/api/capturers/u-nope/dashboard', { token: tokens.cap1 });
  assert.equal(crossUnknown.status, 403);

  // Denial is logged as FAILURE under the requester.
  const denied = await pool.query("SELECT user_id, result FROM activity_logs WHERE action='VIEW_CAPTURER_DASHBOARD' AND related_record_id='u-cap2' AND result='FAILURE'");
  assert.ok(denied.rows.some((r) => r.user_id === 'u-cap1'));

  // Unauthenticated denied.
  const anon = await req('GET', '/api/capturers/u-cap1/dashboard', {});
  assert.equal(anon.status, 401);

  // Admin: unknown and non-capturer ids yield 404, not data.
  const unknown = await req('GET', '/api/capturers/u-nope/dashboard', { token: tokens.admin });
  assert.equal(unknown.status, 404);
  const nonCapturer = await req('GET', '/api/capturers/u-admin/dashboard', { token: tokens.admin });
  assert.equal(nonCapturer.status, 404);

  // Aliases behave the same.
  const alias1 = await req('GET', '/api/capturers/u-cap1', { token: tokens.admin });
  assert.equal(alias1.status, 200);
  assert.equal(alias1.json.capturer.fullName, 'Capturer One');
  const alias2 = await req('GET', '/api/users/u-cap1/dashboard', { token: tokens.admin });
  assert.equal(alias2.status, 200);
  assert.equal(alias2.json.capturer.id, 'u-cap1');
  const aliasCross = await req('GET', '/api/users/u-cap2/dashboard', { token: tokens.cap1 });
  assert.equal(aliasCross.status, 403);
});
