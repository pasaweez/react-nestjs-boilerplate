-- +goose Up
-- create "alerts" table
CREATE TABLE `alerts` (`id` text NOT NULL, `quake_id` text NOT NULL, `sent_at` datetime NOT NULL, `area_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `alerts_watch_areas_alerts` FOREIGN KEY (`area_id`) REFERENCES `watch_areas` (`id`) ON DELETE NO ACTION);
-- create index "alert_area_id" to table: "alerts"
CREATE INDEX `alert_area_id` ON `alerts` (`area_id`);
-- create "quakes" table
CREATE TABLE `quakes` (`id` text NOT NULL, `mag` real NOT NULL, `place` text NOT NULL, `time` datetime NOT NULL, `lat` real NOT NULL, `lon` real NOT NULL, PRIMARY KEY (`id`));
-- create index "quake_time" to table: "quakes"
CREATE INDEX `quake_time` ON `quakes` (`time`);
-- create index "quake_mag" to table: "quakes"
CREATE INDEX `quake_mag` ON `quakes` (`mag`);
-- create "users" table
CREATE TABLE `users` (`id` text NOT NULL, `email` text NOT NULL, `created_at` datetime NOT NULL, PRIMARY KEY (`id`));
-- create index "users_email_key" to table: "users"
CREATE UNIQUE INDEX `users_email_key` ON `users` (`email`);
-- create "watch_areas" table
CREATE TABLE `watch_areas` (`id` text NOT NULL, `name` text NOT NULL, `lat` real NOT NULL, `lon` real NOT NULL, `radius_km` real NOT NULL, `min_magnitude` real NOT NULL, `user_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `watch_areas_users_areas` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE NO ACTION);
-- create index "watcharea_user_id" to table: "watch_areas"
CREATE INDEX `watcharea_user_id` ON `watch_areas` (`user_id`);

-- +goose Down
-- reverse: create index "watcharea_user_id" to table: "watch_areas"
DROP INDEX `watcharea_user_id`;
-- reverse: create "watch_areas" table
DROP TABLE `watch_areas`;
-- reverse: create index "users_email_key" to table: "users"
DROP INDEX `users_email_key`;
-- reverse: create "users" table
DROP TABLE `users`;
-- reverse: create index "quake_mag" to table: "quakes"
DROP INDEX `quake_mag`;
-- reverse: create index "quake_time" to table: "quakes"
DROP INDEX `quake_time`;
-- reverse: create "quakes" table
DROP TABLE `quakes`;
-- reverse: create index "alert_area_id" to table: "alerts"
DROP INDEX `alert_area_id`;
-- reverse: create "alerts" table
DROP TABLE `alerts`;
