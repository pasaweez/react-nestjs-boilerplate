DROP TABLE IF EXISTS watch_areas;
DROP TABLE IF EXISTS quakes;
DROP TABLE IF EXISTS users;
CREATE TABLE users (id int PRIMARY KEY, email text UNIQUE NOT NULL, password text NOT NULL);
CREATE TABLE quakes (id text PRIMARY KEY, mag double precision NOT NULL, place text NOT NULL, time timestamptz NOT NULL, lat double precision NOT NULL, lon double precision NOT NULL);
CREATE INDEX quakes_time_idx ON quakes (time DESC);
CREATE TABLE watch_areas (id serial PRIMARY KEY, user_id int NOT NULL REFERENCES users(id), name text NOT NULL, lat double precision NOT NULL, lon double precision NOT NULL, radius_km double precision NOT NULL, min_magnitude double precision NOT NULL);
CREATE INDEX watch_areas_user_idx ON watch_areas (user_id, id);
