// Server-side, revocable sessions (Neon PostgreSQL).
//
// A JWT only proves "this token was issued"; it cannot be withdrawn. The
// session row is the source of truth: every authenticated request must match an
// active, unexpired session that has not been revoked. Logging out, changing a
// password, or refreshing the browser (which ends the session by design)
// revokes the row, so the token stops working immediately even if someone kept
// a copy of it.
const crypto = require('crypto');

const TABLE_SQL = `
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
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_hash ON sessions(token_hash);
`;

function newSessionId() {
  return 'sess_' + crypto.randomBytes(18).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

// Additive, idempotent: existing Neon databases get the table on next boot
// without touching users/workers/attendance/payments data.
async function ensureSessionTable(pool) {
  await pool.query(TABLE_SQL);
}

async function createSession(pool, { id, userId, token, ip, userAgent, ttlSeconds = 8 * 3600 }) {
  if (!id) id = newSessionId();
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  await pool.query(
    `INSERT INTO sessions (id,user_id,token_hash,ip_address,user_agent,expires_at)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, userId, hashToken(token), ip || null, (userAgent || '').slice(0, 300), expiresAt]
  );
  return { id, expiresAt };
}

// Returns the session row when it is still usable, otherwise null.
async function getActiveSession(pool, sid, token) {
  const { rows } = await pool.query('SELECT * FROM sessions WHERE id=$1', [sid]);
  const s = rows[0];
  if (!s) return null;
  if (s.revoked_at) return null;
  if (new Date(s.expires_at).getTime() <= Date.now()) return null;
  if (s.token_hash !== hashToken(token)) return null;
  return s;
}

async function touchSession(pool, sid) {
  await pool.query('UPDATE sessions SET last_seen=NOW() WHERE id=$1', [sid]).catch(() => {});
}

async function revokeSession(pool, sid, reason = 'LOGOUT') {
  if (!sid) return 0;
  const { rowCount } = await pool.query(
    'UPDATE sessions SET revoked_at=NOW(), revoked_reason=$2 WHERE id=$1 AND revoked_at IS NULL',
    [sid, reason]
  );
  return rowCount || 0;
}

async function revokeAllSessions(pool, userId, reason = 'PASSWORD_CHANGED', exceptSid = null) {
  if (exceptSid) {
    await pool.query(
      'UPDATE sessions SET revoked_at=NOW(), revoked_reason=$2 WHERE user_id=$1 AND id<>$3 AND revoked_at IS NULL',
      [userId, reason, exceptSid]
    );
    return;
  }
  await pool.query(
    'UPDATE sessions SET revoked_at=NOW(), revoked_reason=$2 WHERE user_id=$1 AND revoked_at IS NULL',
    [userId, reason]
  );
}

module.exports = {
  TABLE_SQL,
  newSessionId,
  hashToken,
  ensureSessionTable,
  createSession,
  getActiveSession,
  touchSession,
  revokeSession,
  revokeAllSessions,
};
