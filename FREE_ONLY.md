# Free-only Studio execution mode

This is the development implementation, not a commercial production SLA.

## Safety invariant
The default is **no metered AI calls**. Existing credentials or legacy flags
`STUDIO_TEXT_GENERATION_ENABLED`, `STUDIO_IMAGE_GENERATION_ENABLED` and
`STUDIO_VIDEO_GENERATION_ENABLED` do **not** authorize paid inference.
Only a deliberate operator override `STUDIO_ALLOW_METERED_AI=1` can re-enable
those endpoints. Production staging explicitly sets the variable to `0`.
No UI button can override this server-side guard.

## Verified components and remaining work

| Stage | Engine | Availability |
| --- | --- | --- |
| Narration | espeak-ng (CPU) | Actual local Russian WAV, **robotic prototype voice**, no cloning |
| Speech recognition | whisper.cpp (CPU) | Integrated |
| Subtitles | SRT/ASS + FFmpeg | Integrated |
| Camera motion & MP4 | FFmpeg | Integrated, 720x1280 at 30 fps |
| Project snapshots | Railway mounted disk | Integrated |
| Creative LLM | Qwen3-0.6B + WebLLM in client browser | **Integrated on WebGPU-capable devices; real device inference not yet validated** |
| AI image | Local FLUX | **Not installed; GPU needed** |
| AI character animation | Local Wan | **Not installed; GPU needed** |
| Music synthesis | Local ACE-Step | **Not installed; GPU needed** |
| Payments and account separation | — | **Not implemented** |

## Current working local pipeline

1. Write or edit a script in Studio; make the storyboard without a model.
2. Upload JPG/PNG or existing MP4 files for each scene.
3. In Production, press **Автосборка: голос + SRT + MP4**.
4. With no pre-uploaded voice, Studio generates a **demo Russian voice** via
   espeak-ng; if one is uploaded, it uses that voice instead.
5. The same job creates captions using whisper.cpp and renders a real MP4 with
   FFmpeg. Files are saved on the mounted Railway disk.
6. The render quality gate checks output before returning an MP4.

This pipeline makes **zero metered AI API calls**. It still uses Railway compute
and persistent storage, which may have infrastructure costs when free quotas
are exhausted.

## Read-only endpoints
- `GET /health`: freeOnly and offlineVoice availability
- `GET /api/video/capabilities`: existing UI flags + freeOnly/freeVoice
- `GET /api/video/free/engines`: exact statuses for each engine

## Owner-code-protected endpoints
- `POST /api/video/free/voice?projectId=...` with JSON `{ "script": "..." }`
- `GET /api/video/free/voice-file?projectId=...` plays the generated WAV
- `POST /api/video/render/auto-submit?projectId=...` with
  `generateFreeVoice:true` generates voice if absent, then Whisper and FFmpeg.

All endpoints reject unauthorized access. Current staging uses **one shared
owner code**, not customer authentication. Do **not** offer public paid access
until customer accounts, metering, payment fulfillment and isolation exist.

## Acceptance tests
- `node --test scripts/free-stack.test.mjs`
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
