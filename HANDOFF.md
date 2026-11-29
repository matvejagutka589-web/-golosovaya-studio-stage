# Handoff

## V46 camera hotfix 2 — outdoor prop bounds

- Owner retried after camera1 and received a new diagnostic: focus 0, portrait, head [-1.362167872469505,1.5672386478073517,0.9343516004298091], bounds=null, obstacles=12. Checkpoint remains 750/1500. This rules out indoor bounds as the direct cause. Whole-object prop AABBs can incorrectly cover empty canopy space; actual failing mesh/geometry remains unverified.
- Only when normal outdoor camera placement yields no candidate, build a bounded shortlist across 24 angles and nine distances and verify each against actual prop meshes with Three.js Raycaster (head visibility, six near-surface rays, minimum height; temporary double-sided intersection with restored material sides). Coarse indoor checks and ordinary successful camera placements remain unchanged. Cache a verified offset and recheck the current pose on reuse. An unavailable geometry checker or fully blocked candidate set still rejects explicitly. This is bounded ray testing, not exact volumetric collision or full image visibility proof; foliage alpha is treated conservatively. No assets removed, no 2D fallback, no hidden acceptance override.
- 14 source-level assertions PASS: reproduced 12 overlapping obstacle boxes, bounded shortlist, cached revalidation, solid blockage rejection, mock raycaster contract, material restoration, four ordinary shot equality cases. Ten regression assertions run during preview build. Actual Three.js mesh raycasts in the owner's forest, full build, publication, and restored video NOT TESTED. Source checkpoint 199e771. Existing export/checkpoint version remains 57, report version 46. Cache key ara-pilot-46-camera2 and UI label "V46 · исправление камеры 2". Do not delete 750 frames; reopen same origin/profile and resume only after label updates. Launch remains blocked pending real 50-second export.


## V46 camera hotfix 1 — physical 50-second export blocker

- Owner screenshot shows "Ara V17: no camera position inside scene" with saved checkpoint 750/1500 (50-second export). Exact failing frame and actual environment/geometry unknown; screenshot proves checkpoint, not exact failure frame. Do not delete the existing checkpoint.
- Original camera search reproduced the same error in a synthetic tight-room case where its front-facing candidate arc is outside legal bounds. Expanded search runs ONLY when ordinary non-preflight placement returns no candidate: full-circle angles, shorter distances, alternate heights, bounded FOV; same room/prop constraints and visibility checks. Alternate subject only if primary has no legal candidate, explicitly cameraAccepted=false. Truly impossible scene throws richer diagnostics; no fake valid pose, no 2D, no silent skip.
- 12 source-level assertions PASS, including ordinary camera result equality, old error reproduction, legal placement, deterministic recovery, obstacle exclusion, impossible scene. Seven regression assertions added to preview build. Cache keys refreshed to ara-pilot-46-camera1 and UI label "ARA CINE V46 · исправление камеры 1". Export engine version 57, audit 46, and checkpoint schema unchanged to allow existing V46 checkpoint resume. Actual resume and full build/Cloudflare deployment NOT TESTED. Source checkpoint e6d0d8e. No production changes, no additional features.
- Owner: reopen same preview URL/origin/profile after deployment, confirm new label, use "Продолжить сохранённый экспорт (750/1500 кадров)". Do not clear storage or discard checkpoint. If unavailable or fails, send new exact error screenshot; no promise of successful recovery until actual physical test. Launch remains blocked until long-video acceptance and remaining product checks.


## V46 — release candidate / feature freeze (2026-11-29)

- Final agreed stage is acceptance, not another graphics feature. V45 renderer unchanged; V46 UI/QA schema, checkpoint version 57. Report separately counts actual speaker frames and frames where observed speech morph peak exceeds .025, validates counters on resume. New tests/ara-v46-acceptance.mjs checks 30–60 seconds, 30 FPS, complete frames/timeline, actual speech/motion, camera/pose/contact/target issues, profile, continuity, and marks approximate timing REVIEW. It is a technical JSON checker only, not authenticity, artistic, or commercial acceptance.
- 28 synthetic report assertions PASS, full 80 audit source replacement chain PASS, 900 + 1800 synthetic frames at 30 FPS PASS with exact resumed equality, invalid active speech counters rejected. Preview missing pinned archive now fails closed rather than silently building legacy renderer (5 mocked build guard cases PASS). First 52 bridge replacements through V30 independently replayed and parsed; full 87 bridge chain and actual installed build NOT TESTED.
- Rechecked owner V40 files: actual WebM decoded frame count 627, 720x1280, 30 FPS, 20.9s, VP8/Opus; historical QA has 112 movement frames and final door remaining effectively 0. Owner reported audio/scene mismatch; V40 is not proof of V46. Current live preview and production health not accessible (DNS failure in container; external retrieval also failed); GitHub production HEAD 9a84d0e unchanged. Latest production docs describe 12 commercial readiness conditions previously false, not fresh live evidence. No paid services, sales, production merge or deployment performed.
- Release decision: BLOCKED, not ready for public beta yet. No more feature stages planned. Owner acceptance: open preview with ?araPilot=1&v=46 (baseline) then &look45=1 (optional candidate); verify actual V46 label, generate same script/audio first, compare and retain better visual profile; produce 30–60s test with dialogue, motion, pointing and multiple environments and send actual video+QA. If preview label stale or absent send Cloudflare build log. Run full npm test/cloudflare dry-run and browser smoke on actual checkout before promoting; verify production login/project save/reopen/voice/export and licenses. Commercial release needs all readiness flags; do not enable payment or pretend launch passed. Only fix critical acceptance blockers from here.
- Source checkpoint 38a68f7; test CLI: node tests/ara-v46-acceptance.mjs --report path/to/ara-v46-qa.json.


## V45 — final optional visual candidate and release scope

- Added a bounded opt-in material/light comparison profile. Default URL v=45 uses the V40 recovery visual baseline with the subsequent acting/direction changes; append &look45=1 for V45 candidate. Existing light positions, key/rim intensities, shadow maps, geometry, clothing meshes, textures and alpha settings remain unchanged. Modest indoor fill/hemisphere/environment/exposure increase and small roughness/skin normal-strength adjustments; no new textures, lights, or rendering passes. This is deliberately a limited experiment, not a new model library or a guarantee of realism. Geometry and clipping issues remain. No production changes.
- 15 source-level material/light assertions PASS using existing V20 classifier and mock scene/material objects. Replayed all 75 audit replacements through V45 and executed 60 synthetic frame proofs: PASS, exact resumed report equality, missing/mixed profile rejected. Per-episode visual45 records actual applied/skipped profile. V45 installed bridge expected 87 patches; complete replay was blocked by connector call limit; full npm test, dry-run, actual render, deployment and physical Android NOT TESTED. Direct DNS lookup of GitHub/preview host returned no address. Source checkpoint 213ead7.
- V43–V45 implemented in experimental code; real acceptance still pending. V46 is the last agreed stage: compare identical short and long scripts on baseline and candidate, select visually preferred profile; validate 30–60s mobile export, real speech timing, production feature/health/login/project/export tests, asset licenses and release readiness gates. Do not enable sales or merge unverified preview. No new graphical feature stages after V45; only acceptance blockers. Public beta can launch only after critical acceptance gates pass.


## V44 — action-aware direction and montage

- Replaces mechanical 2.7-second shot subdivision with semantic coverage. Travel holds a wide tracking request; explicit hand actions hold medium coverage; direct speech keeps the speaker through the quote, with optional listener shot only after the quote when adequate time remains; explicit emotion requests portrait coverage. For other scenes respects explicit mode, with restrained establishing/medium variation in auto. Uses V42 quote windows and V43 emotion events, validates quote boundaries, retains five-pose camera selection, obstacle checks, framing critique, fallback camera, and V40 graphics. Angle preference is a soft scoring bias, not a guaranteed 180-degree continuity rule. Wide and medium requests may still fall back when geometry prevents them.
- Executed 125 assertions using reconstructed V22/V29/V37/V39/V44 camera planner, actual camera candidate math, V41/V42.2 speech and V43 emotion modules: PASS. Tests include varied episode lengths, uninterrupted coverage, gesture and travel requests, quote/listener timing, invalid quote range fallback, five-pose synthetic geometry. This is not real model rendering or artistic validation. Full installer expected 84 bridge patches, installed build/npm test/Cloudflare dry-run/deployment/physical Android NOT TESTED. Source checkpoint fbe7e65. No production or paid-service changes.
- V43 and V44 implemented in code, not accepted visually. Two remaining agreed stages: V45 final bounded visual pass and V46 launch acceptance. Verify the same V40 scenario in V44 before merging; compare gesture framing, walking, speech, reactions and actual camera cuts. Do not claim public beta readiness until V46 gates pass.


## V43 — bounded acting upgrade, release scope frozen

- Owner agreed to finish four remaining major stages V43 acting, V44 direction/editing, V45 final visual improvements, V46 launch acceptance. Do not keep adding versions without visual evidence. Public beta and first paying customers are goals, not confirmed readiness.
- V43 parses explicit ordered emotional actions in narration, excludes quoted or negated expressions, conservatively skips a later change of grammatical subject, times transitions to available audio word map (otherwise text proportion). Smooth transitions, limited hold and release; same-location emotion carries by cast identity across cuts and role reversal. Blends existing V31 face profiles, preserves separate jaw/viseme speech gate. No new geometry, lighting, motions, or additional gaze system. Not full natural-language subject resolution. Existing V40 navigation and V42 timing remain.
- 132 source-level expression assertions PASS on composed V25/V33/V43 face functions, plus mock morph application preserving silent mouth and actual speech. Three new bridge anchors checked against earlier source; expected full chain 83, not fully replayed. Full npm tests, Cloudflare dry-run, actual model animation, deployment and physical Android NOT TESTED. Source checkpoint 08cd451. Production unchanged; no paid resources.
- Acceptance: same V40 scenario and audio, confirm V43 UI; inspect fear-to-smile reaction, emotional continuity after role reversal, dialogue and existing walking/pointing. If visual regression, retain V40 profile and isolate V43. Proceed to V44 only after visual comparison or keep changes experimental. V46 requires actual mobile 30–60s renders, account/project/export checks, licenses and readiness gates before enabling sales.


