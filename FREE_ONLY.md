# Free-only Studio execution mode

This is the development implementation, not a commercial production SLA.

## Safety invariant
The default is **no metered AI calls**. Existing credentials or legacy flags
`STUDIO_TEXT_GENERATION_ENABLED`, `STUDIO_IMAGE_GENERATION_ENABLED` and
`STUDIO_VIDEO_GENERATION_ENABLED` do **not** authorize paid inference.
Two independent operator overrides, `STUDIO_FREE_ONLY=0` **and**
`STUDIO_ALLOW_METERED_AI=1`, would be required to enable any metered AI.
By default `STUDIO_FREE_ONLY` is on, even when an old API key remains.
Stripe Checkout also requires `STUDIO_FREE_ONLY=0`, valid Stripe
credentials, and its own opt-in switches. The optional external paid GPU
and client-payment panels are hidden in the current free-only interface.
No UI button can override this server-side guard.

**Hosting is not guaranteed free:** Railway compute, persistent disk and
network use may be billable even if no paid AI or payment services run.
A genuinely no-charge installation requires user-owned hardware or a free
hosting tier that actually covers the measured workload and usage limits.

## Verified components and remaining work

| Stage | Engine | Availability |
| --- | --- | --- |
| Narration | espeak-ng (CPU) | Actual local Russian WAV, **robotic prototype voice**, no cloning |
| Speech recognition | whisper.cpp (CPU) | Integrated |
| Subtitles | SRT/ASS + FFmpeg | Integrated |
| Camera motion & MP4 | FFmpeg | Integrated, 720x1280 at 30 fps, six distinct CPU-only cinematic camera motions |
| 2.5D human/background parallax | On-device MediaPipe SelfieSegmenter + server FFmpeg | Implemented, real CPU MP4 path; Android model run not yet validated |
| Project snapshots | Railway mounted disk | Integrated |
| Creative LLM | Qwen3-0.6B + WebLLM in client browser | **Integrated on WebGPU-capable devices; real device inference not yet validated** |
| AI image (premium) | Local FLUX | **Not installed; GPU worker needed** |
| AI image (experimental browser) | Janus-Pro-1B ONNX + Transformers.js | **Integrated as opt-in on-device WebGPU mode; real Android inference unverified** |
| Archival images | Wikimedia Commons public domain / CC0 / CC BY | **Integrated; anonymous Wikimedia API reachable on Railway** |
| AI character animation | Local Wan | **Not installed; GPU needed** |
| Original instrumental background | Built-in procedural CPU WAV composer | **Integrated:** four moods, 12–65s, no AI provider; not equivalent to AI-composed orchestral music |
| Music synthesis | Local ACE-Step | **Not installed; GPU needed** |
| Client access + order requests | Individual invite-only bearer keys, isolated order ledger | **Integrated staging:** customer portal, owner quotes and manual external payment review; no automatic charging or GPU dispatch |

## One-topic quick flow and opt-in scene animation

The Brief screen now offers **«Из темы — в сценарий и сцены»**.
On a WebGPU-compatible browser, Qwen3 runs on the **user device** to produce
a Russian draft and, where supported, a scene-specific plan with Wikimedia
Commons search keywords. When WebGPU is unavailable, the fallback is an
explicitly labelled **non-AI template**. That placeholder must be rewritten,
and factual claims must be reviewed before it can enter the render pipeline.
Changing the topic or narration clears prior fact-review consent.

The Production screen offers **«Подготовить и собрать ролик»**:
- Inspect existing scenes and owner-approved narration without uploading
  private files to any commercial AI API.
- For missing footage, propose Wikimedia photos **for manual relevance and
  licence review**; never silently use an uncertain image. Leave unmatched
  scenes empty rather than manufacture unrelated pictures.
- An optional, **off-by-default**, checkbox processes all eligible JPG/PNG
  portraits sequentially through on-device MediaPipe and server FFmpeg
  2.5D. Existing MP4s are skipped and every original photo is retained.
  Images without a segmentable prominent person keep the standard FFmpeg
  camera treatment; real limb/facial motion is **not available**.
  Stopping the batch also stops downstream automatic export.
