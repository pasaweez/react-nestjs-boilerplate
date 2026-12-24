-- +goose NO TRANSACTION
-- +goose Up
-- disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- create "new_watch_areas" table
CREATE TABLE `new_watch_areas` (`id` text NOT NULL, `label` text NOT NULL, `lat` real NOT NULL, `lon` real NOT NULL, `radius_km` real NOT NULL DEFAULT (50), `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `watch_areas_users_areas` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE NO ACTION);
-- copy rows from old table "watch_areas" to new temporary table "new_watch_areas"
INSERT INTO `new_watch_areas` (`id`, `label`, `lat`, `lon`, `radius_km`, `user_id`) SELECT `id`, `label`, `lat`, `lon`, IFNULL(`radius_km`, (50)) AS `radius_km`, `user_id` FROM `watch_areas`;
-- drop "watch_areas" table after copying rows
DROP TABLE `watch_areas`;
-- rename temporary table "new_watch_areas" to "watch_areas"
ALTER TABLE `new_watch_areas` RENAME TO `watch_areas`;
-- create index "watcharea_user_id" to table: "watch_areas"
CREATE INDEX `watcharea_user_id` ON `watch_areas` (`user_id`);
-- enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;

-- +goose Down
-- reverse: create index "watcharea_user_id" to table: "watch_areas"
DROP INDEX `watcharea_user_id`;
-- reverse: create "new_watch_areas" table
DROP TABLE `new_watch_areas`;