## V42.2 — individual word articulation and WAV verification

- Uses individual supplied/estimated word intervals within explicit quoted speech to build viseme cues; closes articulation during gaps and non-dialogue. Preserves fallback when valid word intervals are absent, existing V40 graphics and movement. Per-word phonemes remain interpolated, not acoustically aligned. Mastered/processed audio is downgraded to phrase cues rather than provider-word accuracy solely on equal sample counts. Preview installer restores timing module and producer sources. Source checkpoint 352ecc9.
- Executed 10 source-level checks against actual V19 viseme sampler and V25 acting module with V41/V42.2 patches: PASS, including quote boundaries, inter-word silence, narration, silence and invalid timing fallback. Native Node WAV roundtrip with extracted real V40 audio and synthetic test cue: PASS; 501600 PCM samples at 24000 Hz, 20.9 seconds, 170 extra bytes. FFmpeg decoded both original unmarked and marked test WAV with identical PCM SHA256 (47385f4964a1cbd1361a99b068169a8368b2ee5112d54c0fa09067a4558e2d3d). Test cue is synthetic, not an actual transcription. Chromium decoding timed out; NOT TESTED. Live provider and preview DNS unavailable; complete build, dry-run, publication, and physical Android export remain NOT TESTED. No paid resources or production changes. UI remains V42. Do not claim automatic word timing works live. Next physical acceptance of V42 before further graphical changes.


## V42 automatic timing experiment

- Added reusable word-timing module and preview packaging patch. Opt-in Edge synthesis requests WordBoundary events, parses offsets/durations (100 ns ticks), validates ordered matching text and transports bounded metadata in response header. Cached responses without metadata, unsupported provider or changed/trimmed/stretched samples fall back to actual phrase cues when available, otherwise existing estimate. Exact word timings retained only for unchanged supported fresh PCM fragments; in-memory association intentionally does not survive reload. Assembles offsets using actual sample counts and inter-fragment gaps. Encodes cues in optional RIFF gTIM chunk with PCM fingerprint (noncryptographic stale-data detection), checks script and duration on preview WAV import; source types distinguish word vs phrase. No new paid service. Production voice source files are unchanged; patches run only during static preview packaging then are restored. Preview does not expose live synthesis API, so the producer needs separate authorized live validation before production integration; old WAVs lack embedded timing.
- Nine synthetic transport tests PASS (JS with UTF-8 polyfill in execution sandbox); producer patch anchors checked against repo source and selected JS parsed. Real provider metadata, native browser WAV decoding, complete installed build, deployed preview, and Android are NOT TESTED. Source checkpoint cb5d605. V42.1 is internal experiment, UI remains V42. User must not be told automatic live word alignment is finished. Next: actual provider response and generated WAV with metadata, verify on physical phone; no further graphics changes until audio alignment is accepted.


## V42 — validated word-time import

- Added preview SRT/JSON timing import: JSON accepts {words:[{word,start,end}]} or an array (seconds), verifies ordered nonoverlapping word ranges, script and episode token equality, duration and minimum episode span. Single-word SRT uses supplied timing directly; multi-word SRT and waveform retain V41 approximate interpolation. No claim of acoustic verification. Retimes cuts and existing V41 word-driven gestures/quote windows. New voice upload clears stale timing in preview, word-import markers persist in local drafts. V40 graphics retained.
- Investigation: existing Voice Studio has phrase cues and SRT download; Edge read-aloud requests sentence boundaries and disables word boundaries, ignores metadata, and downstream PCM transformations may alter timestamps. Existing /api/align requires Pro and configured external service; no paid resource or production change made. Automatic extraction of word timings remains NOT IMPLEMENTED. Import does not generate timestamps itself or verify that supplied times correspond to audio.
- 12 timing/validation fixtures PASS, source anchor presence checked; installed build, Cloudflare and Android NOT TESTED. Source checkpoint 391e646. For acceptance, load original voice, then matching SRT or word JSON, recalculate and export. Compare same V40 scenario; report sync.method must be imported-word-timestamps for supplied word-level map. Without word map, synchronization remains approximate. Do not advance graphics on unverified sync.


## V41 — synchronize scene timing to narration

- Owner physically validated V40: 627/627 frames, 20.9s, 8 episodes, two walking episodes with 67 and 45 measured moving frames, final door remaining effectively zero, zero silent-mouth violations and unavailable speech frames. Owner reports visual improvement, but sound/scene action timing mismatch. Uploaded WebM VP8 starts at 0 and Opus at -0.007s (codec preroll); no evidence of a large constant start offset. Timeline and gesture allocation were previously proportional to text length, not speech timing.
- V41 preserves V40 visual settings and movement routing. Retimes episodes and shot intervals against decoded voice envelope, with pause snapping and an estimated per-word voiced-time clock; if matching real SRT cues are supplied, uses cue timing with word interpolation. Explicitly labels text-only fallback. Direct-quote speech windows and procedural gestures use the estimated local word timing. No new paid service or ASR; this is approximate and cannot guarantee phoneme-accurate synchronization. Audit includes synchronization method and episode time ranges. Checkpoint version bumped.
- Seven numerical fixtures PASS. Replayed patched actual MotionDirector and AraDirector with test catalogs and a quantized envelope derived from owner's V40 audio: 12 detected pauses, 6 selected boundary snaps, two preserved walk episodes and two valid dialogue windows. No acoustic transcript verification; boundaries may still be inaccurate. Build, deployment and new Android export NOT TESTED. Source checkpoint a7a23d0. Production unchanged.
- Acceptance: use same script and audio, recalculate plan in V41, export video and JSON; compare audible words, actions and cuts. If timing remains inaccurate, implement actual word timestamps from the speech generation or forced alignment instead of repeatedly tuning pause heuristics.


## V40 — target navigation and physical acceptance checkpoint

- V40 retains V39/V31 recovery visuals and adds an explicit door approach route when a walking beat mentions heading toward a door. Collision-checked visibility graph, stand-off positions, bounded route length, deterministic replays. If target or route is unavailable, walking is blocked rather than redirected arbitrarily. Does not guarantee arrival within a short episode; report carries final remaining distance. No new graphics or paid resources.
- Source module 13 route fixtures PASS; 91 calculated samples of the detour PASS, stationary near-target case PASS. Independently replayed 61 audit source replacements through V40 and executed 180 synthetic frame proofs; movement counters [0,58,58], destination remaining 0, resume equality and corrupt movement-counter rejection PASS. These are not GPU-rendered frames. Expected bridge chain 78; entire installed build NOT TESTED.
- GitHub head 8b33ab6 confirmed; combined status empty. Direct DNS resolution of github.com and preview Worker failed in current container; HTTP check could not resolve host. External page retrieval also inaccessible. Actual npm test, Cloudflare dry-run, preview deployment and physical V40 video remain BLOCKED/NOT TESTED. Production unchanged.
- Stop adding graphics until owner exports the exact same V37 scenario in the actual V40 UI. Compare two assigned male walk episodes, nonzero travelMovedFrames and measured X/Z displacement, final door remaining distance, silent-mouth proof, and actual frames versus V31/V37. V37's 627/627 technical completion is not artistic acceptance. V40 is not yet visually accepted.


## V39 — visual regression recovery

- Owner rejected V37 visually. Actual uploaded V37 report: 627 frames / 20.9s, 9 episodes; zero assigned walking clips despite two walking actions; all actor X/Z positions unchanged; 29 aligned point frames, no missing point target, zero silent-mouth violations. Visual assessment FAIL despite technically complete export. V31 remains comparison baseline.
- V39 restores V31 lighting/material/face call settings, disables V34 geometry displacement, V35 surface tuning and V36 light overrides, and removes V37 forced shared wide-shot and listener gaze additions; preserves V32 pointing, V31 narration gate and V37 planar identity continuity. Experimental code retained for isolated evaluation, no production merge.
- Fixed actual planner: explicit walking phrases including “сделал несколько шагов” and “направился к двери”, protect reporting clause and quoted speech from fragmentation, avoid inherited walk/run for quoted or negated actions. Real MotionDirector and patched AraDirector executed with mock catalogs: original long scenario now has 8 episodes, 2 male walking clips, both quotes assigned to correct speakers; positive and negative movement fixtures PASS. Actual catalogs/build/GPU/physical export NOT TESTED. Full installer chain expected 77 anchors; build tests added. Source checkpoint 8b58eeb.
- Acceptance: open preview with v=39, confirm actual V39 heading; export identical script and audio, send WebM and V39 JSON. Compare V31 and rejected V37; require actual movement, gesture accuracy, correct speech assignment, visual quality. No claimed artistic improvement without comparison.


## V38 — long-film acceptance checkpoint (2026-11-29)

- Renderer stays V37; V38 is acceptance testing, not another graphical effect. Independently reconstructed 74 bridge replacements from V16–V37 and parsed final JS after stripping ESM imports/exports: PASS. Replayed 54 audit replacements: PASS. Actual reconstructed audit passed 2700 synthetic frame proofs across 30s and 60s at 30 FPS, 18 assertions including resumed vs uninterrupted equality and rejection of corrupted reports/checkpoints. New tests/ara-v38-acceptance.mjs is called by preview installer after V37; it also accepts --report <JSON> to check real V37 reports. Its thresholds are engineering acceptance gates (including 0.15 m same-location positional jump), not artistic certification.
- Rechecked owner V31 WebM: VP8 720x1280, 30 FPS, 219 decoded video frames, Opus, 7.300 s. V31 report: 219 post frames, 6 critic warning frames, 29 missing pointing-target frames, 0 silent-mouth violations, 0 unavailable speech frames.
- Full npm test, Cloudflare dry-run and actual V37 GPU/mobile export: BLOCKED locally (git and preview host DNS resolution failed); GitHub combined status empty. No confirmed deployment or real 30–60s video. Production untouched. Source checkpoint f1cd31b.
- Owner acceptance: open preview /video-editor/?araPilot=1&v=37, verify actual V37 heading, export original short regression first and a separate 30–60s film with narration, pointing, walking, explicit quoted speech, role change and reaction. Supply WebM and corresponding V37 JSON; compare visual quality, voice, continuity and elapsed export time. Do not advance graphical versions or merge production until tested.


