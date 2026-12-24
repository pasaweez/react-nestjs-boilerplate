-- +goose NO TRANSACTION
-- +goose Up
PRAGMA foreign_keys = OFF;
CREATE TABLE alerts_new (id TEXT NOT NULL PRIMARY KEY, area_id TEXT NOT NULL REFERENCES watch_areas (id), quake_id TEXT NOT NULL, sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT INTO alerts_new (id, area_id, quake_id, sent_at) SELECT id, area_id, quake_id, sent_at FROM alerts;
DROP TABLE alerts;
ALTER TABLE alerts_new RENAME TO alerts;
CREATE INDEX alerts_area_id_index ON alerts (area_id);
PRAGMA foreign_keys = ON;

-- +goose Down
PRAGMA foreign_keys = OFF;
CREATE TABLE alerts_new (id TEXT NOT NULL PRIMARY KEY, area_id TEXT NOT NULL REFERENCES watch_areas (id), quake_id TEXT NOT NULL, sent_at DATETIME NOT NULL);
INSERT INTO alerts_new (id, area_id, quake_id, sent_at) SELECT id, area_id, quake_id, sent_at FROM alerts;
DROP TABLE alerts;
ALTER TABLE alerts_new RENAME TO alerts;
CREATE INDEX alerts_area_id_index ON alerts (area_id);
PRAGMA foreign_keys = ON;
