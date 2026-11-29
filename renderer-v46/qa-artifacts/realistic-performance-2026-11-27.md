# Realistic 3D performance and export QA — 2026-11-27

## Comparable baseline

- Same Studio renderer, scenario, 720×1280, 30 FPS, 6 seconds, SwiftShader.
- Before: 351.397 s (`realistic-baseline-720p30.webm`).
- Accepted candidate v7: 29.532 s (`realistic-candidate-v7-720p30.webm`).
- Speed-up: 11.90×. This result applies to the comparable one-actor software baseline, not every scene.
- Candidate: VP8 WebM, 180 decoded frames, 180 unique frame hashes, 6.000 s.
- SSIM against baseline: 0.899791. Composition and captions are stable; facial detail is visibly softer.

## Profile evidence

| Area | Evidence / result |
| --- | --- |
| GPU | No hardware GPU. ANGLE reports SwiftShader Device (Subzero). Adaptive `software` profile selected only for offline export. |
| CPU | 3 AMD EPYC vCPU. WebCodecs frame import/scaling remains dominant: 23.942 s of 27.339 s exporter wall time. |
| Shadows | 1024² PCF shadow map per frame was disabled only in software export; compact contact shadows remain. Cinematic profile retains 1024² PCF shadows. |
| PBR | MeshStandard PBR, ACES tone mapping, skin/clothing material variants and environment lighting remain. Software export skips depth-aware grade, not PBR. |
| Postprocessing | Software export uses direct ACES render. Cinematic/balanced retain depth-aware DOF/grade. |
| Pixel readback | Full per-frame GPU readback was 39.308 s. Software QA now performs deterministic pixel samples on first/every 30th/final frame while structural renderer/camera/timestamp checks run on all frames. Full saved QA uses framemd5 for all 180 frames. |
| Encoder backpressure | VP8 `realtime`; peak queue 1, waits 0, backpressure 0 ms, flush 100 ms. Hardware codec attempts were unsupported, software VP8 passed. |
| Geometry | Static environment instancing and dynamic mesh pools retained. Candidate peak mesh pool 4; final render reports 2 calls after overlay. |
| Textures | Software profile uses anisotropy 1; cinematic uses 2. Candidate renderer reported 20 textures during export. |
| Skeleton | One realistic rig in comparable baseline; multi-rig theme tests were slower (34–41 s). IK, morphs, gait and deterministic absolute animation remain enabled. |
| Memory | Candidate JS heap delta was -4.73 MB after cleanup; no monotonic growth observed. Renderer reported 8 geometries, 20 textures, 1 rig and 11 owned materials during export. |

## Quality profiles

- `cinematic`: 1.0 render scale, 1024² shadows each frame, depth postprocessing.
- `balanced`: 0.75 render scale, 512² shadows every second frame, depth postprocessing.
- `software`: 0.30 render scale with 720p WebCodecs output, contact shadows, direct ACES/PBR, deterministic sampled readback.
- Preview remains cinematic; the software profile is not silently applied to hardware rendering.

## MP4/H.264/AAC

- `realistic-candidate-v7-1080p30-h264-aac.mp4`: 1080×1920, 30 FPS, 180 H.264 frames, AAC 48 kHz mono, both streams exactly 6.000 s.
- Conversion used the already-rendered WebM; 3D was not rendered again.
- `transport-proof-30s-1080p30-h264-aac.mp4`: 900 frames, exact 30.000 s video/audio.
- `transport-proof-60s-1080p30-h264-aac.mp4`: 1800 frames, exact 60.000 s video/audio.
- The 30/60-second files intentionally loop the verified six-second source. They prove conversion/container stability, not unique 30/60-second 3D storytelling.
- Production protected conversion correctly rejected a request without an access code with HTTP 401. An authenticated production conversion could not be run without owner credentials.

## Voice

- Production free Edge demo TTS download: PASS, MP3, 24 kHz mono, 4.224 s.
- The downloaded speech was padded/mixed into the six-second AAC proof; audio/video stream durations match exactly.
- Token reserve/commit/refund/idempotency, Qwen failover, clone contracts and downloads: PASS in regression tests.
- Live authenticated token debit and live cloning: BLOCKED by absent test account/provider configuration. No paid service was connected.
