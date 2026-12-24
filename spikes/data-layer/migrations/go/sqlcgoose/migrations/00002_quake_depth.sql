-- +goose Up
ALTER TABLE quakes ADD COLUMN depth_km REAL;

-- +goose Down
ALTER TABLE quakes DROP COLUMN depth_km;
