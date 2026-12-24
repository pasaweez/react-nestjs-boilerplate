-- +goose Up
ALTER TABLE `watch_areas` RENAME COLUMN `name` TO `label`;

-- +goose Down
ALTER TABLE `watch_areas` RENAME COLUMN `label` TO `name`;
