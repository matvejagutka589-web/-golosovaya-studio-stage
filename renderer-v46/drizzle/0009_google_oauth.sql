CREATE TABLE account_identities (
 provider TEXT NOT NULL,
 subject TEXT NOT NULL,
 user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 email TEXT NOT NULL,
 created INTEGER NOT NULL,
 PRIMARY KEY(provider, subject),
 UNIQUE(provider, user_id)
);
--> statement-breakpoint
CREATE INDEX account_identities_owner ON account_identities(user_id);
--> statement-breakpoint
CREATE TABLE oauth_requests (
 state TEXT PRIMARY KEY NOT NULL,
 verifier TEXT NOT NULL,
 nonce TEXT NOT NULL,
 intent TEXT NOT NULL,
 user_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
 allow_create INTEGER NOT NULL DEFAULT 0,
 campaign TEXT NOT NULL DEFAULT 'direct',
 referral TEXT,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX oauth_requests_expiry ON oauth_requests(expires);
