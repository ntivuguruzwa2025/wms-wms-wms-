# WMS Database (Neon PostgreSQL)

## Setup
1. Create a Neon project and database.
2. Set `DATABASE_URL` in `BACKEND/.env`.
3. Run schema:
   ```bash
   psql "$DATABASE_URL" -f DATABASE/schema.sql
   ```
4. (Optional) Seed demo data:
   ```bash
   psql "$DATABASE_URL" -f DATABASE/seed.sql
   ```

## Files
- `schema.sql` — full schema
- `tables.sql` — table definitions
- `relationships.sql` — foreign key relationships
- `seed.sql` — demo data
- `migrations/` — migration scripts
- `backups/` — backup dumps

## Backup
```bash
pg_dump "$DATABASE_URL" > DATABASE/backups/wms_backup.sql
```

## Capturer locations (migration 002)
- Fresh databases: run `schema.sql` (includes `locations` + location FKs), then `seed.sql`.
- Existing databases: run `migrations/002_capturer_locations.sql` first, then `seed.sql`.
  Migration 002 is additive/idempotent and never deletes users, workers, or attendance.
  It backfills `locations` from legacy `users.assigned_location` text and snapshots
  `workers.location_id/location_name` from each worker's capturer.
- Seed demo password for all accounts: `demo123` (stored as bcrypt hash).
- Invariant: worker access is scoped by `workers.capturer_id` only. Sharing a
  location never grants access to another capturer's workers.
