# WMS Backend (Neon PostgreSQL)

## Install
```bash
cd BACKEND
npm install
```

## Run
```bash
cp .env.example .env
# edit .env with DATABASE_URL and JWT_SECRET (JWT_SECRET is required in production)
npm start
```

Backend runs on http://localhost:4000
Health check: GET /api/health

## Auth
- `POST /api/auth/login` — `{email, password}` → `{token, user, session}` (bcrypt verify,
  JWT 8h bound to a server-side session row)
- `GET /api/auth/me` — current user (fresh-loaded from DB per request)
- `POST /api/auth/logout` — revokes the current session
- `POST /api/auth/session/terminate` — same revocation, used by the SPA when the
  browser is refreshed (the session must not survive a reload)
- `POST /api/auth/change-password` — `{currentPassword, newPassword}`; verifies the
  current password, re-hashes and revokes **every** session of that user
- Every request re-loads the user from the DB; inactive accounts are rejected (403).
- A token is only accepted while its `sessions` row is unrevoked and unexpired, so
  logout / password change / refresh invalidate it immediately (a copied token
  cannot be replayed). New session id on every login.

## Security controls
- bcrypt password hashes (cost 10), never returned by any endpoint.
- Login rate limited to 8 attempts per email+IP/min and 60 per IP/min (429);
  writes are throttled to 120 per IP/min. Failed logins are audited.
- Role always read from the database row, never from the token or request body;
  `role`, `uid`, `account_status` injection through `PATCH /api/users/:id` is ignored
  for non-admins and never escalates privileges.
- Security headers on every response (`nosniff`, `DENY`, `no-referrer`, CSP
  `default-src 'none'`, `no-store`, HSTS in production), `x-powered-by` disabled.
- CORS allowlist from `FRONTEND_ORIGIN` (comma-separated). Unknown origins get 403
  `ORIGIN_NOT_ALLOWED`; wildcard CORS is never used.
- JSON body limit 50 kB; malformed JSON → 400, oversized body → 413, never a stack trace.
- Audit logs are admin-readable and immutable (mutating methods → 405).
- Additive `sessions` migration: `DATABASE/migrations/004_sessions.sql` (also created
  automatically on boot, never drops or alters existing data).

## Locations (capturer assignment)
- `GET /api/locations` — SUPER_ADMIN/ADMIN only
- `POST /api/locations` — SUPER_ADMIN/ADMIN only; duplicate name → 409 `LOCATION_EXISTS`
- `DELETE /api/locations/:id` — 409 `LOCATION_IN_USE` if any user/worker references it
- `PATCH /api/users/:id/location` — SUPER_ADMIN/ADMIN only; capturers get 403 even for
  themselves. Changes are written to `activity_logs` (`ASSIGN_LOCATION`).

## Users
- `POST /api/users` — SUPER_ADMIN/ADMIN only. CAPTURER requires an existing active
  `assignedLocationId` (else 400 `LOCATION_REQUIRED` / `LOCATION_NOT_FOUND`).
  `confirmPassword` mismatch → 400. Duplicate email/National ID → 409.
- `PATCH /api/users/:id` — self or admin; any location field from a non-admin → 403.

## Workers & attendance (capturer-private)
Access is scoped by `capturer_id` only — sharing a location grants nothing.
- `POST /api/workers` — capturers are forced to themselves; stamping
  `location_id/location_name` from the capturer's assignment. Foreign `capturerId` → 403.
- `GET /api/workers`, `GET /api/workers/:id` — capturers see only their own; other
  capturer's worker → 403 `FORBIDDEN_WORKER_ACCESS` + security event.
- `POST /api/attendance` — same owner check; upsert on `(worker_id, attendance_date)`.

Errors use `{error:{code,message}}`. All queries are parameterized.

## Tests
```bash
cd BACKEND
npm test
```
Runs `node --test test/location-api.test.js` against in-memory pg-mem
(production schema attempted first, test-only harness DDL as fallback).
No live Neon needed for tests.

## Session behaviour in the web app
The SPA never persists the signed-in user: a reload, a new tab or a back
navigation always lands on `/login`, and refreshing intentionally ends the
session. Protected routes redirect anonymous visitors to `/login` and remember
the requested page; role-restricted routes fall back to the user's own dashboard.

## Note on frontend wiring
The current FRONTEND is localStorage-first (offline-capable) and does **not** call
this API yet; the API is the security backstop and becomes authoritative when the
frontend is wired to it. Frontend demo accounts use email-only login in the browser;
the JWT login above is the backend-authenticated path.
