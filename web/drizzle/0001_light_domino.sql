PRAGMA foreign_keys=OFF;
--> statement-breakpoint
CREATE TABLE `accounts_new` (
	`id` text PRIMARY KEY NOT NULL,
	`login` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`company_name` text DEFAULT '' NOT NULL,
	`password_phc` text,
	`failed_attempts` integer DEFAULT 0 NOT NULL,
	`locked_until` text,
	`created_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`disabled_at` text
);
--> statement-breakpoint
INSERT INTO `accounts_new` (`id`, `login`, `email`, `company_name`, `created_at`, `last_seen_at`, `disabled_at`)
SELECT `id`, `email`, `email`, `company_name`, `created_at`, `last_seen_at`, `disabled_at` FROM `accounts`;
--> statement-breakpoint
DROP TABLE `accounts`;
--> statement-breakpoint
ALTER TABLE `accounts_new` RENAME TO `accounts`;
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_accounts_login` ON `accounts` (`login`);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`created_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`revoked_at` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_sessions_account` ON `sessions` (`account_id`);
--> statement-breakpoint
CREATE TABLE `invites` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`login` text NOT NULL,
	`company_name` text NOT NULL,
	`purpose` text NOT NULL,
	`account_id` text,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
PRAGMA foreign_keys=ON;
--> statement-breakpoint
PRAGMA optimize;
