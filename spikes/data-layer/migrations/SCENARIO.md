# Migration scenario (same for every candidate)

Baseline = data-layer spike schema, SQLite (names snake_case in the DB):
- users(id PK text, email text UNIQUE NOT NULL, created_at datetime NOT NULL)
- watch_areas(id PK, user_id FK->users NOT NULL [index watch_areas_user_id], name NOT NULL, lat, lon, radius_km, min_magnitude all NOT NULL)
- quakes(id PK (USGS string), mag, place, time, lat, lon NOT NULL; indexes on time and mag)
- alerts(id PK, area_id FK->watch_areas NOT NULL, quake_id NOT NULL (plain text, no FK, as in the spike), sent_at datetime NOT NULL)

Steps (each applied as a separate migration):
1. initial: create everything, apply on an empty file; Mongo: collections + indexes (unique users.email, watch_areas.user_id, quakes.time, quakes.mag).
2. add nullable quakes.depth_km (real).
3. rename watch_areas.name -> label, keep data.
4. alerts.sent_at: NOT NULL DEFAULT (now) (SQLite cannot ALTER a default: needs a table rebuild). Afterwards insert one alerts row without sent_at to prove the default.
5. drop watch_areas.min_magnitude (parent table of alerts: tests that the rebuild does not lose child rows).
6. roll back step 5 (down migration), if the tool has one.
7. rerun the migrator (must be a no-op), and run the whole chain on a file seeded with 1,000 rows per table after step 1.
After every step: `sqlcheck.py report` = counts, PRAGMA foreign_key_check, FKs, indexes, checksum of surviving columns, schema_version and hash of sqlite_master.
