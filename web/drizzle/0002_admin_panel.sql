ALTER TABLE accounts ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;--> statement-breakpoint
DROP TABLE invites;
