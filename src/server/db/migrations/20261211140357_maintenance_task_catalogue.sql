CREATE TABLE `maintenance_schedules` (
	`task_id` text NOT NULL,
	`vehicle_id` text NOT NULL,
	`completion_log_id` text,
	`recurrence` text DEFAULT '{"mode":"none"}' NOT NULL,
	PRIMARY KEY(`vehicle_id`, `task_id`),
	FOREIGN KEY (`task_id`) REFERENCES `maintenance_tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`completion_log_id`) REFERENCES `maintenance_logs`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `maintenance_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text NOT NULL,
	`type` text NOT NULL,
	`channel` text DEFAULT 'information' NOT NULL,
	`notification_key` text,
	`message` text NOT NULL,
	`source` text NOT NULL,
	`due_date` text,
	`is_read` integer DEFAULT false NOT NULL,
	`cleared_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_notifications`("id", "vehicle_id", "type", "channel", "notification_key", "message", "source", "due_date", "is_read", "cleared_at", "created_at", "updated_at") SELECT "id", "vehicle_id", "type", "channel", "notification_key", "message", "source", "due_date", "is_read", "cleared_at", "created_at", "updated_at" FROM `notifications`;--> statement-breakpoint
DROP TABLE `notifications`;--> statement-breakpoint
ALTER TABLE `__new_notifications` RENAME TO `notifications`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `idx_notifications_vehicle_id` ON `notifications` (`vehicle_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_notifications_notification_key` ON `notifications` (`notification_key`);--> statement-breakpoint
ALTER TABLE `maintenance_logs` ADD `maintenance_task_id` text REFERENCES maintenance_tasks(id);--> statement-breakpoint
CREATE INDEX `idx_maintenance_logs_task_id` ON `maintenance_logs` (`maintenance_task_id`);