- Optionally create an original CPU-only instrumental WAV (no model API)
  and use the existing dialogue-aware mixing controls. Uploaded music is
  never overwritten automatically.
- With an actual narration file and all scenes present, perform local
  Whisper captioning and final MP4 export through FFmpeg.

**Not yet fully automatic:** verifying historical accuracy and media
rights, reliably generating realistic new images on low-memory Android,
creating articulated human animation, obtaining a high-quality voice
without using the original Golosovaya flow, customer accounts/payments.
Qwen3, Janus and MediaPipe require practical compatibility checks
on each user's device. Railway CPU/storage remain potentially billable
even though inference API requests are disabled.

## Current working local pipeline

1. Write or edit a script in Studio; make the storyboard without a model.
2. Upload JPG/PNG or existing MP4 files for each scene, **or** search the keyless Wikimedia Commons panel for public-domain, CC0 or CC BY historic imagery (attribution required for CC BY).
3. In Production, press **Автосборка: SRT + MP4** with a voice from the original Голосовая. A test-only robotic voice can be explicitly opted in.
4. With no uploaded voice, the user must explicitly check **Разрешить тестовый роботизированный голос** to generate eSpeak demo narration. Otherwise the render remains disabled.
5. The same job creates captions using whisper.cpp and renders a real MP4 with
   FFmpeg. Files are saved on the mounted Railway disk.
6. The render quality gate checks output before returning an MP4.

This pipeline makes **zero metered AI API calls**. It still uses Railway compute
and persistent storage, which may have infrastructure costs when free quotas
are exhausted.

## Person motion inside a scene (2.5D CPU, no paid API)

The Production tab now includes **«2.5D-анимация людей»**. For a still
JPEG/PNG already stored in a scene:

1. The browser downloads only that authenticated scene photo.
2. On the user's device (no WebGPU), the official **MediaPipe SelfieSegmenter**
   (~250 KB, Apache-2.0 model) predicts a confidence mask isolating a
   prominent human. The MediaPipe Tasks Vision JavaScript WASM runtime is
   downloaded separately and reused locally.
3. The author reviews a soft-edge transparent cutout before confirming.
4. The Studio backend overlays the sharp human layer onto a softened and
   darkened source-photo background. Both planes drift at different speeds
   in CPU-based FFmpeg. The output is **720x1280, 30fps, 3-6 second MP4**.
5. The project saves this MP4 into the chosen scene and preserves the
   original photo file and any Wikimedia Commons attribution. A separate
   **«Вернуть исходное фото»** action restores the JPG/PNG without reuploading
   it, while retaining any already finished full videos. The creator can
   also repeat the 2.5D animation with a newly reviewed foreground cutout.

This is *not* video diffusion, articulated movement, head motion, facial
expressions or lip sync. The entire silhouette moves as one rigid layer, and
the blurred background may show a faint ghost of the original silhouette.
The model is intended for a **prominent portrait**, not distant crowds.
Poor segmentation is rejected instead of silently saving empty motion.
A user must explicitly approve both model inference and output upload.

Backend API (owner code required):
- `GET /api/video/render/parallax-source?projectId=...&conceptIndex=0&sceneIndex=0`
- `POST /api/video/render/parallax-submit?projectId=...&conceptIndex=0&sceneIndex=0&duration=4` (transparent PNG)
- `GET /api/video/render/parallax-preview?projectId=...&conceptIndex=0&sceneIndex=0`
- `GET /api/video/render/parallax-status?projectId=...&conceptIndex=0&sceneIndex=0`
- `POST /api/video/render/parallax-revert?projectId=...&conceptIndex=0&sceneIndex=0`

