CREATE TABLE accounts (id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL, salt TEXT NOT NULL, recovery TEXT NOT NULL, created INTEGER NOT NULL, plan TEXT NOT NULL DEFAULT 'free', paid_until INTEGER NOT NULL DEFAULT 0, quota_period TEXT NOT NULL DEFAULT '', stripe_customer TEXT, stripe_subscription TEXT, subscription_updated INTEGER NOT NULL DEFAULT 0, canceled INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_owner ON sessions(user_id);
--> statement-breakpoint
CREATE TABLE token_buckets (user_id TEXT NOT NULL, period TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, bonus INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,period));
--> statement-breakpoint
CREATE TABLE generation_usage (id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, request_key TEXT NOT NULL, fingerprint TEXT NOT NULL, period TEXT NOT NULL, tokens INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'pending', audio_key TEXT, content_type TEXT, created INTEGER NOT NULL, title TEXT NOT NULL, UNIQUE(user_id,request_key));
--> statement-breakpoint
CREATE INDEX usage_owner ON generation_usage(user_id,created);
--> statement-breakpoint
CREATE TABLE cloud_files (id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, kind TEXT NOT NULL, name TEXT NOT NULL, object_key TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '{}', bytes INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(user_id,id));
--> statement-breakpoint
CREATE TABLE request_limits (id TEXT PRIMARY KEY NOT NULL, window INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE billing_orders (id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, plan TEXT NOT NULL, session_id TEXT, state TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE billing_events (id TEXT PRIMARY KEY NOT NULL, created INTEGER NOT NULL);
