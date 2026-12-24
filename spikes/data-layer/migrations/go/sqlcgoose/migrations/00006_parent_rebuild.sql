-- +goose NO TRANSACTION
-- +goose Up
PRAGMA foreign_keys = OFF;
CREATE TABLE watch_areas_new (id TEXT NOT NULL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id), label TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, radius_km REAL NOT NULL DEFAULT 50);
INSERT INTO watch_areas_new (id, user_id, label, lat, lon, radius_km) SELECT id, user_id, label, lat, lon, radius_km FROM watch_areas;
DROP TABLE watch_areas;
ALTER TABLE watch_areas_new RENAME TO watch_areas;
CREATE INDEX watch_areas_user_id ON watch_areas (user_id);
PRAGMA foreign_keys = ON;

-- +goose Down
SELECT 1;
