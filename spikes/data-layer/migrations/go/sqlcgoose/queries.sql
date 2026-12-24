-- name: GetWatchArea :one
SELECT * FROM watch_areas WHERE id = ?;
-- name: ListRecentQuakes :many
SELECT * FROM quakes WHERE time >= ? AND mag >= ? ORDER BY time DESC LIMIT ?;
-- name: ListAlerts :many
SELECT * FROM alerts WHERE area_id = ?;
