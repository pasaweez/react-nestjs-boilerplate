-- +goose Up
ALTER TABLE watch_areas DROP COLUMN min_magnitude;

-- +goose Down
ALTER TABLE watch_areas ADD COLUMN min_magnitude REAL NOT NULL DEFAULT 4.5;
