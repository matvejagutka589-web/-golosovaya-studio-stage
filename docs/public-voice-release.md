# Public voices and Russian cloning — 2026-11-20

Private clones remain private. Publishing creates a separate public reference copy only after rights and public-use consent. Account holders can synthesize public voices. Ranking counts distinct successful accounts, not previews or retries. Owners can unlist voices; reports enter an authenticated review queue. Existing account deletion and encrypted backups cover public copies.

Preset Gradio requests now run through the bounded server adapter, use the live named API schema, Russian language, reference transcript, deterministic seed and conservative similarity settings. Private references use a second preset only with explicit pool consent. Failed synthesis refunds usage and never substitutes a different speaker. Cloud clone output bypasses forced spectral matching, speed changes and TikTok silence trimming unless a user explicitly applies effects.

Validation: all eight npm test suites and npm run build passed. Browser checks covered compact editor, public catalog and /tiktok; no application console errors, no horizontal overflow at 340 CSS px. A real Chatterbox V3 request using a synthetic Russian reference returned HTTP 200, 130604-byte PCM WAV at 24 kHz (2.72 seconds). This confirms transport and decoding, not human voice similarity, absence of accent, or GPU availability. No real user voice reference was available for listening comparison. Paid Fish synthesis was not live-tested without credentials.

Free public GPU providers may queue, reject requests or impose limits. The UI reports provider errors; exact one-to-one reproduction is not guaranteed. Commercial licensing remains a launch prerequisite documented in existing terms.

## Clone hotfix
Removed an incorrect transcript requirement for the preset Chatterbox API, which accepts language/reference audio but no reference transcript. Fish/F5 transcription remains available. Added editing and durable saving of legacy clone transcripts through the comparison dialog and a contextual editor entry. Browser verification confirmed saving survives reload.

Replaced unsupported Cloudflare Workers redirect:error with manual and fail-closed response checks. The old live endpoint reproduced a 503 before this change; the regression fixture now enforces Workers-compatible fetch options and successful private cloning without transcript. Also writes the processed service worker to both served aliases, removing unresolved __APP_ASSET__ cache requests.

## Clone dry-audio update
New all-cloud-clone generations ignore inherited radio/horror mastering, background, reserve and speed/gain settings. Mastering remains available as an explicit operation on the finished result. Reference preprocessing and decoded multi-channel cloud audio select one channel rather than summing delayed/opposite channels. Reference normalization caps gain at +12 dB to avoid severe amplification of room noise; no denoising gate, internal VAD cuts, low-pass or compressor is added.

Legacy cloud clones can replace their reference from the comparison dialog, preserving clone ID/name and clearing stale transcript. Existing processed samples cannot be losslessly restored. New references carry version 2. Regression tests cover phase reversal/delayed channels, dry defaults, PCM transparency and gain limits. No claim of full dereverberation or identity match is made without the affected user's original reference and generated output.
