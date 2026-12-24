PRAGMA foreign_keys = OFF; --bun:split
CREATE TABLE alerts_new (id TEXT NOT NULL PRIMARY KEY, area_id TEXT NOT NULL REFERENCES watch_areas (id), quake_id TEXT NOT NULL, sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP); --bun:split
INSERT INTO alerts_new (id, area_id, quake_id, sent_at) SELECT id, area_id, quake_id, sent_at FROM alerts; --bun:split
DROP TABLE alerts; --bun:split
ALTER TABLE alerts_new RENAME TO alerts; --bun:split
CREATE INDEX alerts_area_id_index ON alerts (area_id); --bun:split
PRAGMA foreign_keys = ON;
