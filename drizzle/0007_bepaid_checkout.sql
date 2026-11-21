CREATE TABLE bepaid_orders (id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, plan TEXT NOT NULL, amount INTEGER NOT NULL, token TEXT UNIQUE, checkout_url TEXT, state TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, paid_at INTEGER, payment_uid TEXT UNIQUE);
--> statement-breakpoint
CREATE INDEX bepaid_orders_user ON bepaid_orders(user_id,created DESC);
