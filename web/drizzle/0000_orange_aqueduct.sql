CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`clerk_user_id` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`company_name` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`disabled_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_clerk_user_id_unique` ON `accounts` (`clerk_user_id`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`name` text NOT NULL,
	`document_json` text NOT NULL,
	`schema_version` integer NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`module_count` integer DEFAULT 0 NOT NULL,
	`source` text DEFAULT 'new' NOT NULL,
	`import_hash` text,
	`conflict_of_project_id` text,
	`conflict_attempt_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_projects_account_updated` ON `projects` (`account_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_projects_account_name` ON `projects` (`account_id`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_projects_account_import_hash` ON `projects` (`account_id`,`import_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_projects_account_conflict_attempt` ON `projects` (`account_id`,`conflict_attempt_id`);