## Ara Cine V37 — cross-cut continuity (2026-11-29)

- V37 replays planar route planning from the first contiguous beat in the same environment with the same two actor identities, including reordered cast. Each current scene uses a deterministic X/Z/yaw starting pose and its existing travel solver; independent of previous frame render order, without retaining additional loaded scenes. A location or cast change resets continuity. Y calibration, skeletal pose continuity and contact choreography are not solved. Adds preference for a shared wide establishing frame in eligible interaction beats and bounded listener head gaze during explicit conversation. Mouth gate unchanged. QA records per-beat start and last measured actor positions.
- 11 source logic fixtures PASS; mock-route replay for identity permutation, cache and direct seek PASS. Four new bridge replacements checked against previous patches; expected full installer chain 74. Actual GLB travel replay, GPU, full npm/Cloudflare build and Android NOT TESTED. Last physical acceptance V31. No production merge or paid resources. Code checkpoint c2206f4.
- Next V38: stop accumulating features; verify physical phone export for short original regression and a 30–60 second multi-episode film. Compare actor IDs and X/Z endpoints across same-location cuts, silent-mouth violations, target alignment, garment report, and artistic quality. Do not claim 8/10 until visually accepted.


## Ara Cine V36 — scene-local cinematic light (2026-11-29)

- Reuses existing three directional lights, hemisphere light and HDR environment. For interiors, fixed side key based on authored character slot yaw and original light side, opposite-side fill and back rim, bounded intensities and shadow bias; outdoors preserves authored directions. No extra shadow map, render pass or dependency. Per-episode report stores actual selected light settings. Does not implement volumetric scattering. V26 postprocessing retained.
- V36 source module numerical tests: 81 assertions PASS, three new bridge anchors checked against V35, expected full installer chain 70. Actual npm test, full Cloudflare build, GPU and physical Android acceptance NOT TESTED. No artistic score improvement claimed. Last confirmed phone export V31, 219 frames. Production unchanged; code checkpoint 7ace303. Next V37 character continuity and V38 physical acceptance.


## Ara Cine V35 — hair and skin surface refinement (2026-11-29)

- V35 tags the attached MakeHuman hair root, refines visible skin/hair PBR materials, reduces excessive hair reflections, bounds skin normal strength, and supplies two optional deterministic 64x64 roughness maps only where authored roughness maps are absent and UVs exist. Preserves original albedo, normal/alpha textures, transparency, rig and geometry. Maximum additional raw texture data 32 KiB excluding mipmaps. No new dependencies or paid resources. Per-episode report includes material and map counts.
- V35: 23 source-level numerical/mock-material assertions PASS; three new bridge anchors checked against previous source and expected full chain count 67. Actual full build, GPU image, Android and artistic acceptance NOT TESTED. No new hair strands or skin geometry, no subsurface scattering. V32–V35 remain unverified visually; last confirmed phone export V31 (219 frames, no measured narration mouth violations, 29 missing pointing-target frames). Production unchanged. Code checkpoint b38991c. Next V36 lighting; V37 continuity; V38 physical acceptance.


## Ara Cine V34 — garment clearance (2026-11-29)

- Owner physically confirmed V31: 219/219 frames, 219 HDR post frames, no measured silent-mouth violations or missing speech proof, 29 target-missing frames in pointing episode, 6 critic warning frames. Visual assessment about 4.9/10, skin/clothing intersections and plastic-looking hair remain. V32–V34 physical acceptance NOT TESTED.
- V34 adjusts opaque cloth vertices in bind geometry only when nearby skin surface normals and bone weights agree, with a maximum 12 mm offset. No skin deletion, no change to rig, indices, UVs, morph targets or animation. Per-actor report records eligible/adjusted vertex counts. Ten synthetic numerical cases PASS in JS; five new bridge markers checked against prior patches; full 64-anchor chain and actual two GLB invariant tests scheduled in preview installer, NOT TESTED locally. Visual clipping reduction is NOT TESTED; deep and pose-dependent intersections may remain. No cloth physics. Production unchanged. Code checkpoint 3ddab39.
- Next: V35 hair and skin appearance; validate physical Android export before production merge.


## Ara Cine V31 — cumulative QA checkpoint (2026-11-29)

- Last physically confirmed owner export remains V24: 219 frames at 30 FPS, four episodes; owner reported folded pose, missing point gesture, weak surprise and unwanted narration lip movement. V25 adds conservative explicit-quotation speech gating, ordered gestures and reactions. V26 adds optional HDR grade/depth blur with direct 3D fallback. V29 adds geometric camera critic and sparse pixel statistics. V30 adds bounded bone-height correction and target-aware head/arm adjustments, not foot IK. V31 measures actual jaw/viseme morph weights of both actors per frame and reports checked, unavailable and silent-mouth violation frames; validates checkpoint counter consistency. No new paid resources. HumanForge and Spark remain separate experiments and are not active in this preview.
- Independent source-level JS tests from repository modules: V25 narration/gesture assertions PASS, V26 six budget assertions PASS, V29 9 critic fixtures PASS, V30 14 arithmetic/eligibility assertions PASS. Replayed 55 bridge patch anchors PASS. V31 synthetic 30-frame audit/resume PASS (one injected silent-mouth violation, one unavailable sample, inconsistent checkpoint rejected). These are not real GLB/GPU tests. Full npm test and cloudflare:check BLOCKED locally: git and preview URL DNS resolution failed. GitHub combined status had no statuses. Cloudflare publication and physical Android V25–V31 NOT TESTED. Production untouched.
- Acceptance: open /video-editor/?araPilot=1&v=31 on preview, confirm actual V31 label, export original V24 narration/script and a separate explicit-dialogue test. Inspect video and JSON v31 (all frames checked, speechUnavailableFrames=0, silentMouthViolationFrames=0). Assess gestures, reactions, camera, foot drift and measured postFrames; report actual elapsed render time. Do not merge into unified-cloudflare or claim artistic success before acceptance. Source checkpoint e24e17c.


## Ara Cine V24 — optional Recast offline navigation bake (2026-11-29)

- Starts from V23 840fbec. Integrates build-only pinned @recast-navigation/core, generators and wasm 0.43.1 (MIT) in a temporary npm prefix with scripts disabled. Recast builds navmesh from floor cells with prop bounds excluded; queries deterministic destinations around the two authored slots for 15 environments, validates each route against inflated actual prop/partner boxes and scene margins. Browser uses only generated path catalog, arc-length sampling and look-ahead yaw; validates against actual loaded geometry and reserved partner path, falls back to V18 straight route if no candidate. No WASM shipped to phone. Runtime proof includes source and waypoint count. Build-only dependency failure explicitly marked BLOCKED via /integrated-pilot/recast-v24-status.json and safe V18 fallback; do not report Recast active from build success alone. Local npm DNS EAI_AGAIN prevents actual Recast execution. Synthetic path adapter: 27 accepted detours, 27 rejected direct collision paths, 8127 sampled positions; actual Recast build, full npm test/dry-run, phone render NOT TESTED locally. No dynamic crowd simulation, foot IK or route continuity across cuts. No paid resources. Production unchanged.


## Ara Cine V23 — pinned Three-ws-motion solver (2026-11-29)

- V22 46eba93 checkpoint. Vendored actual Apache-2.0 upstream @three-ws/motion 0.1.0 runtime, commit ffdc48ec9db88c144cdd3e63fa7f9621785f3341, in 9b2b6ac; license copied into public pilot assets. Six procedural gestures (wave, point, think, shrug, nod, shake) selected by explicit Russian text patterns, disabled for active locomotion. Canonical source pose sampled at absolute time, direction-only transfer to Ara upper/forearm segments and head, conservative rotation cap and smooth entry/exit; no canonical root translations, finger or lower-body edits. Included in V22 camera's five pose samples. Tested actual upstream source modules in JS: six deterministic compiled clips, 132 quaternion tracks and 2574 unit quaternion keys. Added CI test for 65 actual LOD1 skeletons x 6 gestures x 4 poses (1,560) with no lower-body/position edits and deterministic repeats; NOT run locally. This is not arbitrary language-to-motion, whole-body IK, contact or exact hand placement; gestures on actor 0 only. Full npm test, dry-run, GPU rendering, Android and artistic acceptance not run locally. Production unchanged. No paid resources.


## Ara Cine V22 — first external-tech-inspired director experiment (2026-11-29)

- Starts from V21 fbce4b5, confirmed physical 29.9-second Android export, artistic assessment 4.2/10. Replaces the proposed incremental graphics-only V22 with a new director experiment. Reviewed Idea to 3D `jackywest/idea-to-3d` commit `9bb6749610223cd0ffc009abee38fc3bc62f3716`, MIT, `skills/idea-to-3d/template/src/cine.js` (shot motivation, multi-time pose sampling and stable offset). Independently implemented equivalent approach atop Ara V17 camera; no third-party source or models copied, no network calls. Reviewed three-ws-motion `nirholas/three-ws-motion` commit `ffdc48ec9db88c144cdd3e63fa7f9621785f3341`, Apache-2.0; not integrated, canonical skeleton retargeting remains a separate task. Cine V22 divides longer episodes into motivated coverage, samples five actual skeletal poses per shot before drawing, evaluates fixed-angle candidates, uses chosen orientation and framing through the shot, tracks actor, permits modest validated push-in, records fallback; if no safe fixed candidate at a frame uses existing adaptive search. Synthetic checks: 420 shot plans, 2100/2100 accepted pose samples, deterministic repeat. Added CI regression; no actual GPU preflight image scoring or multimodal critic, no imported upstream runtime, no confirmed visual improvement or new Android benchmark. Full npm test and Cloudflare dry-run not executed locally; preview build pending. Existing cast, animation, audio and export maintained; no paid resources or production changes. Next: check physical V22; integrate motion solver only after bone mapping and contact verification.


