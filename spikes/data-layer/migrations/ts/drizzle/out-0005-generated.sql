PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_watch_areas` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`label` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`radius_km` real DEFAULT 50 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_watch_areas`("id", "user_id", "label", "lat", "lon", "radius_km") SELECT "id", "user_id", "label", "lat", "lon", "radius_km" FROM `watch_areas`;--> statement-breakpoint
DROP TABLE `watch_areas`;--> statement-breakpoint
ALTER TABLE `__new_watch_areas` RENAME TO `watch_areas`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `watch_areas_user_id` ON `watch_areas` (`user_id`);