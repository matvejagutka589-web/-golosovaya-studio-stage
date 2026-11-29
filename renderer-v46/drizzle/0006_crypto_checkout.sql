CREATE TABLE crypto_orders (id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, plan TEXT NOT NULL, amount INTEGER NOT NULL, invoice_id TEXT UNIQUE, invoice_url TEXT, state TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, paid_at INTEGER, payment_id TEXT UNIQUE);
--> statement-breakpoint
CREATE INDEX crypto_orders_user ON crypto_orders(user_id,created DESC);