The server limits uploads to 6 MB per cutout and about 18 2.5D renders
per day, serializes CPU render jobs, and retains its regular
three-final-video-render limit. Real FFmpeg tests and synthetic boot QA
verify the 2.5D MP4 path; **on-device MediaPipe segmentation on the owner's
Android is not yet confirmed**. Full generative human/face animation still
needs compute and an appropriate model.

## Cinematic camera motion (CPU, no provider)

Studio now offers **Кинематографичная камера · 6 ракурсов** as the default
still-photo motion profile. FFmpeg alternates gentle push, pull, side/diagonal
travels and reveal moves across successive still images. The output is real
animated frames in a vertical 720x1280, 30-fps MP4, requiring no AI API and
no GPU. Users can still choose the old push, pan or static profiles.

**Important:** this animates the virtual *camera* over a still. It does NOT
move people, change their poses or regenerate 3D geometry. True AI video
animation remains blocked on a provisioned GPU. The six actual filters were
tested with a real FFmpeg executable and included in the CI and server E2E
checks.

## Private completed-video delivery and Stripe adverse events

There is a private MP4 handoff for owner-completed (including externally
completed) customer projects. **The owner**, authenticated with the staging
secret and explicit review header, selects one finished MP4 in Studio.
The upload is limited to 40 MB and validated by actual local ffprobe:
H.264, 720×1280, embedded audio, 20–60 FPS, and duration within 12 seconds
of the quoted video. Files are stored with restrictive permissions in a
private per-order folder on the Railway volume, not under static web routes.
Atomic hard links prohibit accidental overwrite, and SHA-256 is persisted
in the isolated order ledger. If the ledger mutation fails, the tentative
artifact is removed; simultaneous uploads are serialized per order.

Only the original customer can download their final MP4, using their
individual Bearer key. Each download rechecks client ownership, exact
**live paid Stripe** status, existence, size, SHA-256 integrity and any
subsequent payment restriction. A refund or dispute blocks the download
even if a file remains on disk. Test-mode Stripe and manually marked
off-platform payments are intentionally not sufficient for delivery
in this early commercial security design. No customer can browse another
customer's files, use the owner Studio project API, or replace an MP4.

Signed Stripe events for charge.refunded and charge.dispute.created are
also accepted. The event is matched to the PaymentIntent recorded from the
original signed paid Checkout Session (with consistent test/live mode);
partial refunds trigger the same safety freeze as full refunds.
The payment moves to PAYMENT_REVIEW_REQUIRED; any waiting offline GPU
queue entry is cancelled, and a completed MP4 becomes inaccessible.
Replay events are idempotent. **No automatic refunds, Stripe disputes
responses, monetary transfers or GPU cancellation calls happen here.**
PaymentIntent IDs missing from legacy orders require manual reconciliation
rather than guessed matching. A recovery/refund dispute workflow must be
implemented and legally verified before commercial launch.

This is a manual upload and secure delivery step: it is **not** proof that
the externally generated images or a completely automatic full video
pipeline have been produced. It does not provision or pay for a GPU, and
it cannot guarantee the absence of Railway hosting/storage charges.

## Offline GPU work queue — owner-controlled, zero auto-spend

The Studio owner dashboard now has an **external GPU waiting queue**
(not a worker or GPU provisioner). A job can be placed into this queue
only if ALL of these already exist on the same order:

- The Stripe live-mode webhook was cryptographically verified and the
  payment was marked as actually received. Test cards and manual
  owner-reviewed claims cannot be queued.
- The owner has recorded a cost estimate and maximum GPU allowance,
  with the allowance no more than 65% of the paid gross amount
  and **no provider spend or job ID**.
- The owner clicks a separate explicit **"queue only, no spend"** approval.

Jobs are persistent, FIFO even for identical timestamps, idempotent
under simultaneous owner clicks, limited to 25 active jobs total and
3 per customer. Customer tokens can see only their own queue status
and position, not other client briefs or GPU work packages.
The owner can cancel a waiting entry (this does **not** refund any
payment). The queue item retains providerJobId=null,
gpuDispatchAuthorized=false and spent budget 0 at all times.

