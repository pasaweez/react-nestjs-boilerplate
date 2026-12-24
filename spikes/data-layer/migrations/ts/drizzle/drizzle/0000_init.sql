CREATE TABLE `alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`area_id` text NOT NULL,
	`quake_id` text NOT NULL,
	`sent_at` text NOT NULL,
	FOREIGN KEY (`area_id`) REFERENCES `watch_areas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `alerts_area_id_index` ON `alerts` (`area_id`);--> statement-breakpoint
CREATE TABLE `quakes` (
	`id` text PRIMARY KEY NOT NULL,
	`mag` real NOT NULL,
	`place` text NOT NULL,
	`time` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `quakes_time_index` ON `quakes` (`time`);--> statement-breakpoint
CREATE INDEX `quakes_mag_index` ON `quakes` (`mag`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `watch_areas` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`radius_km` real NOT NULL,
	`min_magnitude` real NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `watch_areas_user_id` ON `watch_areas` (`user_id`);