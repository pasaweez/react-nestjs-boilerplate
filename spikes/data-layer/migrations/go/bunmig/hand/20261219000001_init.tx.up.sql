CREATE TABLE users (id TEXT NOT NULL PRIMARY KEY, email TEXT NOT NULL, created_at DATETIME NOT NULL); --bun:split
CREATE UNIQUE INDEX users_email_unique ON users (email); --bun:split
CREATE TABLE watch_areas (id TEXT NOT NULL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id), name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, radius_km REAL NOT NULL, min_magnitude REAL NOT NULL); --bun:split
CREATE INDEX watch_areas_user_id ON watch_areas (user_id); --bun:split
CREATE TABLE quakes (id TEXT NOT NULL PRIMARY KEY, mag REAL NOT NULL, place TEXT NOT NULL, time DATETIME NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL); --bun:split
CREATE INDEX quakes_time_index ON quakes (time); --bun:split
CREATE INDEX quakes_mag_index ON quakes (mag); --bun:split
CREATE TABLE alerts (id TEXT NOT NULL PRIMARY KEY, area_id TEXT NOT NULL REFERENCES watch_areas (id), quake_id TEXT NOT NULL, sent_at DATETIME NOT NULL); --bun:split
CREATE INDEX alerts_area_id_index ON alerts (area_id);
