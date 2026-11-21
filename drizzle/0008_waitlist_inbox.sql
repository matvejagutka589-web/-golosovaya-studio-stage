ALTER TABLE studio_waitlist ADD COLUMN campaign TEXT NOT NULL DEFAULT 'direct';
--> statement-breakpoint
ALTER TABLE studio_waitlist ADD COLUMN status TEXT NOT NULL DEFAULT 'new';
--> statement-breakpoint
ALTER TABLE studio_waitlist ADD COLUMN contacted_at INTEGER;
--> statement-breakpoint
CREATE INDEX studio_waitlist_created ON studio_waitlist(created DESC);
