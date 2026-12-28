CREATE TABLE drawer_slide_types (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL COLLATE NOCASE,
  base_system TEXT NOT NULL CHECK (base_system IN ('dtc', 'grass')),
  first_guide_offset_mm REAL NOT NULL CHECK (first_guide_offset_mm >= 0),
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_drawer_slide_types_account_name
ON drawer_slide_types (account_id, name);
