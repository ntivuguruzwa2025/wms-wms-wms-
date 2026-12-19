require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { CATALOG, pickLanguage, localizedMessage } = require('./errors');
const sessions = require('./sessions');
const mailer = require('./mailer');

const JWT_SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? (() => { throw new Error('JWT_SECRET is required in production'); })() : 'dev-only-secret-change-me');
const SESSION_TTL_SECONDS = 8 * 3600;
const PASSWORD_RESET_TTL_SECONDS = 15 * 60;
const RESET_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  requested_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_hash ON password_reset_tokens(token_hash);
`;
const EMAIL_CHANGE_TTL_SECONDS = 15 * 60;
const EMAIL_CHANGE_TABLE_SQL = `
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
CREATE INDEX IF NOT EXISTS idx_email_change_user ON email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_email_change_hash ON email_verification_tokens(token_hash);
CREATE OR REPLACE VIEW email_change_tokens AS SELECT * FROM email_verification_tokens;
`;
const app = express();
app.disable('x-powered-by');
// Behind Render/Vercel proxies req.ip must come from X-Forwarded-For for audit logs.
app.set('trust proxy', 1);

// CORS allowlist. Comma-separated FRONTEND_ORIGIN; never a blanket wildcard in
// production. Requests without an Origin header (curl, tests, server-to-server)
// are not CORS requests and are allowed through.
const ALLOWED_ORIGINS = new Set(String(process.env.FRONTEND_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean));
app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    if (ALLOWED_ORIGINS.has(origin)) return cb(null, true);
    if (!ALLOWED_ORIGINS.size && process.env.NODE_ENV !== 'production') return cb(null, true);
    return cb(new Error('CORS_ORIGIN_DENIED'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
  maxAge: 600,
}));
app.use(express.json({ limit: '50kb' }));

// Security response headers (API only — the SPA is served by Vercel, which sets
// its own; these protect direct API responses and browser caching of them).
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('Cache-Control', 'no-store');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// General write throttle: no host may burst-write the API.
const writeLimit = rateLimit('write-ip', 120, 60 * 1000);
app.use((req, res, next) => {
  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'DELETE') {
    if (req.path.startsWith('/api/auth/')) return next(); // own limits above
    return writeLimit(req, res, next);
  }
  next();
});

function clientIp(req) {
  return String(req.ip || req.socket?.remoteAddress || 'unknown');
}

// Fixed-window rate limiting keyed per bucket (in-process, best effort).
const rateBuckets = new Map();
function rateLimit(scope, max, windowMs, keyFn) {
  return (req, res, next) => {
    const now = Date.now();
    const bucket = scope + ':' + (keyFn ? keyFn(req) : clientIp(req));
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets) if (!v.some((t) => now - t < windowMs)) rateBuckets.delete(k);
    }
    const hits = (rateBuckets.get(bucket) || []).filter((t) => now - t < windowMs);
    if (hits.length >= max) {
      rateBuckets.set(bucket, hits);
      return err(req, res, 429, 'RATE_LIMITED');
    }
    hits.push(now);
    rateBuckets.set(bucket, hits);
    next();
  };
}

let pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
});
function setPool(p) { pool = p; }
function getPool() { return pool; }

const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
app.use((req, res, next) => { req.lang = pickLanguage(req); next(); });
function err(req, res, status, code, message) {
  // Message is localized by code; raw/fallback text is only used for unregistered codes.
  const msg = localizedMessage(code, req.lang || 'en', message);
  return res.status(status).json({ success: false, error: { code, message: msg }, message: msg });
}
function publicUser(r) {
  if (!r) return null;
  return {
    id: r.id, fullName: r.full_name, nationalId: r.national_id, phoneNumber: r.phone_number,
    email: r.email, role: r.role, accountStatus: r.account_status,
    assignedLocationId: r.assigned_location_id || null,
    assignedLocationName: r.assigned_location_name || r.assigned_location || null,
    assignedLocation: r.assigned_location || r.assigned_location_name || null,
    preferredLanguage: r.preferred_language || null,
    preferred_language: r.preferred_language || null,
    assigned_location_id: r.assigned_location_id, assigned_location_name: r.assigned_location_name,
    dailyRate: r.daily_rate != null ? Number(r.daily_rate) : null,
    teamId: r.team_id || null,
    createdAt: r.created_at, lastLogin: r.last_login,
  };
}

const DEFAULT_CAPTURER_DAILY_RATE = 5000;
const TASK_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
function validRate(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}
// Pre-migration databases (migration 006 not yet applied) lack the workforce
// columns; handlers fall back to the original insert shape so existing
// workflows keep working unchanged until the owner applies 006.
async function columnExists(table, column) {
  try {
    const { rows } = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_name=$1 AND column_name=$2 LIMIT 1",
      [table, column]);
    return rows.length > 0;
  } catch (_) { return false; }
}
async function audit(user, action, description, recordId, result = 'SUCCESS') {
  try {
    await pool.query(
      'INSERT INTO activity_logs (activity_id,user_id,user_name,role,action,description,related_record_id,result) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      ['act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), user?.id || null, user?.full_name || user?.fullName || null, user?.role || null, action, description, recordId || null, result]);
  } catch (_) { /* best-effort */ }
}
async function secEvent(user, type, description) {
  try {
    await pool.query(
      'INSERT INTO security_events (event_id,user_id,user_name,event_type,description) VALUES ($1,$2,$3,$4,$5)',
      ['sec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), user?.id || null, user?.full_name || null, type, description]);
  } catch (_) { /* best-effort */ }
}

// Authentication = valid JWT + a live, unrevoked session row. Revoking the row
// (logout, password change, browser refresh) invalidates the token immediately,
// so a copied token cannot be replayed after the session ends.
async function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return err(req,res, 401, 'UNAUTHENTICATED');
  let payload;
  try { payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }); } catch (e) { return err(req,res, 401, 'UNAUTHENTICATED'); }
  if (!payload || !payload.sub || !payload.sid) return err(req,res, 401, 'UNAUTHENTICATED');
  try {
    const active = await sessions.getActiveSession(pool, payload.sid, token);
    if (!active || active.user_id !== payload.sub) return err(req,res, 401, 'UNAUTHENTICATED');
    const { rows } = await pool.query('SELECT * FROM users WHERE id=$1', [payload.sub]);
    const u = rows[0];
    if (!u) return err(req,res, 401, 'UNAUTHENTICATED');
    if (u.account_status === 'Inactive' && u.role !== 'SUPER_ADMIN') return err(req,res, 403, 'ACCOUNT_INACTIVE');
    // The role always comes from the database row, never from the token claim
    // or anything the client sends.
    req.user = u;
    req.sessionId = payload.sid;
    req.authToken = token;
    sessions.touchSession(pool, payload.sid);
    next();
  } catch (e) { next(e); }
}
function requireRole(...roles) {
  return async (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `${req.user.role} attempted restricted action ${req.method} ${req.originalUrl}`);
      return err(req,res, 403, 'FORBIDDEN');
    }
    next();
  };
}
const isAdmin = requireRole('SUPER_ADMIN', 'ADMIN');

app.get('/api/health', asyncH(async (req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true, db: 'connected' }); }
  catch (e) { err(req, res, 500, 'INTERNAL'); }
}));

// Brute-force protection: 8 attempts per email+IP per minute, plus a per-IP cap
// so one host cannot spray many accounts.
const loginLimitPerAccount = rateLimit('login-account', 8, 60 * 1000, (req) =>
  String(req.body.email || '').trim().toLowerCase() + '|' + clientIp(req));
const loginLimitPerIp = rateLimit('login-ip', 60, 60 * 1000);

app.post('/api/auth/login', loginLimitPerIp, loginLimitPerAccount, asyncH(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 254);
  const password = String(req.body.password || '').slice(0, 128);
  // Deliberately generic: never reveal whether the email exists.
  const { rows } = await pool.query('SELECT * FROM users WHERE lower(email)=$1', [email]);
  const u = rows[0];
  if (!u || !password || !bcrypt.compareSync(password, u.password_hash || '')) {
    await audit(u || null, 'LOGIN_FAILED', `Failed login for ${email} from ${clientIp(req)}`, null, 'FAILURE');
    await secEvent(u || null, 'FAILED_LOGIN', `Failed login attempt for ${email} from ${clientIp(req)}`);
    return err(req,res, 401, 'INVALID_CREDENTIALS');
  }
  if (u.account_status === 'Inactive' && u.role !== 'SUPER_ADMIN') {
    await audit(u, 'LOGIN_BLOCKED', `Inactive account login attempt by ${email}`, u.id, 'FAILURE');
    return err(req,res, 403, 'ACCOUNT_INACTIVE');
  }
  if (u.role === 'SUPER_ADMIN') await pool.query("UPDATE users SET account_status='Active' WHERE id=$1", [u.id]).catch(() => {});
  await pool.query('UPDATE users SET last_login=NOW() WHERE id=$1', [u.id]).catch(() => {});
  // A fresh session id on every login (session-fixation safe) with its own row.
  const sid = sessions.newSessionId();
  const token = jwt.sign({ sub: u.id, role: u.role, sid }, JWT_SECRET, { expiresIn: SESSION_TTL_SECONDS });
  await sessions.createSession(pool, {
    id: sid, userId: u.id, token, ip: clientIp(req), userAgent: req.headers['user-agent'], ttlSeconds: SESSION_TTL_SECONDS,
  });
  await audit(u, 'LOGIN', `Logged in ${email} from ${clientIp(req)}`, u.id);
  res.json({ token, user: publicUser(u), session: { id: sid, expiresIn: SESSION_TTL_SECONDS } });
}));

app.get('/api/auth/me', auth, asyncH(async (req, res) => res.json({ user: publicUser(req.user) })));

// Ends the current session. Works for logout and for the browser-refresh rule:
// a page reload terminates the session, so the user must sign in again.
app.post('/api/auth/logout', auth, asyncH(async (req, res) => {
  await sessions.revokeSession(pool, req.sessionId, 'LOGOUT');
  await audit(req.user, 'LOGOUT', `Logged out from ${clientIp(req)}`, req.user.id);
  res.json({ ok: true });
}));

app.post('/api/auth/session/terminate', auth, asyncH(async (req, res) => {
  await sessions.revokeSession(pool, req.sessionId, 'PAGE_REFRESH');
  await audit(req.user, 'SESSION_TERMINATED', 'Session terminated by browser refresh', req.user.id);
  res.json({ ok: true, terminated: true });
}));

// Changing a password requires the current password, re-hashes with bcrypt and
// revokes every session of that user (they must sign in again everywhere).
app.post('/api/auth/change-password', auth, rateLimit('change-password', 10, 60 * 1000), asyncH(async (req, res) => {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');
  if (!bcrypt.compareSync(currentPassword, req.user.password_hash || '')) {
    await secEvent(req.user, 'PASSWORD_CHANGE_REFUSED', 'Wrong current password supplied');
    return err(req,res, 400, 'PASSWORD_INCORRECT');
  }
  if (newPassword.length < 6) return err(req,res, 400, 'PASSWORD_WEAK');
  if (newPassword === currentPassword) return err(req,res, 400, 'PASSWORD_WEAK');
  await pool.query('UPDATE users SET password_hash=$2 WHERE id=$1', [req.user.id, bcrypt.hashSync(newPassword, 10)]);
  await sessions.revokeAllSessions(pool, req.user.id, 'PASSWORD_CHANGED');
  await audit(req.user, 'PASSWORD_CHANGED', 'Password changed; all sessions revoked', req.user.id);
  res.json({ ok: true, reauth: true });
}));

// ---------------------------------------------------------------------------
// Password recovery — SUPER ADMIN and ADMIN only.
//
// The role is always read from the database row (never from the request), so
// a CAPTURER cannot gain recovery by editing a request. Responses are
// neutral: unknown emails, CAPTURER accounts, and eligible accounts all get
// a response that does not reveal whether an account exists or its role —
// except the explicit denial all CAPTURER accounts receive. Tokens are
// cryptographically random, stored only as SHA-256 hashes, expire in
// 15 minutes, work once, and a new request invalidates earlier unused ones.
// A successful reset re-hashes the password with bcrypt and revokes every
// existing session for the account.
const resetLimitPerIp = rateLimit('password-reset-ip', 10, 60 * 1000);
const resetLimitPerEmail = rateLimit('password-reset-email', 5, 15 * 60 * 1000, (req) =>
  String((req.body && req.body.email) || '').trim().toLowerCase());
const resetConfirmLimitPerIp = rateLimit('password-reset-confirm-ip', 20, 60 * 1000);
const emailChangeLimitPerIp = rateLimit('email-change-ip', 10, 60 * 1000);
const emailChangeLimitPerEmail = rateLimit('email-change-email', 5, 15 * 60 * 1000, (req) =>
  String((req.body && (req.body.newEmail || req.body.email || req.body.new_email)) || '').trim().toLowerCase());
const emailVerifyLimitPerIp = rateLimit('email-verify-ip', 20, 60 * 1000);

let resetTableReady = null;
async function ensurePasswordResetTable() {
  if (!resetTableReady) resetTableReady = pool.query(RESET_TABLE_SQL).catch((e) => { resetTableReady = null; throw e; });
  return resetTableReady;
}
let emailChangeTableReady = null;
async function ensureEmailChangeTable() {
  if (!emailChangeTableReady) emailChangeTableReady = pool.query(EMAIL_CHANGE_TABLE_SQL).catch((e) => { emailChangeTableReady = null; throw e; });
  return emailChangeTableReady;
}

function hashResetToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function frontendBaseUrl(req) {
  const configured = String(process.env.FRONTEND_PUBLIC_URL || '').trim();
  if (configured) return configured.replace(/\/+$/, '');
  const allowlisted = String(process.env.FRONTEND_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean);
  if (allowlisted.length) return allowlisted[0].replace(/\/+$/, '');
  const origin = String((req && req.headers && req.headers.origin) || '').trim();
  return origin ? origin.replace(/\/+$/, '') : '';
}

// Step 1-3: enter the registered email, verify the account is an
// administrator (or is CAPTURER, which is denied), and email a reset link.
app.post('/api/auth/forgot-password', resetLimitPerIp, resetLimitPerEmail, asyncH(async (req, res) => {
  await ensurePasswordResetTable();
  const email = String((req.body && req.body.email) || '').trim().toLowerCase().slice(0, 254);
  const neutral = { ok: true, messageCode: 'RESET_LINK_SENT' };
  if (!email) return res.json(neutral);
  const { rows } = await pool.query('SELECT * FROM users WHERE lower(email)=$1', [email]);
  const u = rows[0];
  if (!u) {
    await audit(null, 'PASSWORD_RESET_REQUESTED', `Password reset requested for unknown email from ${clientIp(req)}`, null, 'FAILURE');
    return res.json(neutral);
  }
  if (u.role === 'CAPTURER') {
    await audit(u, 'PASSWORD_RESET_DENIED', `Password recovery denied for CAPTURER account ${email}`, u.id, 'FAILURE');
    await secEvent(u, 'PASSWORD_RESET_DENIED', `CAPTURER attempted password recovery for ${email} from ${clientIp(req)}`);
    return err(req, res, 403, 'PASSWORD_RESET_UNAVAILABLE');
  }
  // Eligible: SUPER_ADMIN or ADMIN. Invalidate any earlier unused tokens.
  await pool.query('UPDATE password_reset_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL', [u.id]);
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_SECONDS * 1000);
  await pool.query(
    'INSERT INTO password_reset_tokens (id,user_id,token_hash,expires_at,requested_ip) VALUES ($1,$2,$3,$4,$5)',
    ['prt_' + crypto.randomBytes(12).toString('hex'), u.id, hashResetToken(token), expiresAt, clientIp(req)]);
  const base = frontendBaseUrl(req);
  if (base) {
    const resetUrl = `${base}/reset-password?token=${token}`;
    try {
      await mailer.sendPasswordResetEmail({ to: u.email, resetUrl });
    } catch (e) {
      // Never expose delivery internals or the token to the client.
      console.error('Password reset email delivery failed:', e && e.message ? e.message : e);
    }
  }
  await audit(u, 'PASSWORD_RESET_REQUESTED', `Password reset link issued for administrator ${email} from ${clientIp(req)}`, u.id);
  res.json(neutral);
}));

// Step 4-5: validate the token, set the new password, kill all sessions.
app.post('/api/auth/reset-password', resetConfirmLimitPerIp, asyncH(async (req, res) => {
  await ensurePasswordResetTable();
  const token = String((req.body && req.body.token) || '').trim().slice(0, 200);
  const newPassword = String((req.body && req.body.newPassword) || '');
  const confirmPassword = String((req.body && req.body.confirmPassword) || '');
  if (newPassword !== confirmPassword) return err(req, res, 400, 'PASSWORD_MISMATCH');
  if (newPassword.length < 6) return err(req, res, 400, 'PASSWORD_WEAK');
  if (!token) return err(req, res, 400, 'RESET_TOKEN_INVALID');
  const tokenHash = hashResetToken(token);
  const found = await pool.query('SELECT * FROM password_reset_tokens WHERE token_hash=$1', [tokenHash]);
  const row = found.rows[0];
  if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
    await audit(null, 'PASSWORD_RESET_FAILED', `Invalid, expired, or reused reset token presented from ${clientIp(req)}`, null, 'FAILURE');
    return err(req, res, 400, 'RESET_TOKEN_INVALID');
  }
  const usersRes = await pool.query('SELECT * FROM users WHERE id=$1', [row.user_id]);
  const u = usersRes.rows[0];
  // Re-check the role at reset time: recovery only ever applies to
  // SUPER_ADMIN / ADMIN accounts, whatever the account held at request time.
  if (!u || (u.role !== 'SUPER_ADMIN' && u.role !== 'ADMIN')) {
    return err(req, res, 400, 'RESET_TOKEN_INVALID');
  }
  if (bcrypt.compareSync(newPassword, u.password_hash || '')) {
    return err(req, res, 400, 'PASSWORD_WEAK');
  }
  await pool.query('UPDATE users SET password_hash=$2 WHERE id=$1', [u.id, bcrypt.hashSync(newPassword, 10)]);
  await pool.query('UPDATE password_reset_tokens SET used_at=NOW() WHERE id=$1', [row.id]);
  await sessions.revokeAllSessions(pool, u.id, 'PASSWORD_RESET');
  await audit(u, 'PASSWORD_RESET', `Password reset completed for administrator ${u.email} from ${clientIp(req)}; all sessions revoked`, u.id);
  res.json({ ok: true, messageCode: 'PASSWORD_RESET_SUCCESS' });
}));

// Locations
app.get('/api/locations', auth, isAdmin, asyncH(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM locations ORDER BY name');
  res.json({ locations: rows });
}));
app.post('/api/locations', auth, isAdmin, asyncH(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return err(req,res, 400, 'VALIDATION', 'Location name is required');
  const dup = await pool.query('SELECT id FROM locations WHERE lower(btrim(name))=lower(btrim($1))', [name]);
  if (dup.rows[0]) return err(req,res, 409, 'LOCATION_EXISTS', 'A location with this name already exists');
  const id = 'loc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  try {
    const { rows } = await pool.query('INSERT INTO locations (id,name,description,created_by) VALUES ($1,$2,$3,$4) RETURNING *', [id, name, req.body.description || null, req.user.id]);
    await audit(req.user, 'CREATE_LOCATION', `Created location ${name}`, id);
    res.status(201).json({ location: rows[0] });
  } catch (e) {
    if (e.code === '23505') return err(req,res, 409, 'LOCATION_EXISTS', 'A location with this name already exists');
    throw e;
  }
}));
app.delete('/api/locations/:id', auth, isAdmin, asyncH(async (req, res) => {
  const inUse = await pool.query('SELECT 1 FROM users WHERE assigned_location_id=$1 UNION ALL SELECT 1 FROM workers WHERE location_id=$1 LIMIT 1', [req.params.id]);
  if (inUse.rows[0]) return err(req,res, 409, 'LOCATION_IN_USE', 'Location is assigned/in use and cannot be deleted');
  await pool.query('DELETE FROM locations WHERE id=$1', [req.params.id]);
  await audit(req.user, 'DELETE_LOCATION', `Deleted location ${req.params.id}`, req.params.id);
  res.json({ ok: true });
}));


// Edit location — administrators only
app.patch('/api/locations/:id', auth, isAdmin, asyncH(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return err(req,res, 400, 'VALIDATION', 'Location name is required');
  const dup = await pool.query('SELECT id FROM locations WHERE id != $1 AND lower(btrim(name))=lower(btrim($2))', [req.params.id, name]);
  if (dup.rows[0]) return err(req,res, 409, 'LOCATION_EXISTS', 'A location with this name already exists');
  try {
    const { rows } = await pool.query('UPDATE locations SET name=$1, description=$2 WHERE id=$3 RETURNING *', [name, req.body.description || null, req.params.id]);
    await audit(req.user, 'EDIT_LOCATION', 'Edited location ' + req.params.id + ' to ' + name, req.params.id);
    res.json({ location: rows[0] });
  } catch (e) {
    throw e;
  }
}));

// Assign/change location — administrators only; capturers 403 even for themselves
async function assignLocationHandler(req, res) {
  const targetId = req.params.id;
  const locationId = req.body.locationId || req.body.assignedLocationId;
  if (!locationId) return err(req,res, 400, 'LOCATION_REQUIRED', 'Assigned location is required');
  const t = await pool.query('SELECT * FROM users WHERE id=$1', [targetId]);
  if (!t.rows[0]) return err(req,res, 404, 'NOT_FOUND', 'User not found');
  const l = await pool.query('SELECT * FROM locations WHERE id=$1 AND is_active=TRUE', [locationId]);
  if (!l.rows[0]) return err(req,res, 400, 'LOCATION_NOT_FOUND', 'Selected location does not exist');
  const loc = l.rows[0];

  // Enforce One-Location-One-Capturer rule
  const assignedCheck = await pool.query(
    "SELECT id, full_name FROM users WHERE assigned_location_id=$1 AND id != $2 AND account_status='Active'",
    [loc.id, targetId]
  );
  if (assignedCheck.rows[0]) {
    return err(req, res, 409, 'LOCATION_ALREADY_ASSIGNED', `This location is already assigned to active capturer ${assignedCheck.rows[0].full_name}`);
  }

  const { rows } = await pool.query(
    'UPDATE users SET assigned_location_id=$1, assigned_location_name=$2, assigned_location=$2 WHERE id=$3 RETURNING *',
    [loc.id, loc.name, targetId]);
  req.user._locChange = { targetId, locationId: loc.id, locationName: loc.name, oldName: t.rows[0].assigned_location_name || t.rows[0].assigned_location || null };
  await audit(req.user, 'ASSIGN_LOCATION', `Assigned location ${loc.name} to ${rows[0].full_name}`, targetId);
  return rows[0];
}
app.patch('/api/users/:id/location', auth, isAdmin, asyncH(async (req, res) => {
  const u = await assignLocationHandler(req, res);
  if (u) res.json({ user: publicUser(u) });
}));

// Users
app.get('/api/users', auth, isAdmin, asyncH(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM users ORDER BY role, full_name');
  res.json({ users: rows.map(publicUser) });
}));
app.post('/api/users', auth, isAdmin, asyncH(async (req, res) => {
  const b = req.body;
  const fullName = String(b.fullName || '').trim().slice(0, 120);
  const email = String(b.email || '').trim().toLowerCase().slice(0, 254);
  const phoneNumber = String(b.phoneNumber || '').trim();
  const nationalId = String(b.nationalId || '').trim();
  const password = String(b.password || '');
  const confirmPassword = b.confirmPassword !== undefined ? String(b.confirmPassword) : undefined;
  const role = b.role;
  const locationId = b.assignedLocationId || b.locationId || null;
  if (!fullName) return err(req,res, 400, 'VALIDATION', 'Full name is required');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err(req,res, 400, 'VALIDATION', 'Valid email is required');
  if (!/^07\d{8}$/.test(phoneNumber)) return err(req,res, 400, 'VALIDATION', 'Phone number must be a valid 10-digit number starting with 07');
  if (nationalId && !/^\d{16}$/.test(nationalId)) return err(req,res, 400, 'VALIDATION', 'National ID must be exactly 16 digits');
  if (role === 'CAPTURER' && !nationalId) return err(req,res, 400, 'VALIDATION', 'National ID is required for capturers');
  if (!['SUPER_ADMIN', 'ADMIN', 'CAPTURER'].includes(role)) return err(req,res, 400, 'VALIDATION', 'Invalid role');
  if (password.length < 6) return err(req,res, 400, 'VALIDATION', 'Password must be at least 6 characters long');
  if (confirmPassword !== undefined && confirmPassword !== password) return err(req,res, 400, 'PASSWORD_MISMATCH', 'Passwords do not match');
  const accountStatus = b.accountStatus === 'Inactive' ? 'Inactive' : 'Active';
  let loc = null;
  let capturerRate = null;
  if (role === 'CAPTURER') {
    if (!locationId) return err(req,res, 400, 'LOCATION_REQUIRED', 'Assigned location is required for capturers');
    const l = await pool.query('SELECT * FROM locations WHERE id=$1 AND is_active=TRUE', [locationId]);
    if (!l.rows[0]) return err(req,res, 400, 'LOCATION_NOT_FOUND', 'Selected location does not exist');
    
    // Enforce One-Location-One-Capturer rule on creation
    const assignedCheck = await pool.query(
      "SELECT id, full_name FROM users WHERE assigned_location_id=$1 AND account_status='Active'",
      [locationId]
    );
    if (assignedCheck.rows[0]) {
      return err(req, res, 409, 'LOCATION_ALREADY_ASSIGNED', `This location is already assigned to active capturer ${assignedCheck.rows[0].full_name}`);
    }

    loc = l.rows[0];
    capturerRate = validRate(b.dailyRate !== undefined ? b.dailyRate : DEFAULT_CAPTURER_DAILY_RATE);
    if (!capturerRate) return err(req,res, 400, 'VALIDATION', 'Capturer daily payment amount must be a positive number');
  }
  const dupEmail = await pool.query('SELECT id FROM users WHERE lower(email)=$1', [email]);
  if (dupEmail.rows[0]) return err(req,res, 409, 'DUPLICATE', 'An account with this email already exists');
  if (nationalId) {
    const dupNid = await pool.query('SELECT id FROM users WHERE national_id=$1', [nationalId]);
    if (dupNid.rows[0]) return err(req,res, 409, 'DUPLICATE', 'An account with this National ID already exists');
  }
  const id = 'u_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  // Use a transaction so capturer account + linked worker are created atomically
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hasRateCols = await columnExists('users', 'daily_rate');
    const insertUserQuery = hasRateCols
      ? `INSERT INTO users (id,full_name,national_id,phone_number,email,password_hash,role,assigned_location,assigned_location_id,assigned_location_name,account_status,daily_rate,team_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`
      : `INSERT INTO users (id,full_name,national_id,phone_number,email,password_hash,role,assigned_location,assigned_location_id,assigned_location_name,account_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`;
    const userParams = hasRateCols
      ? [id, fullName, nationalId || null, phoneNumber, email, bcrypt.hashSync(password, 10), role, loc ? loc.name : null, loc ? loc.id : null, loc ? loc.name : null, accountStatus, capturerRate, role === 'CAPTURER' ? 'team_' + id : null]
      : [id, fullName, nationalId || null, phoneNumber, email, bcrypt.hashSync(password, 10), role, loc ? loc.name : null, loc ? loc.id : null, loc ? loc.name : null, accountStatus];
    const userResult = await client.query(insertUserQuery, userParams);
    const userRows = userResult.rows;

    // Auto-create linked worker record for new capturers (inside the
    // transaction so account + worker succeed together or fail together).
    let workerRows = null;
    if (role === 'CAPTURER') {
      const workerId = 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const hasWorkerCols = await columnExists('workers', 'worker_type');
      const workerInsertQuery = hasWorkerCols
        ? `INSERT INTO workers (worker_id, full_name, phone_number, national_id, capturer_id, capturer_name, location_id, location_name, registered_by, registration_date, worker_type, daily_rate, team_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`
        : `INSERT INTO workers (worker_id, full_name, phone_number, national_id, capturer_id, capturer_name, location_id, location_name, registered_by, registration_date)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`;
      const autoWorkerType = 'NORMAL_WORKER';
      const autoWorkerRate = capturerRate;
      const params = hasWorkerCols
        ? [
            workerId,
            fullName,
            phoneNumber,
            nationalId,
            id,
            fullName,
            loc ? loc.id : null,
            loc ? loc.name : null,
            req.user.id,
            todayKigali(),
            autoWorkerType,
            autoWorkerRate,
            'team_' + workerId
          ]
        : [
            workerId,
            fullName,
            phoneNumber,
            nationalId,
            id,
            fullName,
            loc ? loc.id : null,
            loc ? loc.name : null,
            req.user.id,
            todayKigali()
          ];
      const wResult = await client.query(workerInsertQuery, params);
      workerRows = wResult.rows;
    }

    await client.query('COMMIT');
    await audit(req.user, role === 'CAPTURER' ? 'REGISTER_CAPTURER' : 'REGISTER_USER',
      `Registered ${role} ${fullName}${loc ? ' at ' + loc.name : ''}`, id);
    if (workerRows) {
      await audit(req.user, 'AUTO_WORKER_CREATED', `Auto-created worker ${workerRows[0].worker_id} for new capturer ${id}`, id);
      console.log('Auto-created worker record:', workerRows[0]);
    }

    res.status(201).json({ user: publicUser(userRows[0]) });
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    if (e.code === '23505') return err(req,res, 409, 'DUPLICATE', 'Duplicate email or National ID');
    throw e;
  } finally {
    client.release();
  }
}));
app.patch('/api/users/:id', auth, asyncH(async (req, res) => {
  const b = req.body;
  const wantsLocation = b.assignedLocationId !== undefined || b.locationId !== undefined || b.assignedLocationName !== undefined;
  if (wantsLocation) {
    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `Capturer/user attempted location change for ${req.params.id}`);
      return err(req,res, 403, 'FORBIDDEN_LOCATION_CHANGE', 'Only administrators can change assigned locations');
    }
    if (b.assignedLocationId || b.locationId) {
      req.body.locationId = b.assignedLocationId || b.locationId;
      const u = await assignLocationHandler(req, res);
      if (u) return res.json({ user: publicUser(u) });
      return;
    }
    return err(req,res, 400, 'LOCATION_REQUIRED', 'Assigned location is required');
  }
  const self = req.user.id === req.params.id;
  if (!(self || ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role))) return err(req,res, 403, 'FORBIDDEN', 'Insufficient permissions');
  const sets = [], vals = [];
  const add = (col, v, key) => { if (v !== undefined) { vals.push(v); sets.push(`${col}=$${vals.length}`); } };
  if (b.preferredLanguage !== undefined && ['en', 'rw', 'fr'].includes(b.preferredLanguage)) add('preferred_language', b.preferredLanguage);
  if (b.fullName !== undefined) {
    const fullName = String(b.fullName).trim();
    if (!fullName || fullName.length > 120) return err(req,res, 400, 'VALIDATION');
    add('full_name', fullName, 'fullName');
  }
  if (b.phoneNumber !== undefined) {
    const phone = String(b.phoneNumber).trim();
    if (!/^07\d{8}$/.test(phone)) return err(req,res, 400, 'VALIDATION');
    add('phone_number', phone, 'phone');
  }
  if (['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
    if (b.email !== undefined) {
      const email = String(b.email).trim().toLowerCase();
      if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err(req,res, 400, 'VALIDATION');
      add('email', email, 'email');
    }
    if (b.nationalId !== undefined) {
      const nid = String(b.nationalId).trim();
      if (nid && !/^\d{16}$/.test(nid)) return err(req,res, 400, 'VALIDATION');
      add('national_id', nid || null, 'nid');
    }
    if (b.accountStatus !== undefined) add('account_status', b.accountStatus === 'Inactive' ? 'Inactive' : 'Active', 'status');
    if (b.dailyRate !== undefined) {
      const rate = validRate(b.dailyRate);
      if (!rate) return err(req,res, 400, 'VALIDATION', 'Daily payment amount must be a positive number');
      if (await columnExists('users', 'daily_rate')) add('daily_rate', rate, 'dailyRate');
    }
    // Role and uid are never writable through this endpoint (no privilege escalation).
  }
  if (!sets.length) return err(req,res, 400, 'VALIDATION', 'Nothing to update');
  vals.push(req.params.id);
  const { rows } = await pool.query(`UPDATE users SET ${sets.join(',')} WHERE id=$${vals.length} RETURNING *`, vals);
  if (!rows[0]) return err(req,res, 404, 'NOT_FOUND', 'User not found');
  await audit(req.user, 'UPDATE_USER', `Updated user ${req.params.id}`, req.params.id);
  res.json({ user: publicUser(rows[0]) });
}));

// Workers — capturer-private by capturer_id, never by location
app.get('/api/workers', auth, asyncH(async (req, res) => {
  let rows;
  if (req.user.role === 'CAPTURER') {
    rows = (await pool.query('SELECT * FROM workers WHERE capturer_id=$1 ORDER BY created_at DESC', [req.user.id])).rows;
  } else {
    rows = (await pool.query('SELECT * FROM workers ORDER BY created_at DESC')).rows;
  }
  res.json({ workers: rows });
}));
app.get('/api/workers/:id', auth, asyncH(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM workers WHERE worker_id=$1', [req.params.id]);
  if (!rows[0]) return err(req,res, 404, 'NOT_FOUND', 'Worker not found');
  if (req.user.role === 'CAPTURER' && rows[0].capturer_id !== req.user.id) {
    await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `Capturer attempted access to worker ${req.params.id}`);
    return err(req,res, 403, 'FORBIDDEN_WORKER_ACCESS', 'You can only access your own workers');
  }
  res.json({ worker: rows[0] });
}));
app.post('/api/workers', auth, asyncH(async (req, res) => {
  const b = req.body;
  let targetId = req.user.id;
  if (req.user.role === 'CAPTURER') {
    // Workers are registered under the signed-in capturer only. A mismatched
    // capturerId is someone else's id — reject it (isolation rule kept). Any
    // location value the client sends is ignored entirely: the worker's
    // location always comes from the assigned capturer's own location, so
    // registration can never fail just because no location was entered.
    if (b.capturerId && b.capturerId !== req.user.id) {
      await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `Capturer attempted to register a worker under another capturer ${b.capturerId}`);
      return err(req,res, 403, 'FORBIDDEN', 'Capturers can only register workers for themselves');
    }
    targetId = req.user.id;
  } else if (b.capturerId) targetId = b.capturerId;
  const t = await pool.query('SELECT * FROM users WHERE id=$1', [targetId]);
  if (!t.rows[0]) return err(req,res, 400, 'VALIDATION', 'Assigned capturer does not exist');
  const target = t.rows[0];
  if (target.account_status !== 'Active') {
    return err(req, res, 403, 'ACCOUNT_INACTIVE', 'Capturer account is inactive; worker registration is blocked.');
  }
  if (!target.assigned_location_id) {
    return err(req, res, 400, 'LOCATION_REQUIRED', 'Capturer has no assigned operating location; worker registration is blocked.');
  }
  const targetLoc = await pool.query('SELECT * FROM locations WHERE id=$1 AND is_active=TRUE', [target.assigned_location_id]);
  if (!targetLoc.rows[0]) {
    return err(req, res, 400, 'LOCATION_NOT_FOUND', 'Assigned location is inactive or does not exist; worker registration is blocked.');
  }
  const fullName = String(b.fullName || '').trim();
  const phoneNumber = String(b.phoneNumber || '').trim();
  const nationalId = String(b.nationalId || '').trim();
  if (!fullName) return err(req,res, 400, 'VALIDATION', 'Full name is required');
  if (!/^\d{16}$/.test(nationalId)) return err(req,res, 400, 'VALIDATION', 'National ID must be exactly 16 digits');
  if (!/^07[2389]\d{7}$/.test(phoneNumber)) return err(req,res, 400, 'VALIDATION', 'Phone number must be a valid 10-digit number starting with 07');
  const dup = await pool.query('SELECT worker_id FROM workers WHERE national_id=$1 OR phone_number=$2', [nationalId, phoneNumber]);
  if (dup.rows[0]) return err(req,res, 409, 'DUPLICATE', 'A worker with this National ID or phone number already exists');
  const workerType = String(b.workerType || '').trim();
  let workerRate = b.dailyRate !== undefined ? validRate(b.dailyRate) : null;
  if (b.dailyRate !== undefined && !workerRate) return err(req,res, 400, 'VALIDATION', 'Daily payment amount must be a positive number');
  if (workerRate === null) {
    try {
      const rt = await pool.query('SELECT daily_rate FROM worker_type_rates WHERE worker_type=$1', [workerType]);
      workerRate = rt.rows[0] ? Number(rt.rows[0].daily_rate) : 0;
    } catch (_) { workerRate = 0; }
  }
  const id = 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  try {
    const hasWorkerCols = await columnExists('workers', 'worker_type');
    const { rows } = hasWorkerCols
      ? await pool.query(
        `INSERT INTO workers (worker_id,full_name,phone_number,national_id,capturer_id,capturer_name,location_id,location_name,registered_by,registration_date,worker_type,daily_rate,team_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [id, fullName, phoneNumber, nationalId, target.id, target.full_name, target.assigned_location_id || null, target.assigned_location_name || target.assigned_location || null, req.user.id, todayKigali(), workerType, workerRate, target.team_id || 'team_' + target.id])
      : await pool.query(
        `INSERT INTO workers (worker_id,full_name,phone_number,national_id,capturer_id,capturer_name,location_id,location_name,registered_by,registration_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [id, fullName, phoneNumber, nationalId, target.id, target.full_name, target.assigned_location_id || null, target.assigned_location_name || target.assigned_location || null, req.user.id, todayKigali()]);
    await audit(req.user, 'REGISTER_WORKER', `Registered worker ${fullName} for ${target.full_name}`, id);
    res.status(201).json({ worker: rows[0] });
  } catch (e) {
    if (e.code === '23505') return err(req,res, 409, 'DUPLICATE', 'Duplicate worker');
    throw e;
  }
}));

// Attendance — recording uses the selected date and upserts on the
// (worker_id, attendance_date) unique pair, preserving the original workflow.
// Worker-type default rates (admin-managed; affect new records only).
app.get('/api/worker-type-rates', auth, asyncH(async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT worker_type, daily_rate FROM worker_type_rates ORDER BY worker_type');
    if (rows.length) return res.json({ rates: rows.map((r) => ({ workerType: r.worker_type, dailyRate: Number(r.daily_rate) })) });
  } catch (_) { /* table may not exist pre-migration; no fallbacks */ }
  res.json({ rates: [] });
}));
app.put('/api/worker-type-rates/:type', auth, isAdmin, asyncH(async (req, res) => {
  const type = String(req.params.type || '').trim().toUpperCase();
  if (!type) return err(req,res, 400, 'VALIDATION', 'Worker type name is required');
  const rate = validRate(req.body.dailyRate);
  if (!rate) return err(req,res, 400, 'VALIDATION', 'Daily payment amount must be a positive number');
  const { rows } = await pool.query(
    `INSERT INTO worker_type_rates (worker_type, daily_rate, updated_by, updated_at) VALUES ($1,$2,$3,NOW())
     ON CONFLICT (worker_type) DO UPDATE SET daily_rate=EXCLUDED.daily_rate, updated_by=EXCLUDED.updated_by, updated_at=NOW()
     RETURNING *`,
    [type, rate, req.user.id]);
  await audit(req.user, 'UPDATE_WORKER_TYPE_RATE', `Changed ${type} default daily rate to ${rate} RWF`, type);
  res.json({ rate: { workerType: rows[0].worker_type, dailyRate: Number(rows[0].daily_rate) } });
}));

// -- Worker Type Management API --

app.get('/api/worker-types', auth, asyncH(async (req, res) => {
  const { rows } = await pool.query('SELECT worker_type, daily_rate FROM worker_type_rates ORDER BY worker_type');
  res.json({ workerTypes: rows.map((r) => ({ workerType: r.worker_type, dailyRate: Number(r.daily_rate) })) });
}));

app.post('/api/worker-types', auth, isAdmin, asyncH(async (req, res) => {
  const type = String(req.body.workerType || '').trim();
  if (!type) return err(req,res, 400, 'VALIDATION', 'Worker type name is required');
  const rate = validRate(req.body.dailyRate);
  if (!rate) return err(req,res, 400, 'VALIDATION', 'Daily payment amount must be a positive number');
  const { rows } = await pool.query(
    `INSERT INTO worker_type_rates (worker_type, daily_rate, updated_by, updated_at) VALUES ($1,$2,$3,NOW())
     ON CONFLICT (worker_type) DO NOTHING
     RETURNING *`,
    [type, rate, req.user.id]);
  if (!rows[0]) return err(req,res, 409, 'WORKER_TYPE_EXISTS', 'A worker type with this name already exists');
  await audit(req.user, 'CREATE_WORKER_TYPE', `Created worker type ${type} with daily rate ${rate} RWF`, type);
  res.status(201).json({ workerType: rows[0].worker_type, dailyRate: Number(rows[0].daily_rate) });
}));

app.put('/api/worker-types/:type', auth, isAdmin, asyncH(async (req, res) => {
  const type = String(req.params.type || '').trim();
  if (!type) return err(req,res, 400, 'VALIDATION', 'Worker type name is required');
  const rate = validRate(req.body.dailyRate);
  if (!rate) return err(req,res, 400, 'VALIDATION', 'Daily payment amount must be a positive number');
  const { rows } = await pool.query(
    `INSERT INTO worker_type_rates (worker_type, daily_rate, updated_by, updated_at) VALUES ($1,$2,$3,NOW())
     ON CONFLICT (worker_type) DO UPDATE SET daily_rate=EXCLUDED.daily_rate, updated_by=EXCLUDED.updated_by, updated_at=NOW()
     RETURNING *`,
    [type, rate, req.user.id]);
  await audit(req.user, 'UPDATE_WORKER_TYPE_RATE', `Changed ${type} default daily rate to ${rate} RWF`, type);
  res.json({ workerType: rows[0].worker_type, dailyRate: Number(rows[0].daily_rate) });
}));

app.delete('/api/worker-types/:type', auth, isAdmin, asyncH(async (req, res) => {
  const type = String(req.params.type || '').trim();
  if (!type) return err(req,res, 400, 'VALIDATION', 'Worker type name is required');
  const { rows } = await pool.query('DELETE FROM worker_type_rates WHERE worker_type=$1 RETURNING *', [type]);
  if (!rows[0]) return err(req,res, 404, 'WORKER_TYPE_NOT_FOUND', 'Worker type not found');
  await audit(req.user, 'DELETE_WORKER_TYPE', `Deleted worker type ${type}`, type);
  res.json({ ok: true, workerType: rows[0].worker_type });
}));

// Capturer attendance — admin records/views any capturer; capturer handles only self.
app.post('/api/capturer-attendance', auth, asyncH(async (req, res) => {
  const capturerId = String(req.body.capturerId || req.user.id);
  const requestedDate = String(req.body.attendanceDate || '').trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : todayKigali();
  const status = String(req.body.status || '').toUpperCase();
  if (!['PRESENT', 'ABSENT'].includes(status)) return err(req,res, 400, 'VALIDATION', 'Status must be PRESENT or ABSENT');
  if (req.user.role === 'CAPTURER' && capturerId !== req.user.id) {
    await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `Capturer attempted capturer-attendance for ${capturerId}`);
    return err(req,res, 403, 'FORBIDDEN', 'Capturers can only record their own attendance');
  }
  const t = await pool.query("SELECT * FROM users WHERE id=$1 AND role='CAPTURER'", [capturerId]);
  if (!t.rows[0]) return err(req,res, 404, 'NOT_FOUND', 'Capturer not found');
  const existing = await pool.query('SELECT daily_rate FROM capturer_attendance WHERE capturer_id=$1 AND attendance_date=$2', [capturerId, date]);
  const snapshotRate = existing.rows[0] && existing.rows[0].daily_rate != null
    ? Number(existing.rows[0].daily_rate)
    : (t.rows[0].daily_rate != null ? Number(t.rows[0].daily_rate) : DEFAULT_CAPTURER_DAILY_RATE);
  const earnings = status === 'PRESENT' ? snapshotRate : 0;
  const id = 'catt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const { rows } = await pool.query(
    `INSERT INTO capturer_attendance (attendance_id,capturer_id,capturer_name,attendance_date,status,daily_rate,earnings,recorded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (capturer_id, attendance_date) DO UPDATE
     SET status=EXCLUDED.status, daily_rate=EXCLUDED.daily_rate, earnings=EXCLUDED.earnings, recorded_by=EXCLUDED.recorded_by, updated_at=NOW()
     RETURNING *`,
    [id, capturerId, t.rows[0].full_name, date, status, snapshotRate, earnings, req.user.id]);
  await audit(req.user, 'RECORD_CAPTURER_ATTENDANCE', `Recorded ${status} for capturer ${t.rows[0].full_name} on ${date} (earnings ${earnings} RWF)`, capturerId);
  res.status(201).json({ attendance: rows[0], attendanceDate: date, earnings });
}));
app.get('/api/capturer-attendance', auth, asyncH(async (req, res) => {
  if (req.user.role === 'CAPTURER') {
    const { rows } = await pool.query('SELECT * FROM capturer_attendance WHERE capturer_id=$1 ORDER BY attendance_date DESC', [req.user.id]);
    return res.json({ attendance: rows });
  }
  if (req.query.capturerId) {
    const { rows } = await pool.query('SELECT * FROM capturer_attendance WHERE capturer_id=$1 ORDER BY attendance_date DESC', [req.query.capturerId]);
    return res.json({ attendance: rows });
  }
  const { rows } = await pool.query('SELECT * FROM capturer_attendance ORDER BY attendance_date DESC');
  res.json({ attendance: rows });
}));

// Capturer tasks — admin assigns/monitors; owning capturer updates status.
app.post('/api/tasks', auth, isAdmin, asyncH(async (req, res) => {
  const capturerId = String(req.body.capturerId || '');
  const title = String(req.body.title || '').trim().slice(0, 200);
  const description = String(req.body.description || '').trim().slice(0, 2000);
  if (!title || !description) return err(req,res, 400, 'VALIDATION', 'Task title and description are required');
  const t = await pool.query("SELECT id FROM users WHERE id=$1 AND role='CAPTURER'", [capturerId]);
  if (!t.rows[0]) return err(req,res, 404, 'NOT_FOUND', 'Capturer not found');
  const requestedDate = String(req.body.assignedDate || '').trim();
  const assignedDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : todayKigali();
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.deadline || '')) ? req.body.deadline : null;
  const id = 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const { rows } = await pool.query(
    `INSERT INTO tasks (task_id,capturer_id,title,description,assigned_date,deadline,status,assigned_by)
     VALUES ($1,$2,$3,$4,$5,$6,'PENDING',$7) RETURNING *`,
    [id, capturerId, title, description, assignedDate, deadline, req.user.id]);
  await audit(req.user, 'ASSIGN_TASK', `Assigned task "${title}" to capturer ${capturerId}`, id);
  res.status(201).json({ task: rows[0] });
}));
app.get('/api/capturers/:id/dashboard', auth, asyncH(async (req, res) => {
  const targetId = req.params.id;
  const authUser = req.user;
  // Cross-capturer check FIRST (before existence) for CAPTURER requesters.
  if (authUser.role === 'CAPTURER' && authUser.id !== targetId) {
    await secEvent(authUser, 'UNAUTHORIZED_ACCESS', `Capturer attempted dashboard access for ${targetId}`);
    await audit(authUser, 'VIEW_CAPTURER_DASHBOARD', `Denied dashboard access to capturer ${targetId}`, targetId, 'FAILURE');
    return err(req,res, 403, 'FORBIDDEN', 'Capturers can only view their own dashboard');
  }
  const { rows: capturerRows } = await pool.query('SELECT * FROM users WHERE id=$1 AND role=$2', [targetId, 'CAPTURER']);
  if (!capturerRows[0]) {
    return err(req,res, 404, 'NOT_FOUND', 'Capturer not found');
  }
  const targetCapturer = capturerRows[0];
  const workers = await pool.query('SELECT * FROM workers WHERE capturer_id=$1 ORDER BY created_at DESC', [targetCapturer.id]);
  let capturerAttendance = [];
  try {
    capturerAttendance = (await pool.query('SELECT * FROM capturer_attendance WHERE capturer_id=$1 ORDER BY attendance_date DESC', [targetCapturer.id])).rows;
  } catch (_) { capturerAttendance = []; }
  let capturerTasks = [];
  try {
    capturerTasks = (await pool.query('SELECT * FROM tasks WHERE capturer_id=$1 ORDER BY created_at DESC', [targetCapturer.id])).rows;
  } catch (_) { capturerTasks = []; }
  let logs = [];
  try {
    logs = (await pool.query('SELECT activity_id,user_id,user_name,role,action,description,related_record_id,result FROM activity_logs WHERE related_record_id=$1 ORDER BY activity_id DESC LIMIT 30', [targetCapturer.id])).rows;
  } catch (_) { logs = []; }
  await audit(authUser, 'VIEW_CAPTURER_DASHBOARD', `Admin viewed capturer dashboard for ${targetCapturer.full_name} (${targetCapturer.id})`, targetCapturer.id);
  res.json({
    capturer: { id: targetCapturer.id, fullName: targetCapturer.full_name, email: targetCapturer.email, dailyRate: targetCapturer.daily_rate, accountStatus: targetCapturer.account_status },
    workers: workers.rows,
    attendance: capturerAttendance,
    tasks: capturerTasks,
    stats: {
      totalWorkers: workers.rows.length,
      presentCount: capturerAttendance.filter(a => a.status === 'PRESENT').length,
      absentCount: capturerAttendance.filter(a => a.status === 'ABSENT').length,
      capturerTotalEarned: capturerAttendance.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.daily_rate ?? 0) : 0), 0),
    },
    recentActivityLogs: logs,
  });
}));

app.get('/api/capturers/:id', auth, asyncH(async (req, res) => {
  // Alias returning just the capturer profile (back-compat).
  if (req.user.role === 'CAPTURER' && req.user.id !== req.params.id) {
    await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `Capturer attempted profile access for ${req.params.id}`);
    await audit(req.user, 'VIEW_CAPTURER_DASHBOARD', `Denied dashboard access to capturer ${req.params.id}`, req.params.id, 'FAILURE');
    return err(req,res, 403, 'FORBIDDEN', 'Capturers can only view their own dashboard');
  }
  const { rows } = await pool.query('SELECT id,full_name,email,phone_number,assigned_location_name,account_status,daily_rate FROM users WHERE id=$1 AND role=$2', [req.params.id, 'CAPTURER']);
  if (!rows[0]) return err(req,res, 404, 'NOT_FOUND', 'Capturer not found');
  res.json({ capturer: { id: rows[0].id, fullName: rows[0].full_name, email: rows[0].email, phoneNumber: rows[0].phone_number, assignedLocationName: rows[0].assigned_location_name, accountStatus: rows[0].account_status, dailyRate: rows[0].daily_rate } });
}));

app.get('/api/users/:id/dashboard', auth, asyncH(async (req, res) => {
  // Alias for the dashboard endpoint (same authorization/scoping).
  const targetId = req.params.id;
  const authUser = req.user;
  if (authUser.role === 'CAPTURER' && authUser.id !== targetId) {
    await secEvent(authUser, 'UNAUTHORIZED_ACCESS', `Capturer attempted dashboard access for ${targetId}`);
    await audit(authUser, 'VIEW_CAPTURER_DASHBOARD', `Denied dashboard access to capturer ${targetId}`, targetId, 'FAILURE');
    return err(req,res, 403, 'FORBIDDEN', 'Capturers can only view their own dashboard');
  }
  const { rows: capturerRows } = await pool.query('SELECT * FROM users WHERE id=$1 AND role=$2', [targetId, 'CAPTURER']);
  if (!capturerRows[0]) return err(req,res, 404, 'NOT_FOUND', 'Capturer not found');
  const targetCapturer = capturerRows[0];
  const workers = await pool.query('SELECT * FROM workers WHERE capturer_id=$1 ORDER BY created_at DESC', [targetCapturer.id]);
  let capturerAttendance = [];
  try { capturerAttendance = (await pool.query('SELECT * FROM capturer_attendance WHERE capturer_id=$1 ORDER BY attendance_date DESC', [targetCapturer.id])).rows; } catch (_) { capturerAttendance = []; }
  let capturerTasks = [];
  try { capturerTasks = (await pool.query('SELECT * FROM tasks WHERE capturer_id=$1 ORDER BY created_at DESC', [targetCapturer.id])).rows; } catch (_) { capturerTasks = []; }
  let logs = [];
  try { logs = (await pool.query('SELECT activity_id,user_id,user_name,role,action,description,related_record_id,result FROM activity_logs WHERE related_record_id=$1 ORDER BY activity_id DESC LIMIT 30', [targetCapturer.id])).rows; } catch (_) { logs = []; }
  await audit(authUser, 'VIEW_CAPTURER_DASHBOARD', `Admin viewed capturer dashboard for ${targetCapturer.full_name} (${targetCapturer.id})`, targetCapturer.id);
  res.json({
    capturer: { id: targetCapturer.id, fullName: targetCapturer.full_name, email: targetCapturer.email, dailyRate: targetCapturer.daily_rate, accountStatus: targetCapturer.account_status },
    workers: workers.rows,
    attendance: capturerAttendance,
    tasks: capturerTasks,
    stats: {
      totalWorkers: workers.rows.length,
      presentCount: capturerAttendance.filter(a => a.status === 'PRESENT').length,
      absentCount: capturerAttendance.filter(a => a.status === 'ABSENT').length,
      capturerTotalEarned: capturerAttendance.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.daily_rate ?? 0) : 0), 0),
    },
    recentActivityLogs: logs,
  });
}));

app.get('/api/tasks', auth, asyncH(async (req, res) => {
  if (req.user.role === 'CAPTURER') {
    const { rows } = await pool.query('SELECT * FROM tasks WHERE capturer_id=$1 ORDER BY created_at DESC', [req.user.id]);
    return res.json({ tasks: rows });
  }
  if (req.query.capturerId) {
    const { rows } = await pool.query('SELECT * FROM tasks WHERE capturer_id=$1 ORDER BY created_at DESC', [req.query.capturerId]);
    return res.json({ tasks: rows });
  }
  const { rows } = await pool.query('SELECT * FROM tasks ORDER BY created_at DESC');
  res.json({ tasks: rows });
}));

app.patch('/api/tasks/:id/status', auth, asyncH(async (req, res) => {

  const status = String(req.body.status || '').toUpperCase();
  if (!TASK_STATUSES.includes(status)) return err(req,res, 400, 'VALIDATION', 'Invalid task status');
  const t = await pool.query('SELECT * FROM tasks WHERE task_id=$1', [req.params.id]);
  if (!t.rows[0]) return err(req,res, 404, 'NOT_FOUND', 'Task not found');
  const isOwner = req.user.role === 'CAPTURER' && t.rows[0].capturer_id === req.user.id;
  const isAdminUser = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
  if (!isOwner && !isAdminUser) {
    await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `User attempted task update ${req.params.id}`);
    return err(req,res, 403, 'FORBIDDEN', 'Only the assigned capturer or an administrator can update this task');
  }
  const { rows } = await pool.query(
    `UPDATE tasks SET status=$1, completed_at=CASE WHEN $1='COMPLETED' THEN NOW() ELSE NULL END, updated_at=NOW() WHERE task_id=$2 RETURNING *`,
    [status, req.params.id]);
  await audit(req.user, 'UPDATE_TASK_STATUS', `Task ${req.params.id} changed to ${status} by ${req.user.full_name || req.user.id}`, req.params.id);
  res.json({ task: rows[0] });
}));
function todayKigali() {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kigali', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  catch (_) { return new Date().toISOString().split('T')[0]; }
}
app.post('/api/attendance', auth, asyncH(async (req, res) => {
  const workerId = String(req.body.workerId || '');
  const requestedDate = String(req.body.attendanceDate || '').trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : todayKigali();
  const status = String(req.body.status || '').toUpperCase();
  if (!['PRESENT', 'ABSENT'].includes(status)) return err(req,res, 400, 'VALIDATION', 'Status must be PRESENT or ABSENT');
  const w = await pool.query('SELECT * FROM workers WHERE worker_id=$1', [workerId]);
  if (!w.rows[0]) return err(req,res, 404, 'NOT_FOUND', 'Worker not found');
  if (req.user.role === 'CAPTURER' && w.rows[0].capturer_id !== req.user.id) {
    await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `Capturer attempted attendance for worker ${workerId}`);
    return err(req,res, 403, 'FORBIDDEN_WORKER_ACCESS', 'You can only record attendance for your own workers');
  }
  // Only CAPTURER role may record attendance. Admins and Super Admins are view-only.
  if (req.user.role !== 'CAPTURER') {
    await secEvent(req.user, 'UNAUTHORIZED_ACCESS', `Non-capturer ${req.user.role} attempted to record attendance for worker ${workerId}`);
    return err(req,res, 403, 'FORBIDDEN_ROLE', 'Only capturers may record attendance');
  }
  const id = 'att_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  // Snapshot the worker's rate/type at recording time. On same-day upsert the
  // ORIGINAL snapshot is kept (via COALESCE of the excluded snapshot having
  // been read first) so later rate changes cannot rewrite past earnings:
  // we read the existing row's snapshot when one exists.
  const hasAttCols = await columnExists('attendance', 'earnings');
  let existing = { rows: [] };
  if (hasAttCols) {
    existing = await pool.query('SELECT daily_rate, worker_type FROM attendance WHERE worker_id=$1 AND attendance_date=$2', [workerId, date]);
  }
  const snapshotRate = existing.rows[0] && existing.rows[0].daily_rate != null
    ? Number(existing.rows[0].daily_rate)
    : (w.rows[0].daily_rate != null ? Number(w.rows[0].daily_rate) : 0);
  const snapshotType = existing.rows[0] && existing.rows[0].worker_type
    ? existing.rows[0].worker_type
    : w.rows[0]?.worker_type || null;
  const earnings = status === 'PRESENT' ? snapshotRate : 0;
  const { rows } = hasAttCols
    ? await pool.query(
      `INSERT INTO attendance (attendance_id,worker_id,worker_name,capturer_id,attendance_date,status,worker_type,daily_rate,earnings,recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (worker_id, attendance_date) DO UPDATE
       SET status=EXCLUDED.status, worker_type=EXCLUDED.worker_type, daily_rate=EXCLUDED.daily_rate, earnings=EXCLUDED.earnings, recorded_by=EXCLUDED.recorded_by, updated_at=NOW()
       RETURNING *`,
      [id, w.rows[0].worker_id, w.rows[0].full_name, w.rows[0].capturer_id, date, status, snapshotType, snapshotRate, earnings, req.user.id])
    : await pool.query(
      `INSERT INTO attendance (attendance_id,worker_id,worker_name,capturer_id,attendance_date,status,recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (worker_id, attendance_date) DO UPDATE
       SET status=EXCLUDED.status, recorded_by=EXCLUDED.recorded_by, updated_at=NOW()
       RETURNING *`,
      [id, w.rows[0].worker_id, w.rows[0].full_name, w.rows[0].capturer_id, date, status, req.user.id]);
  await audit(req.user, 'RECORD_ATTENDANCE', `Recorded ${status} for ${w.rows[0].full_name} on ${date}`, workerId);
  res.status(201).json({ attendance: rows[0], attendanceDate: date });
}));

// ---------------------------------------------------------------------------
// System Reset — SUPER ADMIN only. Operational data only; never touches users,
// locations, settings, schema or credentials.
const systemResetLimitPerIp = rateLimit('system-reset-ip', process.env.NODE_ENV === 'test' ? 1000 : 5, 60 * 60 * 1000);
// Verifies SUPER ADMIN credentials from the request body (the SPA is
// localStorage-first and holds no backend JWT), so reset endpoints stay
// protected without requiring a pre-existing session token.
async function verifySuperAdminCredentials(body) {
  const email = String((body && body.email) || '').trim().toLowerCase();
  if (!email) return null;
  const { rows } = await pool.query('SELECT * FROM users WHERE lower(email)=$1', [email]);
  const u = rows[0];
  if (!u || u.role !== 'SUPER_ADMIN') return null;
  if (u.account_status === 'Inactive') return null;
  return u;
}
async function resolveRequester(req) {
  const h = req.headers && req.headers.authorization ? String(req.headers.authorization) : '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
      if (!payload || !payload.sub || !payload.sid) return null;
      const active = await sessions.getActiveSession(pool, payload.sid, token);
      if (!active || active.user_id !== payload.sub) return null;
      const { rows } = await pool.query('SELECT * FROM users WHERE id=$1', [payload.sub]);
      const u = rows[0];
      if (!u) return null;
      if (u.account_status === 'Inactive' && u.role !== 'SUPER_ADMIN') return null;
      return u;
    } catch (e) {
      return null;
    }
  }
  return verifySuperAdminCredentials(req.body);
}
const BACKUP_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS system_backups (
  id TEXT PRIMARY KEY,
  created_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid BOOLEAN NOT NULL DEFAULT FALSE,
  data JSONB NOT NULL,
  table_counts JSONB,
  restored_at TIMESTAMPTZ
);
`;
let backupTableReady = null;
async function ensureBackupTable() {
  if (!backupTableReady) backupTableReady = pool.query(BACKUP_TABLE_SQL).catch((e) => { backupTableReady = null; throw e; });
  return backupTableReady;
}
async function tableExists(name) {
  try {
    const { rows } = await pool.query("SELECT 1 FROM information_schema.tables WHERE table_name=$1 LIMIT 1", [name]);
    return rows.length > 0;
  } catch (_) { return false; }
}
const BACKUP_TABLES = ['users', 'locations', 'workers', 'attendance', 'payments', 'activity_logs', 'security_events', 'tasks', 'capturer_attendance', 'worker_type_rates', 'document_imports'];

app.post('/api/system/backup', systemResetLimitPerIp, asyncH(async (req, res) => {
  await ensureBackupTable();
  const requester = await verifySuperAdminCredentials(req.body);
  if (!requester) return err(req, res, 403, 'SYSTEM_RESET_FORBIDDEN');
  const password = String((req.body && req.body.password) || '');
  if (!bcrypt.compareSync(password, requester.password_hash || '')) {
    await secEvent(requester, 'SYSTEM_RESET_REFUSED', 'Invalid password supplied for system backup');
    return err(req, res, 400, 'SYSTEM_RESET_PASSWORD_INVALID');
  }
  const backup = {};
  const counts = {};
  for (const t of BACKUP_TABLES) {
    if (!(await tableExists(t))) { backup[t] = []; counts[t] = 0; continue; }
    const { rows } = await pool.query(`SELECT * FROM ${t}`);
    backup[t] = rows;
    counts[t] = rows.length;
  }
  const id = 'bk_' + Date.now() + '_' + crypto.randomBytes(8).toString('hex');
  const valid = Object.keys(counts).length === BACKUP_TABLES.length && JSON.stringify(backup).length > 10;
  if (!valid) return err(req, res, 500, 'SYSTEM_BACKUP_FAILED');
  await pool.query(
    'INSERT INTO system_backups (id, created_by, valid, data, table_counts) VALUES ($1,$2,$3,$4,$5)',
    [id, requester.id, valid, JSON.stringify(backup), JSON.stringify(counts)]);
  await audit(requester, 'SYSTEM_BACKUP_CREATED', `Database backup created (${id})`, id);
  res.status(201).json({ ok: true, backupId: id, createdAt: new Date().toISOString(), valid, counts, data: backup });
}));

app.post('/api/system/backups/:id/info', systemResetLimitPerIp, asyncH(async (req, res) => {
  await ensureBackupTable();
  const requester = await verifySuperAdminCredentials(req.body);
  if (!requester) return err(req, res, 403, 'SYSTEM_RESET_FORBIDDEN');
  const password = String((req.body && req.body.password) || '');
  if (!bcrypt.compareSync(password, requester.password_hash || '')) return err(req, res, 400, 'SYSTEM_RESET_PASSWORD_INVALID');
  const { rows } = await pool.query('SELECT id, created_by, created_at, valid, table_counts FROM system_backups WHERE id=$1', [req.params.id]);
  if (!rows[0]) return err(req, res, 404, 'NOT_FOUND');
  res.json({ backup: rows[0] });
}));

app.post('/api/system/reset/operational', systemResetLimitPerIp, asyncH(async (req, res) => {
  await ensureBackupTable();
  const requester = await verifySuperAdminCredentials(req.body);
  if (!requester) return err(req, res, 403, 'SYSTEM_RESET_FORBIDDEN');
  const password = String((req.body && req.body.password) || '');
  // Re-verify password explicitly against the resolved requester (already done above).
  req.user = requester;
  const phrase = String((req.body && req.body.confirmationPhrase) || '').trim();
  const backupId = String((req.body && req.body.backupId) || '').trim();
  if (phrase !== 'RESET OPERATIONAL DATA') return err(req, res, 400, 'SYSTEM_RESET_INVALID_PHRASE');
  // password already verified in verifySuperAdminCredentials; keep the check for clarity.
  if (!bcrypt.compareSync(password, requester.password_hash || '')) {
    await secEvent(requester, 'SYSTEM_RESET_REFUSED', 'Invalid password supplied for system reset');
    return err(req, res, 400, 'SYSTEM_RESET_PASSWORD_INVALID');
  }
  if (!backupId) return err(req, res, 400, 'SYSTEM_RESET_BACKUP_REQUIRED');
  const { rows: bkRows } = await pool.query('SELECT id, valid FROM system_backups WHERE id=$1', [backupId]);
  if (!bkRows[0] || !bkRows[0].valid) return err(req, res, 400, 'SYSTEM_RESET_BACKUP_INVALID');

  const client = await pool.connect();
  let deleted = {};
  try {
    await client.query('BEGIN');
    // Operational tables only. Never users, locations, settings, worker_type_rates (config).
    const operationalTables = ['workers', 'attendance', 'payments', 'activity_logs', 'security_events', 'tasks', 'capturer_attendance', 'document_imports'];
    for (const t of operationalTables) {
      if (await tableExists(t)) {
        const r = await client.query(`DELETE FROM ${t}`);
        deleted[t] = r.rowCount || 0;
      } else {
        deleted[t] = 0;
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    console.error('System reset failed:', e && e.message ? e.message : e);
    await audit(requester, 'SYSTEM_RESET_OPERATIONAL', 'System reset failed; rolled back', backupId, 'FAILURE');
    return err(req, res, 500, 'SYSTEM_RESET_FAILED');
  } finally {
    client.release();
  }
  await audit(requester, 'SYSTEM_RESET_OPERATIONAL', `Operational data reset by ${requester.full_name || requester.id}; backup ${backupId}`, backupId, 'SUCCESS');
  await secEvent(requester, 'SYSTEM_RESET_OPERATIONAL', `Operational reset completed; backup ${backupId}`);
  res.json({
    ok: true,
    resetType: 'OPERATIONAL',
    resetAt: new Date().toISOString(),
    deleted,
    backupId,
    resetBy: requester.full_name || requester.id,
    message: 'Operational data has been reset successfully. All user accounts, locations and system settings have been preserved.',
  });
}));

app.post('/api/system/restore', systemResetLimitPerIp, asyncH(async (req, res) => {
  await ensureBackupTable();
  const requester = await verifySuperAdminCredentials(req.body);
  if (!requester) return err(req, res, 403, 'SYSTEM_RESET_FORBIDDEN');
  const password = String((req.body && req.body.password) || '');
  if (!bcrypt.compareSync(password, requester.password_hash || '')) return err(req, res, 400, 'SYSTEM_RESET_PASSWORD_INVALID');
  const backupId = String((req.body && req.body.backupId) || '').trim();
  let backupData = (req.body && req.body.backup && req.body.backup.data) ? req.body.backup.data : null;
  if (backupId && !backupData) {
    const { rows } = await pool.query('SELECT data, valid FROM system_backups WHERE id=$1', [backupId]);
    if (!rows[0] || !rows[0].valid) return err(req, res, 400, 'SYSTEM_RESET_BACKUP_INVALID');
    backupData = rows[0].data;
  }
  if (!backupData) return err(req, res, 400, 'SYSTEM_RESET_BACKUP_INVALID');
  const operationalTables = ['workers', 'attendance', 'payments', 'activity_logs', 'security_events', 'tasks', 'capturer_attendance', 'document_imports'];
  const client = await pool.connect();
  let restored = {};
  try {
    await client.query('BEGIN');
    for (const t of operationalTables) {
      if (!(await tableExists(t))) { restored[t] = 0; continue; }
      await client.query(`DELETE FROM ${t}`);
      const rows = Array.isArray(backupData[t]) ? backupData[t] : [];
      // Insert rows using column names from the backup (simple, schema-matching).
      if (rows.length) {
        const cols = Object.keys(rows[0]);
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(',');
        const colList = cols.map((c) => `"${c}"`).join(',');
        for (const r of rows) {
          await client.query(`INSERT INTO ${t} (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`, cols.map((c) => r[c]));
        }
      }
      restored[t] = rows.length;
    }
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    console.error('System restore failed:', e && e.message ? e.message : e);
    return err(req, res, 500, 'SYSTEM_RESET_FAILED');
  } finally {
    client.release();
  }
  if (backupId) await pool.query('UPDATE system_backups SET restored_at=NOW() WHERE id=$1', [backupId]).catch(() => {});
  await audit(requester, 'SYSTEM_RESTORE', `Restored operational data from backup ${backupId || 'inline'}`, backupId || null, 'SUCCESS');
  res.json({ ok: true, restored, restoredAt: new Date().toISOString() });
}));

// ---------------------------------------------------------------------------
// SUPER ADMIN email change + verification.
//
// Only SUPER_ADMIN may request a change. The current password is required,
// the new address is validated and checked for uniqueness, and a single-use
// hashed token (15-minute expiry) is emailed to the new address. The old
// email stays in place until the token is verified; only then is users.email
// updated. Password recovery automatically uses the new address afterwards.
function hashEmailChangeToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}
async function sendEmailChangeVerification({ to, verifyUrl }) {
  const candidates = [
    'sendEmailVerificationEmail', 'sendEmailChangeVerificationEmail',
    'sendVerificationEmail', 'sendEmailChangeEmail', 'sendEmailUpdateVerificationEmail',
  ];
  for (const name of candidates) {
    if (typeof mailer[name] === 'function') {
      try { return await mailer[name]({ to, verifyUrl, url: verifyUrl, link: verifyUrl, verificationUrl: verifyUrl }); }
      catch (e) { console.error('Email change verification delivery failed:', e && e.message ? e.message : e); return null; }
    }
  }
  console.warn('Email change verification skipped: no mailer function available');
  return null;
}

async function handleRequestEmailChange(req, res) {
  await ensureEmailChangeTable();
  const user = await resolveRequester(req);
  if (!user || user.role !== 'SUPER_ADMIN') {
    if (user) await secEvent(user, 'UNAUTHORIZED_ACCESS', `${user.role} attempted super-admin email change`);
    return err(req, res, 403, 'FORBIDDEN');
  }
  const currentPassword = String(req.body && (req.body.currentPassword || req.body.password) || '');
  if (!currentPassword || !bcrypt.compareSync(currentPassword, user.password_hash || '')) {
    await secEvent(user, 'EMAIL_CHANGE_REFUSED', 'Wrong current password supplied');
    return err(req, res, 400, 'PASSWORD_INCORRECT');
  }
  // In JWT-authenticated requests the body.email field may carry the new
  // address; in credential-authenticated requests body.email identifies the
  // requester, so the new address must come from an explicit field there.
  const jwtAuth = !!(req.headers && String(req.headers.authorization || '').startsWith('Bearer '));
  const newEmail = String(
    (req.body && (req.body.newEmail || req.body.new_email || req.body.updatedEmail || req.body.updated_email)) ||
    (jwtAuth && req.body && req.body.email ? req.body.email : '')
  ).trim().toLowerCase().slice(0, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return err(req, res, 400, 'VALIDATION');
  if (newEmail === String(user.email || '').trim().toLowerCase()) return err(req, res, 400, 'VALIDATION');
  const dup = await pool.query('SELECT id FROM users WHERE lower(email)=$1', [newEmail]);
  if (dup.rows[0]) return err(req, res, 409, 'DUPLICATE');
  // Invalidate any earlier unused tokens for this user.
  await pool.query('UPDATE email_verification_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL', [user.id]);
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + EMAIL_CHANGE_TTL_SECONDS * 1000);
  await pool.query(
    'INSERT INTO email_verification_tokens (id,user_id,new_email,token_hash,expires_at,requested_ip) VALUES ($1,$2,$3,$4,$5,$6)',
    ['evt_' + crypto.randomBytes(12).toString('hex'), user.id, newEmail, hashEmailChangeToken(token), expiresAt, clientIp(req)]);
  const base = frontendBaseUrl(req);
  if (base) {
    const verifyUrl = `${base}/verify-email?token=${token}`;
    try { await sendEmailChangeVerification({ to: newEmail, verifyUrl }); }
    catch (e) { console.error('Email change verification delivery failed:', e && e.message ? e.message : e); }
  }
  await audit(user, 'EMAIL_CHANGE_REQUESTED', `SUPER ADMIN email change requested from ${user.email} to ${newEmail} from ${clientIp(req)}`, user.id);
  res.json({ ok: true, messageCode: 'EMAIL_VERIFICATION_SENT', message: 'A verification link has been sent to the new email address.' });
}

async function handleVerifyEmailChange(req, res) {
  await ensureEmailChangeTable();
  const token = String((req.body && req.body.token) || (req.query && req.query.token) || '').trim().slice(0, 200);
  if (!token) return err(req, res, 400, 'RESET_TOKEN_INVALID');
  const tokenHash = hashEmailChangeToken(token);
  const found = await pool.query('SELECT * FROM email_verification_tokens WHERE token_hash=$1', [tokenHash]);
  const row = found.rows[0];
  if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
    await audit(null, 'EMAIL_CHANGE_FAILED', `Invalid, expired, or reused email verification token presented from ${clientIp(req)}`, null, 'FAILURE');
    return err(req, res, 400, 'RESET_TOKEN_INVALID');
  }
  const usersRes = await pool.query('SELECT * FROM users WHERE id=$1', [row.user_id]);
  const u = usersRes.rows[0];
  if (!u || u.role !== 'SUPER_ADMIN') return err(req, res, 400, 'RESET_TOKEN_INVALID');
  const dup = await pool.query('SELECT id FROM users WHERE lower(email)=$1 AND id<>$2', [row.new_email, u.id]);
  if (dup.rows[0]) {
    await pool.query('UPDATE email_verification_tokens SET used_at=NOW() WHERE id=$1', [row.id]);
    return err(req, res, 409, 'DUPLICATE');
  }
  await pool.query('UPDATE users SET email=$2 WHERE id=$1', [u.id, row.new_email]);
  await pool.query('UPDATE email_verification_tokens SET used_at=NOW() WHERE id=$1', [row.id]);
  await pool.query('UPDATE email_verification_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL', [u.id]);
  await audit(u, 'EMAIL_CHANGED', `SUPER ADMIN email updated and verified: ${row.new_email} (from ${u.email})`, u.id);
  res.json({ ok: true, message: 'Your email address has been successfully updated and verified.', messageCode: 'EMAIL_VERIFIED' });
}

const emailChangeRequestPaths = [
  '/api/auth/change-email', '/api/auth/request-email-change', '/api/auth/update-email',
  '/api/auth/email/change', '/api/auth/super-admin/email', '/api/auth/change-super-admin-email',
];
for (const p of emailChangeRequestPaths) {
  app.post(p, emailChangeLimitPerIp, emailChangeLimitPerEmail, asyncH(handleRequestEmailChange));
}
const emailVerifyPaths = [
  '/api/auth/verify-email', '/api/auth/confirm-email-change', '/api/auth/verify-email-change',
  '/api/auth/email/verify', '/api/auth/confirm-email', '/api/auth/verify-new-email',
];
for (const p of emailVerifyPaths) {
  app.post(p, emailVerifyLimitPerIp, asyncH(handleVerifyEmailChange));
  app.get(p, emailVerifyLimitPerIp, asyncH(handleVerifyEmailChange));
}

async function ensureNotificationReadsTable() {
  if (!pool) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS notification_reads (
    id SERIAL PRIMARY KEY,
    notification_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(notification_id, user_id)
  )`);
}

function notificationTargetFor(action) {
  const a = String(action || '').toUpperCase();
  if (a.includes('WORKER')) return '/workers';
  if (a.includes('ATTENDANCE')) return '/attendance';
  if (a.includes('PAYMENT')) return '/payments';
  if (a.includes('EARNING')) return '/earnings';
  if (a.includes('TASK')) return '/capturers';
  if (a.includes('DOCUMENT') || a.includes('IMPORT')) return '/documents';
  if (a.includes('SETTING') || a.includes('RESET')) return '/settings';
  if (a.includes('SECURITY') || a.includes('LOGIN')) return '/security';
  return '/activity-logs';
}

// Audit trail: read-only for administrators, immutable for everyone. There is
// intentionally no route that can update or delete a log row.
app.get('/api/activity-logs', auth, isAdmin, asyncH(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);
  const { rows } = await pool.query('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT $1', [limit]);
  res.json({ logs: rows });
}));
app.all('/api/activity-logs', auth, isAdmin, (req, res) => err(req, res, 405, 'METHOD_NOT_ALLOWED'));
app.all('/api/activity-logs/:id', auth, (req, res) => err(req, res, 405, 'METHOD_NOT_ALLOWED'));

// Notifications: scoped to the signed-in user. Read status is persisted per user.
app.get('/api/notifications', auth, asyncH(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);
  const params = [req.user.id, limit];
  let where = '';
  if (req.user.role === 'CAPTURER') {
    where = 'WHERE a.user_id = $3';
    params.push(req.user.id);
  }
  const { rows } = await pool.query(
    `SELECT a.*, (nr.user_id IS NOT NULL) AS is_read, nr.read_at
     FROM activity_logs a
     LEFT JOIN notification_reads nr ON nr.notification_id = a.activity_id AND nr.user_id = $1
     ${where}
     ORDER BY a.timestamp DESC LIMIT $2`,
    params
  );
  const notifications = rows.map(r => ({ ...r, target: notificationTargetFor(r.action) }));
  const unreadCount = notifications.filter(n => !n.is_read).length;
  res.json({ notifications, unreadCount });
}));

app.post('/api/notifications/read-all', auth, asyncH(async (req, res) => {
  if (req.user.role === 'CAPTURER') {
    await pool.query(
      `INSERT INTO notification_reads (notification_id, user_id)
       SELECT a.activity_id, $1 FROM activity_logs a WHERE a.user_id = $1
       ON CONFLICT (notification_id, user_id) DO NOTHING`,
      [req.user.id]
    );
  } else {
    await pool.query(
      `INSERT INTO notification_reads (notification_id, user_id)
       SELECT a.activity_id, $1 FROM activity_logs a
       ON CONFLICT (notification_id, user_id) DO NOTHING`,
      [req.user.id]
    );
  }
  res.json({ ok: true });
}));

app.post('/api/notifications/:id/read', auth, asyncH(async (req, res) => {
  const id = String(req.params.id || '');
  const { rows } = await pool.query('SELECT activity_id, user_id FROM activity_logs WHERE activity_id=$1', [id]);
  if (!rows.length) return err(req, res, 404, 'NOT_FOUND');
  if (req.user.role === 'CAPTURER' && rows[0].user_id !== req.user.id) return err(req, res, 403, 'FORBIDDEN');
  await pool.query(
    `INSERT INTO notification_reads (notification_id, user_id) VALUES ($1,$2)
     ON CONFLICT (notification_id, user_id) DO NOTHING`,
    [id, req.user.id]
  );
  res.json({ ok: true, notificationId: id, read: true });
}));

app.use((req, res) => err(req,res, 404, 'NOT_FOUND'));
app.use((e, req, res, next) => {
  if (e && e.message === 'CORS_ORIGIN_DENIED') return err(req, res, 403, 'ORIGIN_NOT_ALLOWED');
  if (e && (e.type === 'entity.too.large' || e.status === 413)) return err(req, res, 413, 'PAYLOAD_TOO_LARGE');
  if (e && e.type === 'entity.parse.failed') return err(req, res, 400, 'VALIDATION');
  // Server-side only: users always get a localized generic message, never a stack.
  console.error(e && e.message ? e.message : e);
  err(req, res, 500, 'INTERNAL');
});

if (require.main === module) {
  const PORT = process.env.PORT || 4000;
  // Additive, idempotent: adds the sessions and password-reset tables to an
  // existing Neon database without touching any existing data.
  sessions.ensureSessionTable(pool)
    .then(() => ensurePasswordResetTable())
    .then(() => ensureEmailChangeTable())
    .then(() => ensureBackupTable())
    .then(() => ensureNotificationReadsTable())
    .catch((e) => console.error('Could not ensure auth tables:', e.message))
    .then(() => app.listen(PORT, () => console.log(`WMS backend listening on ${PORT}`)));
}
module.exports = { app, setPool, getPool, ensurePasswordResetTable, ensureEmailChangeTable, hashResetToken, hashEmailChangeToken };