## Ara V21 — export audit and recovery (2026-11-29)

- V20 checkpoint 8c2bf59. Local CRC verification of all 13 original/pinned ZIPs PASS, SHA-256 values matched installer pins. V15 actual owner WebM rechecked with ffprobe: 720x1280 VP8, 30 FPS, 11 seconds, mono Opus 48kHz, 5,760,536 bytes. This does not establish V20/V21 video quality. Fixed Ara partial resume to load Ara engine rather than legacy Human V2; incremented offline exporter version (old checkpoints not migrated), isolated V21 drafts, distinguished film filenames, added downloadable per-episode JSON audit (frame identity/time, counts, camera warnings and blocked travel counts, no narration text or audio) retained across checkpoints. JS logical tests: 3210 frames, 21 checkpoint restores, 8 rejected corrupt proofs/checkpoints. CI regression added; full V21 build, browser recovery and physical Android film 30–60 sec NOT TESTED. No full production merge: MP4 for Ara, quality target, actual phone render time/memory, accurate phonemes, garment clipping and contact still need acceptance. Stable production unchanged; no paid resources. Cloudflare Pages unrelated failure remains; Workers status separately checked.


## Ara V20 — PBR microdetail, ambient occlusion and light balance (2026-11-29)

- V19 b8f410c Workers golosovaya preview success. Local source GLB JSON audit of 65 LOD1 models: 1367 material records, all 65 skin albedo textures present, no original skin normal maps (V9 already adds external maps to the two original actors). 14 existing Poly Haven AO maps in pinned V13 archive now connected to surfaces. Adds two deterministic 64x64 tiled normal maps at runtime for skin and recognized textiles only when an authored normal is absent, preserves original albedo, existing normal maps, transparent materials and non-textile metal/leather; reduces artificial reflectivity, adjusts skin-overlay depth settings, balances HDRI/key/rim/hemisphere exposure and adds one restrained fill. Outdoor scenes extend existing terrain below the original plane with proportional UVs, not new geometry assets or new obstacles. JS synthetic tests: 8192 normal texels, 40 light budget cases, 26 material classifications/settings. Actual-catalog Three.js regression for 65 actors and 15 environments added to CI, not executed locally. No new paid APIs or archives. Full build, GPU render, physical Android, artistic quality, fabric intersections, precise skin subsurface scattering and texture UV appearance NOT TESTED. No claim of 8/10 realism; no clothing mesh or simulation repair. V15 timeline, V19 face and audio mux preserved; stable production unchanged.


## Ara V19 — caption-timed visemes and scene emotions (2026-11-29)

- V18 checkpoint 2654d4d. All 65 local LOD1 GLB JSON morph dictionaries inspected: 34 common named morphs including 14 viseme shapes; Russian heuristic uses 13, TH reserved. Uses existing caption clock (SRT when supplied, otherwise approximate script timings), weighted grapheme sequence and smooth adjacent viseme blends, real narration envelope as speech gate, six emotion profiles with reduced listener intensity, existing blink and gaze retained. Does not analyze speech phonemes, infer exact phoneme timing, or change audio. Speaker remains actor 0. Tests in JS on synthetic morph object: 10800 samples, bounded weights and silent/listener closure; actual GLTFLoader test across 65 actors and 23400 face samples added to build but NOT run locally. Full preview build, GPU appearance, audible lip-sync accuracy and Android export NOT TESTED. No new binary assets or paid service. Stable production unchanged. V18 publication status checked separately.


## Ara V18 — bounded forward locomotion (2026-11-29)

- V17 checkpoint 26cde6e. V18 introduces actual XZ root translation for 17 explicitly listed forward locomotion loops, using nominal speed estimates, deterministic analytic acceleration/deceleration and distance-based animation phase, idle blending when stopped or blocked. Routes selected from straight rays against inflated prop/building AABBs, floor/terrain margins and the other actor's start/swept route; no route when initial slot is blocked. Facing follows path, V17 camera tracks actual moved pose. Retains existing two-actor scene, global voice clock, V16 standing fix and V15 frame proof; adds travel state to proof and updates director warnings. Synthetic tests checked 192 routes (144 movable, 48 blocked) and 32448 sample positions, monotonic progress, clearance and deterministic repeat. Added actual-catalog CI test for all 15 environments, four actors and 10,860 samples, not run locally. No navmesh, curved route, calibrated mocap root displacement, foot IK, terrain height adaptation, exact mesh collision or continuity across cuts; slipping is possible. Full build, GPU/Android, audio/video quality NOT TESTED for V18. No new binaries or paid services, stable production untouched.


## Ara V17 — adaptive face-aware camera and enclosed rooms (2026-11-29)

- V16 checkpoint 09b5dd6; prior supplied V15 Android footage shows rear-facing closeups, overwide shots, visible open room boundaries. V17 computes face direction from actual animated eye/head bone positions, evaluates camera candidates against conservative prop AABBs, floor/ceiling-derived interior bounds and projected head/body points; prefers front-facing unobstructed shots, falls back to closer framing if wide shot cannot fit. Candidate evaluation deterministic, but may switch angles within a shot; exact mesh occlusion and smooth camera trajectory not implemented. Restores authored ceiling and adds matching front wall where missing, using existing assets. Proof records actual shot, framing extent, facing and occlusion estimate; non-accepted best candidate is explicitly recorded, not asserted as perfect. Local synthetic camera geometry cases exercised; added 270 actual-rig/environment geometry checks for cloud CI (not run locally). Full build, GPU framing, Android performance, visual appearance NOT TESTED. Existing audio, episode timing, animations, production unchanged; no new binaries or paid services.


## Ara V16 — standing clip lower-body stabilization (2026-11-29)

- V15 53cddfb Workers golosovaya preview success; owner supplied 11-second voiced physical Android film with multiple scenes, visible exaggerated leg spread in conversation clips. V16 retains upper-body quaternion tracks unchanged for 38 eligible standing/dialogue/gesture/emotion clips and substitutes pelvis/leg/foot tracks from each character's existing Idle clip; preserves V4 calibration, original meshes and all active lower-body motions (including jogging, walking, crouching, dancing, seated actions). Local bundled Three.js GLTFLoader and V5/V4 sampler (mock texture decode, V12 world-delta math) checked all 65 LOD1 models, 38 eligible clips at 4 interior times: 9,880 paired samples; excessive foot separation (foot distance / hip-head distance >1.4) 1170→0; maximum ratio 1.8620→1.0487, mean 1.0297→0.9075. This is a custom stance metric, not proof of realistic anatomy, fabric, collision, joint limits or GPU render. Added exact-runtime CI regression; full patched npm test, dry-run, actual Android V16 and GPU appearance NOT TESTED locally. No new binaries, no paid resources, no changes to audio mux, film timeline or stable production. Facing direction, dynamic camera, locomotion/contact and full joint constraints remain future work.


## Ara V15 — sequential multi-episode WebM export (2026-11-29)

- V14 commit 2b9040e Workers golosovaya preview success. V15 adds an explicit whole-film WebM button after narration upload and rule-based storyboard generation. Serial export uses the existing frame encoder, global audio-energy clock and V7 Opus mux; per-frame episode selection, local animation/camera time, exact frame proof (cast, motion, location, camera, episode and global time). Reuses one WebGL renderer, disposes previous scene assets before loading the next, restores manual preview after export. Hard cuts; ordinary preview remains single-scene; no actual contact, travel, lip phonemes or multiple narrator tracks. 6–60 seconds, bounded by existing WebM size and memory limits; load failures are explicit. Timeline logic directly tested on synthetic intervals (see tests); new actual-catalog regression added for CI. Full patched build, physical video, memory use, audio continuity and scene appearance NOT TESTED. No new binary upload, no paid service, stable production unchanged. Previous preview checkpoint retained in Git history.


## Ara V14 — Automatic Director asset adapter (2026-11-29)

- V13 e607775 Workers golosovaya preview success; no physical V12/V13 video supplied. V14 connects existing rule-based MotionDirector semantic beats to the real V11 cast/V12 motion/V13 environment catalogs, validates identifiers, preserves role and location continuity where recognized, marks unsupported actions, approximate locations and in-place locomotion. UI generates all storyboard beats, lets owner select one, populates the real existing cast/motion/location selectors and a new camera mode; one-click reload applies that episode while preserving script/duration via sessionStorage. Uploaded audio must be reloaded after changing selection; recommend selecting first. Actual rendering still one scene/two actors/one narrator for entire clip; no multi-scene execution, accurate contact, costume selection, phoneme alignment or natural-language AI understanding claim. Camera selector auto/wide/medium/portrait is wired to the actual V13 renderer and export proof. Original audio mux and uploaded binary assets unchanged. Added tests against real catalogs and existing director, full CI/Workers build, physical and browser QA NOT TESTED. Production untouched.


## Ara V13 — modular Poly Haven environments (2026-11-29)

