CREATE TABLE public_voices (id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, source_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', reference_text TEXT NOT NULL, language TEXT NOT NULL DEFAULT 'ru', object_key TEXT NOT NULL, bytes INTEGER NOT NULL, duration REAL NOT NULL, state TEXT NOT NULL DEFAULT 'public', consent_version TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, UNIQUE(owner_id,source_id));
--> statement-breakpoint
CREATE INDEX public_voices_state_created ON public_voices(state,created);
--> statement-breakpoint
CREATE TABLE public_voice_users (voice_id TEXT NOT NULL REFERENCES public_voices(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, first_used INTEGER NOT NULL, PRIMARY KEY(voice_id,user_id));
--> statement-breakpoint
CREATE TABLE public_voice_reports (voice_id TEXT NOT NULL REFERENCES public_voices(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, reason TEXT NOT NULL, created INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'new', PRIMARY KEY(voice_id,user_id));
--> statement-breakpoint
CREATE TABLE clone_provider_health (provider TEXT PRIMARY KEY NOT NULL, failures INTEGER NOT NULL DEFAULT 0, error TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL);
