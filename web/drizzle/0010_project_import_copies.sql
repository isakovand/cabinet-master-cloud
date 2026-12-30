-- Keep every imported project, including soft-deleted ones and confirmed copies.
-- Only the index changes: no project data is modified.
DROP INDEX IF EXISTS idx_projects_account_import_hash;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_projects_account_import_hash ON projects (account_id, import_hash);
