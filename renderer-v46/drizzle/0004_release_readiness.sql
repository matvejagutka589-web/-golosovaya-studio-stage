CREATE TABLE referral_pending (invitee TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, inviter TEXT REFERENCES accounts(id) ON DELETE SET NULL, created INTEGER NOT NULL, credited INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE support_requests (id TEXT PRIMARY KEY NOT NULL, user_id TEXT REFERENCES accounts(id) ON DELETE CASCADE, email TEXT NOT NULL, message TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'support', state TEXT NOT NULL DEFAULT 'new', created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE operational_alerts (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, message TEXT NOT NULL, created INTEGER NOT NULL, delivered INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE backup_runs (id TEXT PRIMARY KEY NOT NULL, state TEXT NOT NULL, manifest_key TEXT, error TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, cursor INTEGER NOT NULL DEFAULT 0, planned INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN campaign TEXT NOT NULL DEFAULT 'direct';
--> statement-breakpoint
ALTER TABLE product_events ADD COLUMN visitor TEXT NOT NULL DEFAULT '';
