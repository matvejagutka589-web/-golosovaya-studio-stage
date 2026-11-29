ALTER TABLE accounts ADD COLUMN verified INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN password_iterations INTEGER NOT NULL DEFAULT 100000;
--> statement-breakpoint
ALTER TABLE cloud_files ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE cloud_files ADD COLUMN folder TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE generation_usage ADD COLUMN job_id TEXT;
--> statement-breakpoint
ALTER TABLE generation_usage ADD COLUMN segment_id TEXT;
--> statement-breakpoint
ALTER TABLE generation_usage ADD COLUMN provider TEXT NOT NULL DEFAULT 'standard';
--> statement-breakpoint
ALTER TABLE generation_usage ADD COLUMN elapsed INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE generation_usage ADD COLUMN estimated_cost REAL NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE cloud_assets (user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, id TEXT NOT NULL, bytes INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'pending', updated INTEGER NOT NULL, PRIMARY KEY(user_id,id));
--> statement-breakpoint
CREATE TABLE file_versions (user_id TEXT NOT NULL, file_id TEXT NOT NULL, revision INTEGER NOT NULL, object_key TEXT NOT NULL, bytes INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(user_id,file_id,revision));
--> statement-breakpoint
CREATE TABLE asset_refs (user_id TEXT NOT NULL, file_id TEXT NOT NULL, revision INTEGER NOT NULL, asset_id TEXT NOT NULL, PRIMARY KEY(user_id,file_id,revision,asset_id));
--> statement-breakpoint
CREATE INDEX asset_refs_asset ON asset_refs(user_id,asset_id);
--> statement-breakpoint
CREATE TABLE studio_jobs (id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, title TEXT NOT NULL, config TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'waiting', completed INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, checkpoint_id TEXT, error TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(user_id,id));
--> statement-breakpoint
CREATE TABLE job_segments (user_id TEXT NOT NULL, job_id TEXT NOT NULL, id TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'waiting', generation_id TEXT, PRIMARY KEY(user_id,job_id,id));
--> statement-breakpoint
CREATE TABLE email_tokens (token TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, kind TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE product_events (id TEXT PRIMARY KEY NOT NULL, user_id TEXT, event TEXT NOT NULL, campaign TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX product_events_created ON product_events(created,event);
--> statement-breakpoint
ALTER TABLE billing_orders ADD COLUMN checkout_key TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX billing_checkout_key ON billing_orders(user_id,checkout_key);
--> statement-breakpoint
ALTER TABLE billing_orders ADD COLUMN amount INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN billing_status TEXT NOT NULL DEFAULT 'free';
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN billing_period_start INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE billing_orders ADD COLUMN payment_id TEXT;
--> statement-breakpoint
CREATE TABLE billing_grants (invoice_id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, subscription_id TEXT, period_start INTEGER NOT NULL, period_end INTEGER NOT NULL, plan TEXT NOT NULL, amount INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'paid');