- V12 commit 64adc74 Workers golosovaya preview success; no V12 physical export supplied. Prepared three pinned environment ZIPs from supplied polyhaven-cinematic-library.zip (exact source hashes checked for binary assets, 42 selected GLBs mostly LOD1, 85 PBR map files decoded via PIL, 10 HDR headers validated, source CC0 notice preserved and official Poly Haven license checked https://polyhaven.com/license). Three packs contain 223 source/metadata files plus per-pack manifests. Local Three.js GLTFLoader test: all 42 model scene graphs loaded (mock embedded image decode), all 15 modular environments assembled, 156 prop placements with shared geometry and finite bounds. 41 distinct props referenced by scenes, 42 in catalog. 75 camera points and interaction metadata preserved for future director; current renderer uses two slots and three adaptive shots, not all camera points. Manual location selection, on-demand loading of selected models and PBR maps, one recommended HDRI, light presets and outdoor fog. Glass uses transparent approximation; ceilings omitted for camera access. Full HDR decoding regression added, not executed locally, GPU/lighting/framing/Android visual QA, full patched build and deployment NOT TESTED. Existing voice export unchanged; V12 retained if three packs incomplete. Main production untouched. No automatic scenario location selection, contacts or scene transitions yet.


## Ara V12 — shared motion library (2026-11-29)

- V11 physical export checkpoint b2e3898. Prepared pinned optional archive ara-v12-motion.zip SHA-256 991687a9df4c764f572475b0297ad264d95cba09e0a010b72d18984e639fe787; 113 source Mixamo GLB SHA verified, shared bind rig, world quaternion deltas resampled at approximately 30 Hz. 112 unique rotation payloads (two CMU idle entries equal). 44 Quaternius, 27 KayKit, 42 CMU catalog entries, supplied licenses retained; official CMU mocap.cs.cmu.edu permits inclusion in commercial products, prohibits direct resale even converted. No standalone sale. Acknowledgment: data obtained from mocap.cs.cmu.edu, NSF EIA-0196217. Local actual Three.js loader test of 452 motion/rig combinations across four actors (113 each), three samples with repeated-time equality; mock image decode, no GPU or contact QA. Runtime loads only selected clips, converts into target local quaternion tracks, retains V4 calibration and V10 hands, manual two motion selectors, fade-in from Idle and loop/hold flag; export frame proof includes motion selection. Rotation-only: no root/pelvis translation, foot lock, furniture contact, automatic choreography or accurate full locomotion yet. Existing audio mux unchanged. New cloud build and Android visual/audio QA NOT TESTED; exact archive upload required; V11 preserved without it. Production unchanged.


## Ara V11 — full 65-character mobile cast (2026-11-29)

- V10 physical export checkpoint 2a3b3e1. Locally prepared all 63 additional original Ara LOD1 models with four existing Quaternius clips, 52 mapped bones each (252 model/clip bindings, not 252 distinct motions); original mesh, material, skin, node and image data unchanged. Source checksums matched supplied Ara manifest, source license notices preserved (independent provenance review pending). Local actual GLTFLoader test with mock image decode: 63/63 and 1764 sampled deterministic poses PASS; no GPU, texture appearance or mesh collision QA. Six pinned ZIPs, 11+11+11+11+11+8 models, all below 14 MB; complete set required for V11, otherwise V10 preserved. Two manual cast selectors; reload selects only chosen two GLBs, draft isolated by cast, original hair and skin maintained for additional characters, V8/V9 enhancements only on original two. Camera adjusts for different head heights; no automatic casting, new animation library, outfit swaps or multi-scene directing yet. Existing audio encoding unchanged; frame proof checks selected cast. Preview only. New full cloud build, browser smoke and physical Android NOT TESTED; archives still need upload. Stable production unchanged.


## Ara V10 — hand articulation, continuous acting and room staging (2026-11-29)

- V9 physical Android WebM supplied; V9 checkpoint bbe68ab remains available in history. V10 uses the four exact existing Ara GLBs and assets already uploaded, no new binaries. Wrist local deviation constrained to .42 rad from original authored pose; mild finger flex calculated from palm geometry, not a new mocap library. Local real GLTFLoader numerical test (mock image decode) 976 poses, max wrist deviation athletic-man .5841→.42 rad; businesswoman .5001→.42 rad; same-time wrist output deterministic. Added stronger cloud regression on all bone rotations and continuous Talk/Idle blend; Nod enters and exits smoothly. Existing sofa, shelf, plant, armchair, table, tea set and lamp repositioned using measured original bounding boxes; camera and fill light revised. Mesh clipping, garment cuffs, physical collisions, full cloud build, real GPU and Android visual QA NOT TESTED. No new motion clips, no wardrobe replacement, no audio export changes, no stable production changes. Source anchor checks retained.


## Ara V9 — MakeHuman skin/eye materials and deterministic gaze (2026-11-29)

- Owner V8 physical export confirmed voiced 720p/30fps. V9 optional archive `ara-v9-materials.zip` SHA-256 `2478be8acdab0bf21a31b525eb44d187e2cccba3be83bb69252f01b9c85101c9`: original Aksel skin normal map 1024×1024 and two Bobby_03 iris maps 512×512; exact three source hashes verified against supplied MakeHuman SHA list; source manifest labels CC0. Original skin albedo retained, normal strength .16; eye colors hazel/amber chosen for visual contrast. UV atlas visually compared; GPU mapping/skin shading and independent source license verification NOT TESTED. Added bounded deterministic eye bone rotations, temporal speech-energy smoothing and restrained mouth smile; no phoneme or gaze-target tracking claim. V8 hair and V7 audio code retained. Added four-rig regression and pinned archive intake, not run in remote checkout yet. Full npm/Cloudflare and Android QA NOT TESTED. V8 remains when archive absent; production untouched. No hand/wardrobe or environment changes in this stage.


## Ara V8 — MakeHuman appearance intake (2026-11-29)

- V7 Android owner WebM confirmed 720x1280/30 FPS, 186 frames, Opus audio. V7 remains checkpoint. V8 optional `ara-v8-appearance.zip` (SHA-256 f5fe48a40e8b382f638c7e67b6476b24f9039ddd75763f61bb7ec39d92206c78) contains four actual GLBs adapted locally from culturalibre_hair_05 and rehmanpolanski_hair_bun_brown from the supplied MakeHuman archive; original source SHA and CC0 attribution in manifest. The geometry is head-local, with preserved UVs and images, transformed positions/normals and measured scalp-bound alignment. On exact four Ara GLBs, local Three.js GLTFLoader (mock image decode) tested 976 sampled poses; attachments follow the Head bone, original hair hidden, original morph entries preserved. Not a mesh intersection, GPU texture, license provenance or artistic QA result. New installer verifies exact archive and target hashes, hashes added runtime and assets, tests four attachments before build. V7 stays unchanged if second ZIP absent; owner must upload binary archive to preview branch root. No changes to audio export or stable production; skin/eye mesh replacement, hand correction, full catalog admission, visual Android QA pending. No paid services.


## Ara V7 — real Voice Studio input and Opus packet clock (2026-11-29)

- V6 owner screenshot: `Ara: incomplete audio timeline`. Exact device packets unavailable. V7 removes fixed demo WAV playback/export and fixed script restrictions; uses actual chosen voice/clone WAV/MP3 via existing same-origin `video-import` bridge or user file, with duration 6–60s. Parent iframe opts into Ara when root query araPilot=1; standalone links to working Voice Studio. No new provider or paid API, no cross-origin voice transfer. Preview synthesis/auth may be disabled, so download/upload is supported. One scene, two actors, one narrator; audio-energy jaw movement is approximate, not phoneme lip sync or speaker diarization. Opus timestamps rebuilt from packet TOC durations, one final flush, pre-skip and trailing discard padding; strict total-samples validation remains. Regression tests added; device packets, actual browser encoding, cloud build, physical audio QA NOT TESTED. Original binaries and production branch unchanged.


## Ara V6 — preview audio and explicit voiced export (2026-11-29)

- V5 Workers preview build succeeded; owner reported no sound without providing V5 video. Original mono 6s WAV independently inspected locally: mean -20.5 dBFS, peak -5.4 dBFS. V5 only inserted speech in offline mux; start/stop preview used user voiceAudio, which is intentionally absent for fixed pilot. V6 attaches a separate native Audio element to pilot preview, seeks with preview, pauses on stop, uses audio clock while playing, provides direct WAV check and a native video player for finished WebM, explicit voiced/silent filenames and status, disables legacy real-time recorder and server MP4 buttons for pilot, bumps caches and draft namespace. Existing Opus encoder/mux unchanged. Exact cause of user's exported file (if any) unknown until actual V5/V6 file inspected; new build and device playback NOT TESTED. Main branch unchanged.


## Ara V5 — restrained acting, closer portraits and native WebM speech (2026-11-29)

- Owner accepted V4 artistic progress; preserved commit d709fbf and bind calibration. V5 preview-only patch blends Talk with Idle, moderates smile, delays and softens listener nod, adjusts hair/eye reflection, and moves portrait cameras closer. Fixed six-second scenario only. Existing supplied 6-second mono WAV and supplied phoneme timings reused; phoneme alignment is not independently confirmed. Optional silent=1 remains available. Browser AudioEncoder Opus + two-track EBML mux, original video-frame count/checkpoint guards retained; unsupported audio codec fails explicitly, not silent substitution. Real WAV resampling and synthetic EBML regression added; full cloud build, Android AudioEncoder, actual audiovisual render and visual QA NOT TESTED. No new binaries, no paid service, stable production untouched.


## Ara V4 — bind-pose calibration and cinematography (2026-11-29)

- V3 physical Android video: 720x1280/30fps/6s/180 unique frames, artistic FAIL. Actual source/target bind poses inspected: source arms horizontal, Ara arms already bent/down; world delta transfer double-applied the arm bend. V4 adds direction and palm-plane calibration of 12 bones using measured common source bind vectors from the four clips. Finger and toe authored local pose retained; no mesh edits. Local actual Three.js GLTFLoader test on all 4 Ara GLBs: 976 sampled poses across 4 clips and 4 models/LODs; positive wrist lateral separation >0.05 m and foot spread <0.60 m for standing clips, <0.71 m for walk; deterministic seek. This is not a collision, foot-lock or visual test. For athletic-man LOD1 min Idle wrist side -0.115 -> +0.298 m; standing max foot separation 0.750 -> 0.587 m. Added actual-loader regression in preview build. V4 adjusts furniture placement, omits school chairs, lowers exposure/light intensities, enables shadows, widens two-shot and adds two portrait cuts. GPU performance, framing and artistic quality NOT TESTED. Archive pinned and original binary hashes unchanged; reviewed runtime overrides hashed after original archive validation. Stable production untouched.


## Ara V3 renderer dispatch repair — 2026-11-29

- Physical screenshot confirmed V2 UI and fixed input but black canvas with legacy `3D scenery is still loading`. Root cause found in actual `motion-3d.js`: its prototype wrapper intercepts all asset3d draws before the patched MotionEngine.draw Ara branch. Preview post-install patch now forwards Ara plans to the core draw first, leaves all legacy plans unchanged, backs up the extra source file, bumps JS cache versions and sets correct six-second timeline label. Added a mock dispatch regression test and syntax gate. Pinned ZIP and its source hashes unchanged. Full cloud build and physical visual QA NOT TESTED. Production unchanged.


## Ara dedicated preview entry — 2026-11-29

- Owner screenshot showed restored 18-second legacy scene and `3D scenery is still loading`; Ara fixed six-second gate was not active. Kept pinned ZIP unchanged and added a post-install UI patch on preview build only. Explicit `?araPilot=1` now automatically sets Human V2/Ara, exact fixed script, 6s, 720p; isolates IndexedDB, skips old automatic draft restoration, disables edits/imports of fixed pilot inputs, marks the UI ARA PILOT V2, and changes cache versions. This is a silent fixed test, not arbitrary scenario generation. Build syntax gate and existing npm tests retained. Remote asset URL could not be independently inspected; physical render, new build and publication NOT TESTED. No changes to production branch.


## Ara preview build repair — 2026-11-29

- Owner provided actual Workers build log for af826fb. Archive SHA, original source anchors and payload verification PASS; installer applied successfully. npm test stopped at video-editor-reliability.mjs because the loader now uses a versioned query string. Updated the regex to accept a versioned URL without removing the 120-second bound. Updated two stale renderer version assertions (14 → actual 15). Human V2 regression now tests exact reconstructed assets in a temporary directory via the existing SHA-256-checked assembler rather than the known truncated source placeholders. All structural and size assertions retained. No changes to the pinned ZIP or its seven source hash anchors. Full rerun and deploy NOT TESTED; new Cloudflare build must confirm. Stable production untouched.


## Ara pilot — pinned ZIP intake prepared (2026-11-29)

- Preview branch only. `npm run build` uses the previous build if `golosovaya-studio-ara-pilot.zip` is absent. Upload the exact reviewed ZIP (SHA-256 `63ce75be00f81d325d9e4404d28d1226edde42cec903d0ad43d11e4e343b9562`) to the repository root of `fix/human-v2-android-pilot`. The new launcher verifies archive, safe paths, original seven source blob hashes, and payload hashes, then applies the installer, runs `npm test` and existing build, restoring sources afterwards. No ZIP is served as a static asset. The production branch is unchanged.
- Local archive verification PASS, 57 payload hashes PASS, Python/JS syntax PASS. Full patched build, Cloudflare publication, browser/Android and artistic QA NOT TESTED. Direct GitHub network in container unavailable; GitHub connector cannot upload local binary archive directly. ZIP not yet uploaded. Do not merge into production. See docs/ara-pilot-upload.md.


## KayKit → Human V2 — opt-in rotation-retarget pilot (2026-11-29)

- Implemented original rest-world quaternion retargeting from KayKit Medium to 18 exact Human V2 bones. Numerical QA executed using actual Anton LOD1 and three imported GLBs: Idle_A → ExternalIdle (33 samples), Walking_A → Walk (33), Running_A → Run (25), Waving → Wave (65); all four have normalized finite quaternions and varying tracks. Original skin, meshes, animation prefix and binary prefix preserved. Rotation only; source translations, finger animation, foot-contact correctness and retarget artistic QA are NOT TESTED. Existing procedural IK and root control still run after clip sampling.
- Cloudflare build now derives separate Anton motion GLBs from both imported wardrobe LODs. The isolated preview can select them using `/video-editor/?externalMotion=1`; default path remains previous wardrobe candidate. Existing actor animation mixer reads new Walk/Run/Wave/ExternalIdle clips. Only Anton, not general director catalog admission. Full npm suite, actual build/serialization on LOD0, deploy, physical Android and visual result NOT TESTED. Do not merge into production. No paid resources.


## External resource intake — 2026-11-29

- On isolated Android pilot branch, added five original CC0 CharacterCreator clothing GLBs (dress, hoodie, shorts, skirt, T-shirt) and four KayKit Character Animations 1.1 CC0 GLBs (General, MovementBasic, MovementAdvanced, Simulation). Source bytes and Git blob SHA matched during transfer; 53 animation entries including four repeated T-Pose entries were read from their actual GLB JSON. No new body models or hair imported. No third-party code copied.
- Added unified source catalog, pinned source commits, license evidence, build-time strict Git SHA/size/GLB checks and regression tests. The new assets remain quarantined in vendor; not delivered to browser or selected by director. Existing Anton wardrobe pilot unchanged. KayKit 23-bone skeleton is NOT equivalent to MakeHuman 53-bone skeleton; retargeting, contact and visual QA are pending. Full npm test, build, deploy and physical Android: NOT TESTED. Do not merge until acceptance. Stable production unchanged.


## External CC0 wardrobe pilot (2026-11-29)

- Owner rejected procedural clothing and requested importing real ready-made resources. Imported original CharacterCreator shirt, jeans and boots data, pinned upstream commit 852e48f316b90a0937234886630e4fb4cdfd1f78. Each binary Git blob SHA equals upstream. Upstream LICENSE-NOTES explicitly dedicates exported GLBs to CC0; no upstream GPL source code included. Original 40 GLBs untouched. Build now derives Anton LOD0/1 with actual imported meshes, UVs and embedded base-color textures. Maps exact 53 bone names and rigid bind matrices; preserves original skeleton/animations/face morphs, conservative clearance and skin masking. Uses base garment geometry (upstream optional custom morphs not applied). Tested transform against real Anton LOD1; LOD0 and serialization gated by build. No cloth simulation or guaranteed fit. Full npm suite, deploy, physical WebGL and visual quality NOT TESTED; do not merge. Other characters, external animations and new body candidates remain pending.


## Anton independent tailoring candidate (2026-11-29)

- Previous skin-derived outfit was rejected by owner. Replaced it with independent parametric loft meshes for torso, sleeves, collar, cuffs, waist, trousers, boots, soles, placket and buttons. Generated smooth ring surfaces, hem return lips, restrained folds, independent materials and normalized four-weight transfer from actual skin samples. Masked covered underlying body triangles, not painted as garments. Modern and historical-inspired outfits are built separately at both LODs; only modern is wired into pilot. Smoothed face shading normals across UV seams, preserved identity and 7 original face morph channels, added fine scalp ridge geometry and pilot eye tracking/blink. Anton requests LOD0 for facial morphs; mobile memory/quality requires physical verification.
- Actual LOD1 binary processed successfully for both styles: original binary prefix, joints and animations preserved; generated meshes validated structurally. Full LOD0 and GLB serialization verified during Cloudflare build if successful. Independent tailoring is still procedural and has no physical cloth simulation; clipping under poses, seam appearance, eye motion and actual quality NOT TESTED. Other 19 characters not changed until Anton accepted. Original GLBs/manifest and stable production unchanged. Do not claim stage 1 or 8/10 complete.


## Anton fitted geometry QA candidate (2026-11-29)

- Visual pass 1 Android export succeeded but clothing still defective. Actual Anton LOD0 and LOD1 GLB metadata inspected; clothing boundaries and original cut shells are unsuitable. New build-time experimental derivative for Anton only reconstructs fitted shirt, trousers, shoes and sole from anatomical triangles; splits indices by region, offsets interior cloth vertices without moving shared boundaries, retains original skin weights, bones and morph accessors, removes two old shell nodes, enlarges authored iris/pupil/cornea by 24% and reduces cornea transmission. This is a close-fitting approximation, not independent tailored fabric or shoes. Original GLBs and strict manifest untouched. Loader selects anton-qa-lod0/1 only in this preview branch.
- Actual LOD1 binary transform checked in connector: triangle conservation, nonempty regions, original binary prefix, skeleton and animation data retained. LOD0 full geometry transformation is gated by build; both derived assets report hashes at /human-v2-assets/anton-qa-report.json. Full suite, deployment, real WebGL and artistic improvement NOT TESTED. No claims of 8/10. Do not merge before QA.


## Human V2 visual pass 1 (2026-11-29)

- Owner delivered six-second 720x1280 30fps WebM with 180 frames from isolated `67df800` preview. Physical export succeeded; visible clothing defects, noisy skin, eyes and framing remain. Artistic quality NOT accepted.
- Candidate isolates Human V2 authored materials from Rocketbox material/wardrobe logic, reduces skin noise and post grain, adds a reversible 3 mm normal offset to cloned skinned garment shells (not a geometry rebuild or cloth simulation), tunes eye reflection, and pulls camera out to show the forward step. Gaze targets actual camera position; eye rotation is not independently implemented. Original GLBs unchanged.
- Parameter checks and JS parse PASS in connector environment. Full npm suite, deployment, physical retest and visual improvement NOT TESTED. Stable production untouched. Garment cut/weight defects may still need Blender-level correction; do not claim clothing fixed until actual rendered inspection.


## Android pilot export world routing (2026-11-29)

- Owner screenshot from isolated `254926e` preview: genuine Human V2 character and Gemini apartment visible on Android (preview first frame observed, full motion not verified). WebM preflight FAIL with `3D scenery is still loading`. Root cause: `MotionOfflineExport.assertRenderer` queried legacy `world()` even for the Gemini pilot. Fixed shared export-world selection for preflight, export metrics and buffer cleanup; recovery skips legacy scenery only for the marked pilot. Renderer gate still rejects fallback, missing pilot proof and absent character. Changed script cache keys.
- Six mocked-world cases PASS, JS syntax of two changed modules PASS. Full suite and physical export NOT TESTED. Clothing distortion, skin noise and gaze remain visually defective; no artistic PASS. Production untouched; no GLB changes.


## Isolated Android render QA preview (2026-11-29)

- Cloudflare build log for `d03b926`: npm run build PASS; `wrangler preview` FAIL because the configuration had no `previews` block. Added preview-only configuration with no D1/KV bindings and a static editor/asset allowlist; account, payments, conversion, proxy APIs and all mutation methods blocked in the preview. Production settings unchanged. Use the preview URL from Cloudflare deployment details, opening `/video-editor/` directly without login. No new paid resources.
- Static routing checks PASS (9 preview cases and the same 9 production fall-through cases using a mocked Response); deployment, full npm suite, real WebGL and physical Android retest NOT TESTED. Do not merge into production until release checks. No GLB changes.


## Android Human V2 hotfix candidate (2026-11-29)

- Physical owner test FAIL: renderer falls back to fast 3D. Source confirms explicit cast ID `anton` was hashed to `galina`; the actual exception on device was hidden. Candidate preserves named IDs, loads Anton for the explicitly selected six-second pilot, awaits Gemini module, keeps the Human V2 render error visible, and forwards Human V2 to frame preflight. Other scenarios use the original base scenery path. Stable realistic3d and GLBs unchanged.
- Source-level regression added. Full npm test, Cloudflare build, deployment, physical WebGL and artistic review NOT TESTED in this environment; do not merge/deploy until required checks. Resume old checkpoints with caution. LOD1 facial morphs still absent.


## Gemini → Human V2 — реальное исполнение пилота после `f3e785f`

- Human V2 recovery, archive verification and Automatic Director were not repeated. Stable `realistic3d` and all 40 GLB were left unchanged.
- Commits `c951d29` and `1cdef5f` connect GeminiHumanV2 to Anton's existing Human V2 path: a deterministic 6.00 s no-speech timeline drives head raise, camera gaze, blink, right-arm raise, shoulder turn and forward step. The pilot forces Anton, Gemini `cozy-apartment`, one actor and an empty prop list.
- The environment is mounted by the Gemini environment library, with pilot lighting and a close/medium camera push. No demo Gemini character and no paid service are used.
- Automated integration test: PASS. Local bundle/build: PASS.
- Cloudflare production deployment: PASS. `motion-assets.bundle.js` returns HTTP 200 and matches the built file: size 1,116,574 bytes; SHA-256 `52024dafafb33ad88c4958e9658b3e072dfb6a38d93a12d965af44e96bc700eb`. The earlier new-bundle 404 was a deployment-version mismatch: HTML/runtime referenced the new artifact before the corresponding Cloudflare build was active; after automatic deployment the exact artifact is HTTP 200 with the hash above.
- Production UI smoke: PASS for page and assets. The available controlled browser has no WebGL; `keepSupportedStyle()` therefore intentionally falls back from `humanv2` to `editorial` before the bundle is imported. This is the exact observed reason for the 2D fallback, not a bundle 404.
- Real WebGL export, control-frame review, physical Android and artistic target 8/10: **BLOCKED / NOT VERIFIED** in the available environment. No successful-video claim is made.
- The separate 10.59 s scenario with genuine audio is **NOT VERIFIED**: the source contains no approved spoken line/audio file, and dialogue was not invented. Lip sync is not claimed.
- Physical test procedure is in `docs/human-v2-android-qa.md`. Keep `humanv2` experimental until its WebM and control frames pass owner review.

Updated: 2026-11-29 (Europe/Minsk).

## Gemini → Human V2 — этап 1: честный пилотный план

- Продолжено от `5400e1f`; восстановление Human V2 не повторялось, 40/40 GLB не изменены.
- Все семь приложенных архивов и `START-HERE.md` проверены по SHA-256: PASS. Исходные библиотеки сохранены отдельно от стабильного realistic 3D; демонстрационные персонажи и MP4 не подключались.
- Подключён фактический `AutomaticCinematicDirector` и исправленный адаптер V1.0 в экспериментальный режим Human V2. Браузерная сборка — отдельный `gemini-human-v2.bundle.js`, Three.js движок не дублируется.
- Пилот фиксирует Anton, `cozy-apartment` и семь точных намерений: поднять голову, взгляд в камеру, моргание, речь, поднять правую руку, повернуть плечи, шаг. Предметов нет; ложная коробка запрещена тестом.
- Речь помечена как требующая измеренного аудиотайминга; без известной реплики lip sync не объявляется успешным. Естественная длительность полного режиссёрского плана — 10,59 с; запрос 6 с хранится отдельно и не маскирует расхождение.
- Новый автономный тест и браузерная сборка: PASS. `renderReady=false`, физический WebGL/Android и художественное качество: NOT TESTED. Production пока не публиковать до реального 6-секундного WebGL-пилота.

Обновлено: 2026-11-29 (Europe/Minsk).

## Human V2 — восстановление 22 повреждённых GLB завершено

- Продолжено строго от `d18f790`; 18 изначально исправных GLB не изменялись.
- Ранее сохранённые сегменты 17 восстановленных моделей сохранены без пересборки. Из приложенных исходников первого блока точечно пересобраны только `irina-lod0.glb`, `jamila-lod0.glb`, `kirill-lod0.glb`, `klara-lod0.glb` и `leon-lod0.glb` существующим `tools/human-v2/enhance_humans.py`.
- Каждая из пяти моделей прошла GLB header/length, skin, animation, morph targets и material checks и была сохранена отдельным Git-коммитом: `dc9dfeb`, `56f1154`, `ca72929`, `2b4f190`, `0e55433`.
- Все 22 восстановленных ресурса зарегистрированы в `large-assets/manifest.json` с точными размерами, списками сегментов и SHA-256.
- Временный build-pass `8d9568f` собрал все 22 ресурса на Cloudflare production: 22/22 PASS по формату GLB, размеру и SHA-256.
- До восстановления production-аудит подтверждал 18/18 остальных Human V2 GLB. Итоговая целостность Human V2: **40/40 PASS**.
- Временное разрешение незаполненных SHA-256 и генерация `human-v2-hash-report.json` удалены; финальная сборка снова требует строгого совпадения SHA-256.
- Временные локальные исходники и файлы восстановления не входят в Git.

Обновлено: 2026-11-29 (Europe/Minsk).

## Gemini environment library — verified large-asset recovery

- Continued from `3954959` without regenerating environments or changing their art.
- Recovered the eight original truncated resources from `golosovaya-env-library (3).zip`: three Radiance HDRs, one GLB and four JPEG PBR maps.
- Added the universal build-time assembler `scripts/assemble-large-assets.mjs` and `large-assets/manifest.json`. Repository chunks are bounded; the Cloudflare build concatenates bytes once into `dist/client`, verifies part sizes, final size, SHA-256 and format signatures, then publishes ordinary static files. Mobile browsers perform no reassembly.
- The same validation now covers the environment JavaScript bundle; the temporary browser-side segmented loader is no longer used by production.
- Local build-equivalent reconstruction: PASS for all nine reconstructed outputs with exact original SHA-256.
- Production deployment `7e77d31`: PASS. All eight repaired Gemini binaries and `showcase.bundle.js` match original sizes and SHA-256; report: `docs/large-assets-production-sha256.json`.
- Full Gemini production audit: PASS, 90/90 resources match the saved ZIP byte-for-byte; report: `docs/gemini-production-integrity.json`.
- Human V2 integrity audit: FAIL/BLOCKED. All 40 paths exist, but 22 GLB files have the exact 786,442–786,446-byte truncation signature. Current Git totals are LOD0 15,728,898 bytes and LOD1 14,928,190 bytes, inconsistent with the previously recorded 46.3 MiB and 15.4 MiB originals. Original Human V2 binaries were not present in the saved Gemini ZIPs, so they were not regenerated or silently replaced. Physical Human V2 QA remains BLOCKED until those originals are recovered.
- Gemini physical Android checklist: `docs/environment-library-android-qa.md`. Human V2 checklist remains `docs/human-v2-android-qa.md`, but must not be run until the 22 originals are restored.

Обновлено: 2026-11-28 UTC.

## Human V2 — блок 2 из 7: внешность

- Продолжено от `10d9f55`/эквивалентного дерева блока 1 без повторного создания 20 анатомических моделей.
- Добавлен повторяемый offline-enhancer `tools/human-v2/enhance_humans.py`. Он берёт проверенные GLB блока 1 и сохраняет идентичность, 53-костный rig, Idle, LOD0/LOD1 и семь morph targets LOD0.
- Практически добавлены: процедурная вариативность кожи; тканевые normal textures; прилегающие garment shells с толщиной, мягким краем и складками; hair cap и три женских варианта (короткий, пучок, хвост); отдельные sclera/iris/pupil/cornea с бликами и глубиной.
- Сначала собраны и визуально проверены в Blender Anton и Alina. Отбракованы две ранние итерации с рваными краями одежды, merцанием, непрозрачной роговицей и плавающими прядями; они не вошли в итоговые GLB.
- Затем пересобраны все 40 GLB. Проверенные фактические бюджеты: LOD0 46,3 MiB, LOD1 15,4 MiB (33,2%). Selective storyboard loading и opt-in `humanv2` сохранены; стабильный realistic режим не заменён.
- Лицензии PASS: новых сторонних ресурсов нет; новые текстуры/материалы/геометрия созданы проектом, MPFB-геометрия остаётся CC0. Подробности: `docs/realistic-human-assets.md` и `web/licenses/makehuman-human-v2.txt`.
- Blender pilot review: PASS limited. Физический Android и финальное художественное принятие владельцем: NOT TESTED. Инструкция: `docs/human-v2-android-qa.md`.
- Финальная регрессия предыдущей сессии: `npm test` PASS (22 suites); `npm run cloudflare:check` PASS (153 assets). При восстановлении блока 2 точечный `node tests/human-v2.mjs` повторно прошёл после исправления ошибочного индивидуального порога LOD: общий мобильный бюджет равен 33,2%, каждый LOD1 меньше LOD0 и не превышает 2,1 MiB. `npm run test:browser` BLOCKED до запуска страницы: `/usr/bin/chromium` ссылается на отсутствующий `/usr/lib/chromium/chromium`.
- Следующий шаг владельца: на production проверить Anton и Alina по инструкции и сохранить два WebM + шесть контрольных кадров. До этого `humanv2` не переводить в default.

## Human V2 — блок 1 из 7

- На основе официальных CC0 core assets MPFB создано 20 реально разных идентичностей (10/10 по полу, young/old, разные macro ancestry, рост, масса, мускулатура и локальные анатомические targets).
- Для каждой личности сгенерированы LOD0 и LOD1: всего 40 GLB. LOD0 library 27.5 MiB, LOD1 9.9 MiB; загружаются только люди текущей раскадровки.
- LOD0: HM08 anatomy, 53-bone `game_engine` skeleton, skin weights, Idle, 7 facial morph targets. LOD1 сохраняет baked identity/rig/Idle и снижает triangles примерно до 12.7k, без лицевой мимики для экономии памяти.
- Добавлен отдельный opt-in стиль `humanv2`; стабильный realistic режим и его шесть Rocketbox-моделей не заменены.
- Builder и 20 recipes находятся в `tools/human-v2`; provenance в `docs/realistic-human-assets.md` и `web/licenses/makehuman-human-v2.txt`.
- Структурная проверка всех GLB PASS. Нейтральные Blender-кадры пилотов осмотрены. Studio before/after video BLOCKED отсутствием WebGL, поэтому художественный PASS не заявлен.
- Физическая проверка: `docs/human-v2-android-qa.md`. Следующий блок должен заменить временные material-region garments и базовые материалы полноценными волосами/кожей/глазами/одеждой.

## Продолжение после `ab81270`: realistic human stage 1

- Исправлена критическая причина плоской кожи: импортированные Rocketbox-узлы называются `Body`, поэтому прежний профиль `Skin_*` не применялся к голове и телу. Теперь классификация учитывает реальные material names `m*_head`, `m*_body`, `m*_opacity`.
- Добавлены микрорельеф/вариативность roughness непосредственно в skin shader, alpha-hash волос и отдельная отражательная реакция кожи/волос.
- Мимика расширена с одной челюсти до ARKit-каналов губ, щёк, бровей, век, взгляда и асимметрии.
- Лицензионный аудит сохранён в `docs/realistic-human-assets.md`: MakeHuman bundled/system assets (CC0) — основной кандидат; MB-Lab отклонён из-за AGPL для 3D output.
- `npm test`: PASS, 21/21 suites. `npm run cloudflare:check`: PASS.
- Stage 1 опубликован в `unified-cloudflare`: `b53c770`; automatic Cloudflare deploy подтверждён SHA-256 production bundle `586207271ab186b8121ae511796a0617fce93242c902bcab1d4eab4425b8cdae`.
- Локальный сравнительный рендер BLOCKED политикой socket/WebGL текущего executor/browser. `scripts/realistic-video-qa.mjs` подготовлен для актуального Chromium SwiftShader (`--enable-unsafe-swiftshader`).
- Пробный GitHub workflow на `2a2d6b4` остановлен до первого шага: `recent account payments have failed or your spending limit needs to be increased`. Платёжные настройки не изменялись; workflow удалён, чтобы не оставлять нестабильный/неисполняемый CI.
- Не считать художественный этап принятым, пока workflow не завершён и реальные before/after кадры не просмотрены.
- Следующий точный шаг: после появления WebGL runner без платной активации запустить `scripts/realistic-video-qa.mjs`, получить WebM/JSON/кадры и сравнить с `realistic-baseline-720p30.webm` и `realistic-candidate-v7-720p30.webm`; при shader/визуальном FAIL исправить до следующего художественного этапа.

## Что сделано

- Клонирована и проверена ветка `unified-cloudflare` на `64cb88e`.
- В отдельный worktree извлечена несвязанная история `main` на `8d7637f`; восстановлен `STUDIO-AUDIT.md` V73.
- Подтверждено, что основные 3D-модули V73 уже интегрированы в production snapshot.
- Выполнены 17 исходных suite, Cloudflare dry-run, health check и Playwright desktop/mobile-emulation smoke.
- Найдено: realistic library доступна, но software WebGL не завершил подготовку за 240 секунд.
- Реализован bounded loading и fallback сначала в стабильный 3D.
- Добавлены `scripts/browser-smoke.mjs`, `tests/video-editor-reliability.mjs` и постоянная документация.
- Восстановлены исходники Three.js bundle в `video-editor-src/` и его воспроизводимая сборка.
- Realistic cast теперь определяется по storyboard; простой сюжет загружает один pilot GLB, а не шесть.
- Базовый realistic режим больше не декодирует десять Quaternius-ригов, нужных только asset3d.
- GLB loader повторяет временно неудачные запросы до трёх раз.
- Создан настоящий `qa-artifacts/realistic-baseline-720p30.webm`: 6 секунд, 720×1280, 30 FPS, 180/180 уникальных кадров.

## Изменённые файлы

- `web/video-editor/motion-lab-ui.js`
- `package.json`, `package-lock.json`
- `scripts/browser-smoke.mjs`
- `tests/video-editor-reliability.mjs`
- `AGENTS.md`, `PROJECT_STATE.md`, `ROADMAP.md`, `CHANGELOG.md`, `QA_REPORT.md`, `HANDOFF.md`
- `video-editor-src/*`, `scripts/build-video-assets.mjs`, `scripts/realistic-load-qa.mjs`, `scripts/realistic-video-qa.mjs`
- `tests/realistic-loader.mjs`, `qa-artifacts/*`

## Тесты

- До изменения: `npm test` — PASS, 17/17 suites.
- До изменения: `npm run cloudflare:check` — PASS.
- Production smoke: desktop PASS; Android-эмуляция PASS.
- Realistic software WebGL: FAIL timeout 240 сек.
- После текущего изменения: `npm test` — PASS (19/19 suites).
- После изменения: `npm run cloudflare:check` — PASS.
- После изменения: `npm run test:browser` — PASS (desktop и Android-эмуляция).
- Selective realistic preview — PASS: 1 pilot GLB, 9,462 с, console errors 0.
- Production selective realistic preview — PASS: 1 pilot GLB, 12,725 с, console errors 0.
- Realistic 720p30 WebM — PASS: 180 кадров, 180 уникальных hashes, export 351,397 с.

## Последний успешный опубликованный коммит

- `a29b070` — storyboard-scoped realistic cast, reproducible Three.js bundle и сохранённый 720p30 baseline.

## Состояние публикации

- GitHub push в `unified-cloudflare` успешен.
- Автоматический Cloudflare deploy `a29b070` подтверждён совпадением SHA-256 production/local:
  - `motion-lab-ui.js`: `2f253c14b0da4440dd7228afbdbff1dde4ca33deb9a992f2dc420b053954eff6`;
  - `motion-assets.bundle.js`: `803a658f1023a6ff23ee259dd1c7a89de1edbfd29eff6a5adc7ee67780ff8884`.
- Post-deploy `/api/health`: HTTP 200, `beta`, 0/12 readiness (продажи закрыты).
- Post-deploy Playwright: desktop PASS, Android-эмуляция PASS, console/request failures 0.

### Текущий performance/export commit

- Commit `94d4244` успешно отправлен в `origin/unified-cloudflare`.
- Фактический automatic production deploy: PASS после push `95bacc1`; production assets совпали с checkout.
- Подтверждённые SHA-256 production/local:
  - `motion-assets.bundle.js`: `876073f270a0564d129447f6b51c42f52c694d6d6941899c1adee51673479ac9`;
  - `motion-offline-export.js`: `62d62279a0e192cf72e5d522d78cf4449c2de12c0f6f9098f4455ab11e71a981`;
  - `motion-quality.js`: `01cd1b119ccea53ae188bec373c0e98d2dc9eb9d24421c5c197d62143a6937ab`.
- Явный Wrangler deploy был недоступен без `CLOUDFLARE_API_TOKEN`, но Git/Cloudflare integration завершила публикацию автоматически.
- Post-deploy production browser smoke: desktop PASS, Android-эмуляция PASS, console/request failures 0.
- Post-deploy `/api/health`: HTTP 200, `beta`, 0/12 readiness; продажи закрыты.

## Оставшиеся ошибки и ограничения

- Realistic 3D payload/декодирование слишком тяжёлые для software/weak profile.
- Payload первого героя уменьшен, но software render остаётся примерно 58,6× медленнее реального времени.
- Нет новых сохранённых six-theme realistic MP4 и художественного before/after.
- Full HD 30/60 секунд не завершены.
- Реальный TTS/clone/current MP4-with-audio, payments и physical Android заблокированы внешней конфигурацией или требуют владельца.
- Все 12 release readiness flags остаются false.

## Точный следующий шаг

1. Поднять художественный уровень лиц/волос/глаз и identity likeness без дальнейшего снижения software resolution.
2. С owner access code повторить защищённую production MP4/AAC-конвертацию и живое списание/возврат токенов.
3. Завершить уникальные 30/60-секундные Studio renders; transport loop proofs их не заменяют.

## Продолжение после `85b0302`

- Реализованы adaptive cinematic/balanced/software profiles и component metrics.
- Comparable SwiftShader export: 351,397 → 29,532 с (11,90×), 180/180 unique.
- Pixel readback bottleneck снижен с 39,308 с до 1,417 с детерминированным sampling; все кадры всё равно проходят renderer/camera/timestamp checks, сохранённый QA — framemd5.
- Сохранены шесть тематических realistic WebM и middle frames. Технически PASS, художественно FAIL (3–5/10).
- Сохранён 6-секундный 1080p30 H.264/AAC proof со скачанным production Edge demo TTS.
- 30/60-sec Full HD transport proofs PASS (900/1800 кадров), но это looped source, не уникальные длинные сцены.
- Live authenticated conversion, token debit и cloning остаются BLOCKED отсутствием owner access/test provider configuration.
- Следующий художественный шаг: заменить generic pilot faces на лицензированные identity-specific humans и сделать отдельный face/hair LOD; текущий software scale смягчает лица.
- Финальная регрессия: `npm test` PASS (20/20 suites), `npm run cloudflare:check` PASS, browser desktop и Android-эмуляция PASS.

## Действия владельца

- Сейчас не требуются для кода и эмуляционных тестов.
- Позже потребуются: физический Android QA; разрешение/настройка тестовых provider keys; юридические данные продавца; разрешение на платёжные sandbox-проверки. Секреты в Git не передавать.


