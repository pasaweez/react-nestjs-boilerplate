-- +goose Up
-- add column "depth_km" to table: "quakes"
ALTER TABLE `quakes` ADD COLUMN `depth_km` real NULL;

-- +goose Down
-- reverse: add column "depth_km" to table: "quakes"
ALTER TABLE `quakes` DROP COLUMN `depth_km`;
