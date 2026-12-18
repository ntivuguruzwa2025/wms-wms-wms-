  capturer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registered_by TEXT NOT NULL REFERENCES users(id),
  worker_id TEXT NOT NULL REFERENCES workers(worker_id) ON DELETE CASCADE,
  capturer_id TEXT NOT NULL REFERENCES users(id),
  recorded_by TEXT NOT NULL REFERENCES users(id),
  worker_id TEXT NOT NULL REFERENCES workers(worker_id) ON DELETE CASCADE,
  capturer_id TEXT NOT NULL REFERENCES users(id),
  recorded_by TEXT REFERENCES users(id),
  user_id TEXT REFERENCES users(id),
  user_id TEXT REFERENCES users(id),
-- Migration 002: capturer locations
users.assigned_location_id -> locations.id (FK fk_users_assigned_location)
workers.location_id -> locations.id (FK fk_workers_location)
locations.created_by -> users.id (via API audit; nullable, no FK cycle in fresh schema beyond users->locations)
Locations: UNIQUE(name_lower) prevents duplicate location names (case/space-insensitive).
Indexes: idx_users_location, idx_workers_location, idx_locations_active.
Invariant: worker access is scoped by workers.capturer_id (private), NEVER by location.
