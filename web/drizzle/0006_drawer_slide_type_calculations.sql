ALTER TABLE drawer_slide_types ADD COLUMN bottom_width_reduction_mm REAL NOT NULL DEFAULT 52;
--> statement-breakpoint
ALTER TABLE drawer_slide_types ADD COLUMN bottom_depth_reduction_mm REAL NOT NULL DEFAULT 29;
--> statement-breakpoint
ALTER TABLE drawer_slide_types ADD COLUMN rear_width_reduction_mm REAL NOT NULL DEFAULT 73;
--> statement-breakpoint
ALTER TABLE drawer_slide_types ADD COLUMN low_rear_height_mm REAL NOT NULL DEFAULT 63;
--> statement-breakpoint
ALTER TABLE drawer_slide_types ADD COLUMN medium_rear_height_mm REAL NOT NULL DEFAULT 105;
--> statement-breakpoint
ALTER TABLE drawer_slide_types ADD COLUMN high_rear_height_mm REAL NOT NULL DEFAULT 148;
--> statement-breakpoint
UPDATE drawer_slide_types
SET bottom_width_reduction_mm = 91,
    bottom_depth_reduction_mm = 19,
    rear_width_reduction_mm = 91,
    low_rear_height_mm = 84,
    medium_rear_height_mm = 116,
    high_rear_height_mm = 185
WHERE base_system = 'grass';
