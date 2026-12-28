CREATE TABLE `cut_shares` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`account_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`snapshot_json` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text,
	`revoked_at` text,
	`last_opened_at` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_cut_shares_token_hash` ON `cut_shares` (`token_hash`);
--> statement-breakpoint
CREATE INDEX `idx_cut_shares_project_created` ON `cut_shares` (`account_id`,`project_id`,`created_at`);
--> statement-breakpoint
PRAGMA optimize;
