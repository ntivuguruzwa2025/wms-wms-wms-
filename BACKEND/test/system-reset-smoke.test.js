process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-at-least-16-chars';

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
CREATE TABLE tasks (
  task_id TEXT PRIMARY KEY, capturer_id TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT NOT NULL, assigned_date DATE NOT NULL, deadline DATE,
  status TEXT NOT NULL DEFAULT 'PENDING', completed_at TIMESTAMPTZ,
  assigned_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ);
CREATE TABLE capturer_attendance (
  attendance_id TEXT PRIMARY KEY, capturer_id TEXT NOT NULL, capturer_name TEXT,
  attendance_date DATE NOT NULL, status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT')),
  daily_rate NUMERIC(12,2) NOT NULL, earnings NUMERIC(12,2) NOT NULL DEFAULT 0,
  recorded_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ, UNIQUE (capturer_id, attendance_date));
`;

let pool, server, base;

function pgPool(db) {
  if (db.adapters.createPgPool) return db.adapters.createPgPool();
  const { Pool } = db.adapters.createPg();
  return new Pool();
}

async function makePool() {
  const db = newDb();
  const p = pgPool(db);
  await p.query(HARNESS_DDL);
  return p;
}

async function req(method, url, { body } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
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

before(async () => {
  pool = await makePool();
  setPool(pool);
  await pool.query("INSERT INTO locations (id,name,description,created_by) VALUES ('loc_a','Location A','A',NULL)");
  await pool.query("UPDATE locations SET name_lower = lower(name)");
  await seedUser('u-super', 'Super Admin', 'superadmin@wms.rw', '1000000000000001', 'SUPER_ADMIN', null, null);
  await seedUser('u-admin', 'Admin User', 'admin@wms.rw', '1000000000000002', 'ADMIN', null, null);
  await seedUser('u-cap', 'Capturer A', 'cap@wms.rw', '1000000000000003', 'CAPTURER', 'loc_a', 'Location A');
  // seed operational data
  await pool.query(`INSERT INTO workers (worker_id,full_name,phone_number,national_id,capturer_id,capturer_name,location_id,location_name,registered_by,registration_date)
    VALUES ('w1','Worker One','0781234567','1199580000001234','u-cap','Capturer A','loc_a','Location A','u-cap',CURRENT_DATE)`);
  await pool.query(`INSERT INTO attendance (attendance_id,worker_id,worker_name,capturer_id,attendance_date,status,recorded_by)
    VALUES ('a1','w1','Worker One','u-cap',CURRENT_DATE,'PRESENT','u-cap')`);
  await pool.query(`INSERT INTO payments (payment_id,worker_id,worker_name,payment_period_start,payment_period_end,present_days,absent_days,daily_rate,total_earned,amount_paid,remaining_balance,amount,payment_status,capturer_id,capturer_name)
    VALUES ('p1','w1','Worker One',CURRENT_DATE,CURRENT_DATE,1,0,3000,3000,0,3000,3000,'Not Paid','u-cap','Capturer A')`);
  await pool.query(`INSERT INTO activity_logs (activity_id,user_id,user_name,role,action,description,result)
    VALUES ('l1','u-super','Super Admin','SUPER_ADMIN','SEED','seed log','SUCCESS')`);

  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (pool && pool.end) await pool.end().catch(() => {});
});

test('backup: admin and capturer are denied', async () => {
  const r1 = await req('POST', '/api/system/backup', { body: { email: 'admin@wms.rw', password: 'demo123' } });
  assert.equal(r1.status, 403);
  const r2 = await req('POST', '/api/system/backup', { body: { email: 'cap@wms.rw', password: 'demo123' } });
  assert.equal(r2.status, 403);
});

test('backup: super admin creates a valid backup', async () => {
  const r = await req('POST', '/api/system/backup', { body: { email: 'superadmin@wms.rw', password: 'demo123' } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.valid, true);
  assert.ok(r.json.backupId);
  assert.ok(r.json.counts.workers >= 1);
  assert.ok(r.json.data, 'backup response should include data');
});

test('reset: requires backup, valid phrase and password', async () => {
  // no backupId
  const r1 = await req('POST', '/api/system/reset/operational', { body: { email: 'superadmin@wms.rw', password: 'demo123', confirmationPhrase: 'RESET OPERATIONAL DATA' } });
  assert.equal(r1.status, 400);
  // wrong phrase
  const bk = await req('POST', '/api/system/backup', { body: { email: 'superadmin@wms.rw', password: 'demo123' } });
  const bid = bk.json.backupId;
  const r2 = await req('POST', '/api/system/reset/operational', { body: { email: 'superadmin@wms.rw', password: 'demo123', confirmationPhrase: 'WRONG', backupId: bid } });
  assert.equal(r2.status, 400);
  // wrong password
  const r3 = await req('POST', '/api/system/reset/operational', { body: { email: 'superadmin@wms.rw', password: 'wrong', confirmationPhrase: 'RESET OPERATIONAL DATA', backupId: bid } });
  assert.equal(r3.status, 400);
  // admin cannot reset
  const r4 = await req('POST', '/api/system/reset/operational', { body: { email: 'admin@wms.rw', password: 'demo123', confirmationPhrase: 'RESET OPERATIONAL DATA', backupId: bid } });
  assert.equal(r4.status, 403);
});

test('reset: operational data cleared, accounts and locations preserved', async () => {
  const bk = await req('POST', '/api/system/backup', { body: { email: 'superadmin@wms.rw', password: 'demo123' } });
  const bid = bk.json.backupId;
  const r = await req('POST', '/api/system/reset/operational', { body: { email: 'superadmin@wms.rw', password: 'demo123', confirmationPhrase: 'RESET OPERATIONAL DATA', backupId: bid } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.resetType, 'OPERATIONAL');
  // operational tables empty
  assert.equal((await pool.query('SELECT count(*)::int AS c FROM workers')).rows[0].c, 0);
  assert.equal((await pool.query('SELECT count(*)::int AS c FROM attendance')).rows[0].c, 0);
  assert.equal((await pool.query('SELECT count(*)::int AS c FROM payments')).rows[0].c, 0);
  // users/locations preserved
  assert.equal((await pool.query('SELECT count(*)::int AS c FROM users')).rows[0].c, 3);
  assert.equal((await pool.query('SELECT count(*)::int AS c FROM locations')).rows[0].c, 1);
  // backup row preserved (not auto-deleted)
  assert.equal((await pool.query('SELECT count(*)::int AS c FROM system_backups')).rows[0].c >= 1, true);
  // all roles can still log in (passwords unchanged)
  // (verified by direct bcrypt check)
  const { rows } = await pool.query("SELECT role, password_hash FROM users");
  for (const u of rows) assert.ok(bcrypt.compareSync('demo123', u.password_hash));
});

test('restore: brings back workers from backup', async () => {
  // find a backup id with workers
  const { rows } = await pool.query('SELECT id FROM system_backups ORDER BY created_at DESC LIMIT 1');
  const bid = rows[0].id;
  // ensure workers empty
  assert.equal((await pool.query('SELECT count(*)::int AS c FROM workers')).rows[0].c, 0);
  const r = await req('POST', '/api/system/restore', { body: { email: 'superadmin@wms.rw', password: 'demo123', backupId: bid } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok((await pool.query('SELECT count(*)::int AS c FROM workers')).rows[0].c >= 1);
});
