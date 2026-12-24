CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL UNIQUE, created_at integer NOT NULL);
CREATE TABLE watch_areas (id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), name text NOT NULL, lat real NOT NULL, lon real NOT NULL, radius_km real NOT NULL, min_magnitude real NOT NULL);
CREATE INDEX watch_areas_user_id ON watch_areas(user_id);
CREATE TABLE quakes (id text PRIMARY KEY, mag real NOT NULL, place text NOT NULL, time integer NOT NULL, lat real NOT NULL, lon real NOT NULL);
CREATE INDEX quakes_time ON quakes(time);
CREATE INDEX quakes_mag ON quakes(mag);
CREATE TABLE alerts (id text PRIMARY KEY, area_id text NOT NULL REFERENCES watch_areas(id), quake_id text NOT NULL REFERENCES quakes(id), sent_at integer NOT NULL);
CREATE INDEX alerts_area_id ON alerts(area_id);