An owner-authenticated action downloads an **offline handoff JSON**
containing the paid order's customer-provided title, brief, requested
scene count, model name and cost ceiling. It includes no Stripe keys,
customer bearer tokens or server access secrets. The ticket is
**not executable** and does not instruct or trigger Railway to start
Diffusers, a third-party GPU, or any payable AI request. This is
an operational handoff for a future externally funded GPU worker.
Do not share the handoff with anyone not authorized to view the
customer brief.

**Still missing**: actual paid GPU provider/account, verified source
of client-funded GPU credits, worker auth, model inference execution,
delivery artifacts, callback validation, refund/dispute handling,
and automatic deadline/cost enforcement. The queue is NOT a running
end-to-end commercial production service. Hosting/storage on
Railway can still have costs regardless of this queue.

## Optional server-verified Stripe Checkout (disabled in production)

A safe, ready-to-configure Stripe Checkout payment adapter is now implemented,
but **disabled by default**. It provides a server-created EUR Checkout Session
for the authenticated customer’s **own** immutable owner-approved quote.
It **never** accepts an amount, client ID, Checkout Session URL or paid status
from customer input. The return to \`/client.html\` never marks an order paid.

All four settings are required to switch on the integration:
- \`STUDIO_STRIPE_CHECKOUT_ENABLED=1\`
- \`STUDIO_STRIPE_SECRET_KEY=sk_test_...\` (Stripe secret key; Railway environment only)
- \`STUDIO_STRIPE_WEBHOOK_SECRET=whsec_...\` (Signing secret from the configured Stripe event endpoint)
- \`STUDIO_STRIPE_PUBLIC_BASE_URL=https://<your verified service origin>\`

**Test mode is the safe first step.** In live mode, there is an additional
independent gate \`STUDIO_STRIPE_LIVE_ALLOWED=1\` that must be deliberately
enabled after reviewing tax/invoicing requirements and merchant eligibility.
No payment keys or signing secrets are included in code, ZIPs, GitHub or
browser pages. On this staging deployment no keys have been added; therefore
**checkout is still completely unavailable and no charges can occur**.

The webhook path is \`POST /api/studio-orders/stripe/webhook\`. Configure
the Stripe event destination for:
\`checkout.session.completed\` and
\`checkout.session.async_payment_succeeded\`,
\`charge.refunded\`, and \`charge.dispute.created\`.
The endpoint verifies the HMAC-SHA256 signature over **raw request bytes**
and enforces a 300-second timestamp limit. Paid confirmation additionally
requires \`payment_status=paid\`, \`status=complete\`, the expected
test/live mode, the bound Stripe Session ID, project-independent client ID,
original order ID, **exact** EUR cents and the locked quote. Signed events
are deduplicated in the persistent ledger; unknown order/session/amount
does **not** mark a customer paid. Stripe Checkout returns an independent
page: redirect alone is not evidence of receipt.

**No GPU launch, worker reservation, or API spending is permitted after
payment.** The ledger returns \`gpuDispatchAuthorized:false\` even for
\`PAID_STRIPE_CONFIRMED\`. A later budgeted worker needs its own operator
permissions, verified funds and explicit cost ceiling. Stripe transaction
fees and Railway compute/storage charges remain real operating costs.
This code does not magically make infrastructure free.

Technical note: this adapter is covered by mocked Stripe REST/HMAC tests
and ledger tests; live Stripe verification requires a real Stripe test
account and its test-mode webhook secret. We do not claim successful live
payments or a fully operational merchant storefront.

Sources:
- https://docs.stripe.com/payments/existing-customers?platform=web&ui=stripe-hosted
- https://docs.stripe.com/webhooks
- https://stripe.com/en-de/pricing

## Invite-only customer portal and unpaid-order firewall

The owner Studio Production screen now includes a **Client orders** section.
An owner-authenticated button creates a 256-bit random client key; it is
shown **once** and only the SHA-256 hash is stored on the Railway volume.
Keys can be revoked. The customer uses the standalone
\`/client.html\` portal with a separate key held in tab sessionStorage.
It does **not** grant the owner's staging access code or access to any
\`/api/video/*\` project, voice, media, download, or rendering routes.

Customers can create and track up to five unclosed video requests each,
with bounded topic descriptions, lengths and scene counts. The owner can
propose a EUR price. A client can report an **external** transaction
reference but it is explicitly NOT payment confirmation. Only an
owner-authenticated action can mark an externally reconciled payment as
reviewed; owner must verify that funds were actually received before doing
so. An error or duplicate transaction reference is not automatically
trusted. The customer can cancel an unpaid request, but not erase an
already claimed/reviewed payment.

All order writes are serialized and saved atomically in a private
permissions-0600 JSON file on the persistent volume; malformed ledger
data prevents startup rather than resetting records. Unit and real
HTTP integration tests check customer isolation, revocation, concurrency,
funds claim vs verified status, and the GPU hard stop.

**Important: no live payment provider, checkout, invoice payment link,
bank transfer details, automatic verification, customer GPU provisioning
or GPU dispatch is configured.** All order statuses retain
\`gpuDispatchAuthorized: false\`. This is an isolated intake and safety
foundation, **not a paid subscription SaaS or fully automatic business**.
Connecting a real payment service will require a provider account, an
authenticated webhook and verified capture of payment to make the flow
automatic. Those credentials are not invented and will not be embedded
in browser code. Railway hosting/storage remain potentially billable.

## Bring-your-own-GPU Z-Image-Turbo pack (high-quality optional path)

Studio offers a **one-click ZIP export** for the selected storyboard:
`studio-gpu-manifest.json` contains 1–10 sanitized scene prompts, deterministic
seeds, exact output file names, the original project ID and director variant.
The accompanying `gpu-zimage-runner.py` uses the official Diffusers
`ZImagePipeline`, 720×1280, nine inference steps, zero guidance for Turbo.
`README.txt` gives GPU installation and import instructions. The ZIP stores
no Studio access code, API token or payment information.

A **separate customer-funded/self-hosted Nvidia CUDA GPU** (conservatively,
~16 GB VRAM) is needed. The bundled runner explicitly refuses devices below
14 GB and GPUs without bfloat16 support, preserves prior finished PNGs,
writes images atomically and saves the original manifest in its output
directory. First launch downloads model weights. The model is Apache-2.0.
**This is not hosted image generation and is not free compute.** The Studio
Railway server neither provisions nor launches nor pays for a GPU. There is
no automatic customer billing or managed GPU service.

The user can select the output `studio-gpu-manifest.json` and PNG files
`scene_01.png` … `scene_10.png` in the Production importer. Before any
uploads, the browser checks the exact current project, director, prompt,
scene mapping, and PNG 720×1280 dimensions. It shows a thumbnail gallery
and requires explicit approval. Existing JPG/PNG/MP4 clips are skipped,
and the upload API's `ifAbsent=1` server-side lock prevents races and
overwriting between browser sessions. Images are flagged as AI illustrations
in project metadata, **not archival photographs**.

The export, import, ZIP and integration paths are mock-tested and tested
against a real running Studio server where possible; the sample GPU runner
has **not** been executed with Z-Image weights on a physical CUDA device.
Client payments, user authentication and production GPU orchestration
still need to be built before Studio can offer managed commercial rendering.

Model docs:
- https://github.com/Tongyi-MAI/Z-Image
- https://docs.comfy.org/tutorials/image/z-image/z-image-turbo

## Batch local image drafts (opt-in, experimental)

The Production page now has **«Пакетная локальная AI-генерация»**:

- If the browser reports WebGPU + shader-f16 support, the user may explicitly
  approve the model load and create **up to four missing scene illustrations
  in one operation**. No image API key, billable AI inference, or server GPU
  is used. The model remains experimental and may be too large for Android.
- A small deterministic scene-direction module composes focused prompts
  from storyboard shot descriptions, optional archival setting clues and
  distinct camera angles. It avoids stuffing the entire narration into a
  small text-to-image model; this is **prompt engineering**, not a quality
  guarantee or fact-checking model.
- An optional **Swin2SR-lightweight x2** step can refine **two chosen
  Janus drafts per batch**. It uses `Xenova/swin2SR-lightweight-x2-64`
  (Apache-2.0 weights) directly through Transformers.js on the user's WebGPU,
  with a separate first-use download and explicit per-frame approval.
  The central 384×384 generated square is refined toward 768×768 and
  recomposed into the existing vertical 720×1280 container. This may improve
  edge/detail appearance; it does **not** add factual accuracy or turn a
  low-quality composition into high-end photorealism. Failed/worse attempts
  retain the original draft, and no enhanced frame is uploaded without the
  regular gallery consent. Real-device Android inference is **unverified**.
- Each gallery draft can be locally regenerated with an **explicit extra
  confirmation**, up to **two extra GPU generations per batch**. Existing
  previews remain unchanged if the reroll fails or the new result is clearly
  worse according to the technical quality gate. Reroll results still need
  manual gallery approval before any upload.
- The Janus ONNX model generates native **384×384** frames, which the existing
  output adapter places inside a 720×1280 composition with a blurred backdrop.
  This is **not** high-end 9:16 generation or FLUX-quality photorealism.
- Before the user downloads model weights, an advisory readiness check uses
  WebGPU shader-f16, the coarse Browser Device Memory API and the
  origin-storage quota estimate where available. A reported <=2 GB of
  device memory disables the heavyweight Janus path; a reported 4 GB
  reduces the local batch recommendation to one image. These are
  **conservative heuristics**, not a physical RAM benchmark. Android
  inference remains unverified.
- A dependency-free browser Canvas checker inspects the native central image
  area (not the blurred vertical padding) for nearly blank, very dark,
  blown-out and near-duplicate outputs using brightness statistics and dHash.
  Strongly suspicious frames are **deselected by default**, but stay visible
  for a human decision; this cannot judge creativity, anatomy, copyright
  or historical authenticity. Nothing is sent to a model provider.
- The results remain private to the browser until the creator sees the gallery,
  deselects unsuitable drafts, and explicitly confirms the selected uploads.
- The backend receives each approved PNG with **ifAbsent=1**, refuses to
  replace any existing JPG/PNG/MP4 with HTTP 409, and serializes competing
  create-only writes to a scene. Incomplete operations do not create a clip.
- Uploaded images are labelled **user-declared AI illustrations** in project
  metadata; preflight warns not to present them as authentic historical
  photographs. Images without suitable content are excluded from the montage.
- Source code and mocked browser tests exist, but **real Android Janus
  inference has not been verified**. No claim of a reliable smartphone image
  generation pipeline is made.

## Experimental browser-local AI pictures (Janus-Pro-1B)

The Production page now offers **«Локальный AI-генератор»**. Its ONNX
loading options are aligned with the actual published model config (q4 for
the language model, fp32 for image encoding/decoding). The previous fp16
variants would not resolve correctly on that checkpoint:

1. Check WebGPU and `shader-f16` compatibility, without downloading any model.
2. Pick a scene and edit its English prompt.
3. Explicitly accept a model download of approximately **2.4 GB** and high
   GPU/RAM requirements. The program imports a pinned Transformers.js runtime
   and the `onnx-community/Janus-Pro-1B-ONNX` model only after permission.
4. Calls the REAL `MultiModalityCausalLM.generate_images` method locally.
   Original output is **384x384**, not high-end FLUX; a blurred
   canvas surround preserves the whole image inside a 720x1280 PNG.
5. Previews the result and requires another explicit approval before sending
   the image to the existing authenticated scene upload API. Whisper and FFmpeg
   then handle the still image with camera movement.

**This is experimental.** A mocked-model test proves the adapter really calls
`generate_images` and creates the correct scene output; the model has **not
yet been executed on the owner's Android device**. It may fail to load on
low-memory devices. No pretend image or paid-provider fallback is presented.
The underlying ONNX model's card lists MIT, but the upstream DeepSeek card
also directs users to the DeepSeek Model License; review the relevant terms
before commercial distribution. Source: Hugging Face model cards.

This is a separate choice alongside the established Commons archive and manual
uploads. The premium local FLUX model still needs a substantial GPU worker.

## Wikimedia Commons archive media (no AI key)

The Studio production UI now provides search, photo preview, per-scene import,
batch-fill of missing images, and a downloadable attribution/source manifest.

The new **«Подобрать по сценам»** action searches separately for each missing
shot. The storyboard contains an editable **archiveQuery** for each scene. A
local Qwen3 director can suggest English search keywords (where WebGPU works).
Without the optional query, the system searches by topic; it never asserts
that a generic image is an accurate reconstruction. Candidate filenames must
contain query keywords. Suggested images are not imported until the user
previews their Commons source/license and confirms with **«Применить
подобранные кадры»**. Unmatched scenes stay empty rather than being silently
filled with unrelated photographs. Only blank scenes are affected; no upload
is overwritten and selected files are unique within each proposal set.
Only photos whose metadata explicitly identifies public domain, CC0 or a
standard CC BY licence (2.0, 2.5, 3.0 or 4.0) are allowed. CC BY-SA is excluded.
CC BY requires creator, source URL and licence in the final video's public
attribution/description; the source manifest includes all of those details. The backend checks the source metadata again on import and only
accepts Wikimedia-hosted JPEG/PNG images. This is archival media retrieval,
**not AI image generation**.

The server caches repeated searches and limits Wikimedia API traffic to
30 searches/day, 20 imports/day, 10 archive photos per project and 4 MB/file.
These limits protect the owner's 500 MB persistent Railway volume.
Railway's read-only live check confirmed the Wikimedia API is reachable.
The first strict PD/CC0 query returned no eligible image; the allowed set was
subsequently expanded to standard CC BY with mandatory credits and bounded
second-page searches. Non-copyright restrictions and historical accuracy still
require user review.

## Safe temporary bridge from original Golosovaya voice site

The Production section now has **«Перенести из „Голосовой“»**. This button
creates a **single-use, 30-minute, 256-bit voice-transfer ticket**, opens the
mobile `/voice-handoff.html` page and copies the project script into
the mobile flow. WAV/MP3 can be transferred to Studio without exposing the
owner's general secret. Once a valid file is received, Studio detects the
project's changed `voiceUpdatedAt` and may automatically submit FFmpeg only
if the user explicitly enabled that option and all scenes exist.

This ticket protocol has a strict, explicit origin allowlist for the
original published Golosovaya website. Both CORS and one-use replay denial
are covered in `scripts/voice-handoff.test.mjs` and `qa.mjs`. The receiver
rejects non-audio blobs, oversize files and submissions while render/ASR
jobs are running.

The archived original app source confirms that high-quality output is
available at `makeWav(audio)` immediately after audio mastering. A ready
integration module and a precise three-step patch have been added in
`integrations/`. **The main published voice app is not controlled by
this GitHub/Railway connection, so this module is not deployed there yet**.
Until the main site can be updated, the live bridge still requires selecting
the voice audio once on its mobile transfer page. It does not replace the
original synthesizer or claim that two separate websites can share local
storage automatically.

## Existing Голосовая voice handoff

The "Открыть Голосовую" button opens the previously published main voice app
without touching its deployment. It copies the script to the device clipboard
(or downloads TXT when blocked). The user generates high-quality speech in
the main voice app, then shares the audio back to the installed Studio.
Cross-origin automatic generation is not integrated yet.

## Optional single-action final montage

Two separate, **unchecked-by-default** customer controls now allow the
existing local Whisper + FFmpeg job to begin without a second button press:
- `commons-auto-render`: after the creator reviews and confirms the recommended
  archival pictures, launch SRT + MP4 automatically **only** if all scenes and
  a real uploaded voice are present.
- `render-auto-on-voice`: after the owner shares an audio file from the
  original Голосовая via Android Share Target, launch SRT + MP4 automatically
  **only** if all scene materials are already present.

Both flows refuse to auto-render from the robotic espeak-ng voice, never replace
an uploaded scene, never select paid AI, and use the existing render limits
(three renders per project, no concurrent render job). A project reset clears
these checkboxes. The optional behavior is intentionally disabled until the
owner selects it. Quality/factual review still remains the creator's
responsibility.

## Technical readiness before MP4

The **«Проверка готовности проекта»** panel now calls the protected
`GET /api/video/render/preflight` endpoint. It checks the **actual on-disk
presence** of audio, footage and subtitle files, Whisper availability, the
three-render limit, and current CPU worker state without running any AI or
writing files. It identifies the next missing step and warns when CC BY
attribution is required. The owner can refresh the checklist manually; the
render panel refreshes it automatically with asset state. This checks
technical readiness, not copyright compliance or factual correctness.

## Read-only endpoints
- `GET /health`: freeOnly and offlineVoice availability
- `GET /api/video/capabilities`: existing UI flags + freeOnly/freeVoice
- `GET /api/video/free/engines`: exact statuses for each engine

## Owner-code-protected endpoints
- `POST /api/video/voice-handoff/create?projectId=...`: one-time audio ticket
- `POST /api/video/voice-handoff/complete`: one-use WAV/MP3 upload without owner code, using X-Voice-Handoff
- `GET /api/video/render/preflight?projectId=...&conceptIndex=0&sceneCount=8`: read-only verified render readiness
- `GET /api/video/free/commons/search?q=...`: PD, CC0 and CC BY archive search with credits
- `POST /api/video/free/commons/import`: licensed photo into a scene
- `GET /api/video/free/commons/credits?projectId=...`: source manifest
- `POST /api/video/free/voice?projectId=...` with JSON `{ "script": "..." }`
- `GET /api/video/free/voice-file?projectId=...` plays the generated WAV
- `POST /api/video/render/auto-submit?projectId=...` with
  `generateFreeVoice:true` generates voice if absent, then Whisper and FFmpeg.

All endpoints reject unauthorized access. Current staging uses **one shared
owner code**, not customer authentication. Do **not** offer public paid access
until customer accounts, metering, payment fulfillment and isolation exist.

## Acceptance tests
- `node --test scripts/free-stack.test.mjs`
- `node --test scripts/studio-preflight.test.mjs`
- `node --test scripts/free-commons.test.mjs`
- `node --test scripts/free-archive-plan.test.mjs`
- `node --test scripts/studio-storage.test.mjs`
- `node scripts/ui-smoke.mjs`
- The GitHub `studio-e2e.yml` Docker integration suite exercises the real
  protected eSpeak WAV route and the full free script -> voice -> Whisper -> MP4 path.

## Next planned integration
On compatible devices, Studio now supports Qwen3-0.6B inside the browser via
WebLLM for **real script generation** and for improving a selected storyboard's
shot list. The model is downloaded only when requested, then cached by the
browser. No owner GPU, provider AI key, account registration or paid AI endpoint
is needed for this particular local operation.

**Important caveat:** the WebLLM Qwen3 q4f16 model requires WebGPU with
shader-f16. Its first download can be around 1.4 GB and generation may be slow
on smartphones or memory-limited devices. This is NOT available on every phone;
use the template fallback when unsupported. Real Android/mobile browser
inference still needs an acceptance test, and all generated facts need manual
review. A server-side local Qwen runtime has NOT been installed.

When editing a storyboard, the studio detaches old generated scene media
from the active timeline rather than deleting the uploaded footage or old
finished videos. It requires the existing owner access code if generated
media must be detached.

Next milestones: compatible on-device image generation or a capacity-limited
local FLUX worker, then Wan animation and ACE-Step music where a GPU actually
exists. Never represent model downloads or infrastructure as zero operating
cost.
