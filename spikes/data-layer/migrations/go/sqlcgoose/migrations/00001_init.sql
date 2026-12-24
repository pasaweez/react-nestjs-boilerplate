-- +goose Up
CREATE TABLE users (id TEXT NOT NULL PRIMARY KEY, email TEXT NOT NULL, created_at DATETIME NOT NULL);
CREATE UNIQUE INDEX users_email_unique ON users (email);
CREATE TABLE watch_areas (id TEXT NOT NULL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id), name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, radius_km REAL NOT NULL, min_magnitude REAL NOT NULL);
CREATE INDEX watch_areas_user_id ON watch_areas (user_id);
CREATE TABLE quakes (id TEXT NOT NULL PRIMARY KEY, mag REAL NOT NULL, place TEXT NOT NULL, time DATETIME NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL);
CREATE INDEX quakes_time_index ON quakes (time);
CREATE INDEX quakes_mag_index ON quakes (mag);
CREATE TABLE alerts (id TEXT NOT NULL PRIMARY KEY, area_id TEXT NOT NULL REFERENCES watch_areas (id), quake_id TEXT NOT NULL, sent_at DATETIME NOT NULL);
CREATE INDEX alerts_area_id_index ON alerts (area_id);

-- +goose Down
DROP TABLE alerts; DROP TABLE quakes; DROP TABLE watch_areas; DROP TABLE users;
