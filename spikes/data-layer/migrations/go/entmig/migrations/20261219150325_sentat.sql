-- +goose Up
-- disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- create "new_alerts" table
CREATE TABLE `new_alerts` (`id` text NOT NULL, `quake_id` text NOT NULL, `sent_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), `area_id` text NOT NULL, PRIMARY KEY (`id`), CONSTRAINT `alerts_watch_areas_alerts` FOREIGN KEY (`area_id`) REFERENCES `watch_areas` (`id`) ON DELETE NO ACTION);
-- copy rows from old table "alerts" to new temporary table "new_alerts"
INSERT INTO `new_alerts` (`id`, `quake_id`, `sent_at`, `area_id`) SELECT `id`, `quake_id`, IFNULL(`sent_at`, (CURRENT_TIMESTAMP)) AS `sent_at`, `area_id` FROM `alerts`;
-- drop "alerts" table after copying rows
DROP TABLE `alerts`;
-- rename temporary table "new_alerts" to "alerts"
ALTER TABLE `new_alerts` RENAME TO `alerts`;
-- create index "alert_area_id" to table: "alerts"
CREATE INDEX `alert_area_id` ON `alerts` (`area_id`);
-- enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;

-- +goose Down
-- reverse: create index "alert_area_id" to table: "alerts"
DROP INDEX `alert_area_id`;
-- reverse: create "new_alerts" table
DROP TABLE `new_alerts`;
