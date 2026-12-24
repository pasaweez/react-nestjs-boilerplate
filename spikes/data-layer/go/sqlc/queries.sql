-- One query file for both engines (named parameters via sqlc.arg work on postgresql and sqlite).

-- name: CreateUser :exec
INSERT INTO users (id, email, created_at) VALUES (sqlc.arg(id), sqlc.arg(email), sqlc.arg(created_at));

-- name: GetUser :one
SELECT id, email, created_at FROM users WHERE id = sqlc.arg(id);

-- name: CreateArea :exec
INSERT INTO watch_areas (id, user_id, name, lat, lon, radius_km, min_magnitude)
VALUES (sqlc.arg(id), sqlc.arg(user_id), sqlc.arg(name), sqlc.arg(lat), sqlc.arg(lon), sqlc.arg(radius_km), sqlc.arg(min_magnitude));

-- name: ListAreasByUser :many
SELECT id, user_id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = sqlc.arg(user_id) LIMIT sqlc.arg(lim);

-- name: InsertQuake :exec
INSERT INTO quakes (id, mag, place, time, lat, lon) VALUES (sqlc.arg(id), sqlc.arg(mag), sqlc.arg(place), sqlc.arg(time), sqlc.arg(lat), sqlc.arg(lon));

-- name: UpsertQuake :exec
INSERT INTO quakes (id, mag, place, time, lat, lon) VALUES (sqlc.arg(id), sqlc.arg(mag), sqlc.arg(place), sqlc.arg(time), sqlc.arg(lat), sqlc.arg(lon))
ON CONFLICT (id) DO UPDATE SET mag = excluded.mag, place = excluded.place, time = excluded.time, lat = excluded.lat, lon = excluded.lon;

-- name: ListRecentQuakes :many
SELECT id, mag, place, time, lat, lon FROM quakes WHERE time >= sqlc.arg(since) AND mag >= sqlc.arg(min_mag) ORDER BY time DESC LIMIT sqlc.arg(lim);

-- name: CreateAlert :exec
INSERT INTO alerts (id, area_id, quake_id, sent_at) VALUES (sqlc.arg(id), sqlc.arg(area_id), sqlc.arg(quake_id), sqlc.arg(sent_at));

-- name: ListAlertsByArea :many
SELECT id, area_id, quake_id, sent_at FROM alerts WHERE area_id = sqlc.arg(area_id);
