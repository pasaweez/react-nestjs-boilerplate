PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`area_id` text NOT NULL,
	`quake_id` text NOT NULL,
	`sent_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`area_id`) REFERENCES `watch_areas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_alerts`("id", "area_id", "quake_id", "sent_at") SELECT "id", "area_id", "quake_id", "sent_at" FROM `alerts`;--> statement-breakpoint
DROP TABLE `alerts`;--> statement-breakpoint
ALTER TABLE `__new_alerts` RENAME TO `alerts`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `alerts_area_id_index` ON `alerts` (`area_id`);