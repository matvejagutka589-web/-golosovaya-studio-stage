CREATE TABLE referral_codes (user_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, code TEXT UNIQUE NOT NULL);
--> statement-breakpoint
CREATE TABLE referral_rewards (invitee TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, inviter TEXT REFERENCES accounts(id) ON DELETE SET NULL, marker TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE promo_redemptions (user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, code TEXT NOT NULL, tokens INTEGER NOT NULL, period TEXT NOT NULL, marker TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id,code));
--> statement-breakpoint
CREATE TABLE studio_waitlist (email TEXT NOT NULL, plan TEXT NOT NULL, user_id TEXT REFERENCES accounts(id) ON DELETE SET NULL, currency TEXT NOT NULL DEFAULT 'USD', created INTEGER NOT NULL, PRIMARY KEY(email,plan));
