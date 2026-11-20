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

## MP4 reference fidelity follow-up
The provided 27.516-second reference is stereo AAC at 44.1 kHz with no detected sample clipping; channel correlation is about 0.991. Packet-wise loudest-channel selection switched approximately 240 times over the first 15 seconds in a 1024-sample analysis. Reference preprocessing now fixes one selected channel for the entire segment. A regression test uses alternating channel energies and opposite phase to reject packet-wise switching.

Preset Chatterbox V3 source currently sets REF_COND_DURATION_S=6 and concatenates speech internally. The UI now defaults to a six-second selected segment for this provider; Fish/custom providers retain up to fifteen seconds. Model expressiveness is returned to its documented neutral 0.5 instead of forced 0.3; Russian language and temperature 0.65 remain. Two live requests on the user's reference returned WAV, a third segment trial returned the provider's empty-error response. No perceptual accent/speaker-identity conclusion can be made from these transport or signal metrics alone. The failing free-GPU trial is not represented as a successful quality test.

## Recovery and WAV caching follow-up
An empty Gradio job error no longer opens a global one-minute circuit breaker. Only transport/502/503/504 outages affect a separate provider+credential-scope health key; HF credentials never enter logs or the key in plain text. Explicit pool consent now covers saved clones as the checkbox says, with no automatic opt-in. Quota/auth errors still stop retries rather than rotating servers to bypass them.

RIFF/WAVE output received as application/octet-stream is normalized to audio/wav before metered accounting. Previously such replies could play while being refunded and omitted from the successful fragment cache. Successful fragment retries now reuse cached audio and charge zero new tokens instead of requesting GPU again. Tests reproduce octet-stream output, cache reuse, failure refunds and immediate recovery after repeated empty jobs. A retry hint is returned without promising GPU availability; no paid provider was provisioned and free public GPU stability is not guaranteed.
