# Changelog




## Trust and conversion — stage 3

- Made three existing finished-video examples visible without an extra disclosure click and connected them to reusable studio scenarios.
- Added four first-project templates (historical story, dialogue, TikTok fact, promo/review) that populate the editor, save the draft and return to the unified Create flow.
- Added conservative plan-output estimates based on 600–1,000-character scripts: Free ≈5–8, Creator ≈30–50 and Pro ≈120–200 short videos. The UI explicitly marks these as estimates and states that video export does not spend narration tokens.
- Clarified commercial-use requirements: rights to script, voice and materials; explicit owner consent for a cloned voice. No paid checkout or sales flag was enabled.
- Did not fabricate testimonials. Added factual early-access proof only: physical Android smoke, verified 1080×1920 H.264/AAC export and verified Google OAuth handling. Public reviews are deferred until open testing.
- Source assertions and JavaScript syntax validation: PASS. Full checkout build/browser/device regression: NOT TESTED; production unchanged.

## Visual and mobile cohesion — stage 2

- Replaced the decorative-only hero presentation with an interactive real 9:16 showcase video while preserving the lightweight waveform layer and existing demo asset.
- Refined the message around the actual product: realistic 3D video from script, narration, storyboard and MP4 export in one studio. Improved secondary-text contrast and card hierarchy.
- Added workflow-aware visual states, explicit success/error feedback, and a four-item fixed mobile navigation. The secondary Video shortcut remains desktop-only because mobile users continue through the primary Create flow.
- Made the mobile video preview larger and prioritized playback/export with sticky controls in both stable and embedded V46 shells. No model, renderer, paid API, OAuth, billing or production binding changed.
- Source assertions and JavaScript syntax validation: PASS. Full checkout build and physical Android/browser acceptance: NOT TESTED; production unchanged.

## Unified creation flow — stage 1

- Simplified the primary navigation to Create, Projects, Voices and Pricing; History and Account remain reachable through the existing project/profile surfaces but no longer compete with the main workflow.
- Added a visible four-step project path: script → narration → video → export. Opening Video now synchronizes the current script and matching generated narration automatically; manual import remains as a hidden compatibility control.
- Limited the normal video-style selector to realistic 3D modes. Illustration, graphic, archival, silhouette and legacy values remain hidden/disabled for old-project compatibility and emergency fallback.
- Updated both stable and embedded V46 editor shells and their shared workflow styles. Source assertions and JavaScript syntax check: PASS. Full npm/Cloudflare build: NOT TESTED in this environment because the private checkout is unavailable; production was not changed.

## V46 isolated backend preparation

- Intended Cloudflare build `3a2ffc8d` for `7280fbb` returned SUCCESS, including final artifact verification. Live browser/device QA is still unverified.
- Prepared opt-in preview-only account/Edge TTS/storage routes, sanitized QA-only environment, explicit origin guard and disabled paid APIs. Added tests with local SQLite, mock KV and synthetic audio, plus configuration generator and `docs/v46-isolated-qa.md`. No real Google/Edge call in these tests. New tests have not yet run in a full checkout; target Cloudflare build pending.
- Live backend remains BLOCKED: no separate D1/KV IDs or QA OAuth secrets are configured. No production resources, migrations, billing, renderer or graphics changed.


## V46 final artifact verification

- Cloudflare check for `d440d71`, build `0b05a2c1`: SUCCESS for the intended `golosovaya` preview; the three unrelated worker/Pages builds failed. Public UI reachability has not been independently verified in this session. No production promotion.
- Mandatory post-build checks now verify every V46 inventory entry (size and SHA-256), actual asset inventory, editor-shell references and isolation, total asset count and per-file size, main content-addressed application bundle and V46 bridge markers, and server markers. Updated `npm run verify:integrated` to use the embedded pinned tree instead of fetching a second checkout. The full command runs real tests and a Wrangler dry-run only; no deploy/migration. Cloudflare runs the artifact-only mode after its normal build.
- New verification code is syntax-checked only; actual new Cloudflare result pending. Live TTS/account operations remain disabled in preview; full browser/device/export acceptance and production approval remain outstanding. Graphics, payment configuration and production branch unchanged.


## Integrated build handoff — actual build still blocked

- Integration branch remains based on stable production 9a84d0e. Current renderer pin f7a49f5. GitHub compare lists all 13 original ZIP archives in the renderer commit; both checkouts have package-lock.json. This is repository metadata evidence, not archive byte validation. No archive or source checkout available in current local container; getent hosts for github.com and the production Worker returned no address. Repository is private; no automatic hosted CI triggered because included minutes/billing are unknown.
- Added `npm run verify:integrated` (Node 22+, Git, Python 3, network-enabled clean checkout of release/v46-public-beta-integration). It creates a separate temporary Git worktree at the pinned renderer commit, checks all archive paths and invokes pinned archive SHA verification, installs lockfile dependencies, runs actual integration and full test suites, builds both checkouts, verifies output inventory/asset SHA-256, shell references, stable/beta separation and server bundle, then runs installed Wrangler with --dry-run only. It cleans up only its own temporary worktree and leaves integrated dist available. No deployment, remote migration, sale, paid service, or OAuth modification. New script syntax checked in JS execution environment only; execution on actual checkout BLOCKED. Prior 47 mock/pure assertions are not newly run or evidence of a full build.
- Next action is not another development stage: run the command in a network-enabled checkout (e.g. Codex attached to repo), return actual log with any first failure. Do not use npm run cloudflare:deploy or cloudflare:check after integrated build (would rebuild without beta); no production promotion without real tests and mobile/browser acceptance. No graphical changes. Production remains unchanged.


## V46 integration candidate — freeze graphics and preserve production

- Branch release/v46-public-beta-integration starts at production 9a84d0e, frozen renderer input f7a49f5d9409481d3f5d76ead2e47d552216ceb9. Owner accepted speech sync and stopped graphical changes. V46 actual report: 50s, 1500/1500, 11 episodes, office/forest, 212 observed speech frames and 0 silent-mouth violations; 291 blocked travel frames, 0 actual travel, 62 missing pointing target frames, missing door. Explicit experimental beta; not universal film generator or commercial acceptance.
- Optional same-origin entry `/?videoBeta=1`, iframe `/video-beta/video-editor/?araPilot=1&v=46&look45=1&fix=2`. Stable editor remains default. Beta entry hidden unless package-generated shell marker and matching availability manifest are present. Normal build does not request missing beta assets. Existing same-origin/window message guards and transfer queue preserved. Link opens separate tab so current work is not switched mid-export; transfer uses the existing voice editor in that tab. Production voice provider and API/auth/billing behavior unchanged.
- Separate integration builder runs pinned clean preview checkout, validates V46 camera2 shell/export/runtime/bridge markers, then builds stable app from integration checkout. Copies only preview static editor, permitted asset roots and styles into a separate /video-beta/ subtree, rebases known root-relative static URLs, hashes inventory, checks 25 MiB individual and 20,000 combined asset limits, rejects symlinks. No preview Worker bundled, no database migrations, no external runtime proxy. Rollback by normal build without beta assets. `npm run build:integrated` requires ARA_PREVIEW_CHECKOUT pointing to separate pinned checkout with dependencies and original archives. Run `npm run test:beta-integration`, `npm test`, then integrated build, `npx wrangler deploy --dry-run` (not normal cloudflare:check, which would rebuild without beta), desktop/mobile smoke and physical 50-second export; only after approval promote to production. Do not publish automatically or enable sales.
- 12 pure packaging assertions and 35 simulated parent bridge assertions PASS. Source JS syntax parsed with mocked environment. Full pinned artifact build/actual asset URL dependencies, Cloudflare dry-run, browser and live main site NOT TESTED: current DNS cannot resolve github.com or production Worker. The integration is an unpublished candidate, not completed deployment. Full artifact size/asset count and production dependencies remain to verify. Production branch unchanged; no paid resources.


## 2026-11-28 — Gemini binary recovery and build-time integrity gate

- Restored eight original HDR, GLB and PBR resources from the saved ZIP without artistic changes.
- Added content-addressed chunk storage plus build-time byte assembly, size, SHA-256 and format validation.
- Moved environment JavaScript reconstruction from every browser visit to the Cloudflare build.
- Audited all 40 Human V2 GLBs and marked 22 payload-limited files FAIL/BLOCKED pending recovery of their original binaries; no models were regenerated.
- Confirmed production size and SHA-256 for all eight restored Gemini binaries plus the JavaScript bundle.

## 2026-11-28 — Human V2 realistic appearance block 2

- Added an offline Blender appearance enhancer for the existing 20 CC0-derived identities; anatomy was not regenerated.
- Added fitted cloth shells with thickness/folds and packed cloth normals, procedural skin variation, hair caps/details, and layered iris/pupil/cornea geometry.
- Rebuilt all 40 LOD assets while preserving the 53-bone rig, Idle animation, LOD policy and LOD0 facial morphs.
- Reduced mobile garment/eye detail; every LOD1 is smaller than its LOD0 and below 2.1 MiB. Final libraries are 46.3 MiB and 15.4 MiB (33.2% overall).
- Kept Human V2 opt-in and left the stable realistic mode unchanged.
- Recorded project-authored appearance provenance and a physical Android owner checklist.

## 2026-11-27 — production Studio visual QA runner

- Updated the Playwright QA runner to export a real 6-second 720p30 WebM through the production Studio UI and preserve renderer/encoder diagnostics.
- Updated the Playwright launcher for current Chromium SwiftShader (`--enable-unsafe-swiftshader`) without changing renderer quality or production performance.
- A proposed GitHub workflow was removed after GitHub rejected the job before startup due to the account payment/spending limit; no paid setting was changed.

## 2026-11-27 — adaptive realistic export and verified media

- Added cinematic, balanced and SwiftShader-specific software quality profiles without changing preview quality.
- Removed per-frame shadow/depth-post cost from software export while preserving ACES/PBR and contact shadows.
- Added direct WebGL overlay export, deterministic sampled GPU readback and full renderer/encoder/memory metrics.
- Comparable 720p30 software export improved from 351.397 s to 29.532 s (11.90×); the softer face detail is documented.
- Saved six new themed realistic WebM files; each has 180 decoded and 180 unique frames.
- Verified no-rerender conversion to 1080×1920 H.264/AAC and 30/60-second transport proofs.
- Verified production free Edge demo audio; live authenticated debit/clone remains blocked by missing test credentials/provider setup.

## 2026-11-27 — storyboard-scoped realistic cast

- Восстановлены воспроизводимые исходники `motion-assets.bundle.js` из проверенной V73 Studio.
- Three.js закреплён на 0.180.0, esbuild — на 0.25.10; production build собирает bundle из исходников.
- Realistic loader загружает только личности, используемые текущей раскадровкой; overlapping-запросы одного GLB объединяются.
- Realistic preview больше не загружает десять Quaternius-ригов, нужных только стабильному asset3d.
- Добавлены три попытки загрузки GLB при временных 502 Railway.
- Сохранён реальный 6-секундный 720p30 WebM: 180 декодированных и 180 уникальных кадров.
- Добавлены Playwright QA загрузки и реального покадрового экспорта.

## 2026-11-27 — восстановление контекста и bounded 3D loading

- Восстановлена связь между отдельной историей V73 (`main`, `8d7637f`) и объединённым Cloudflare-сайтом (`unified-cloudflare`, `c48d1b4`).
- Подтверждено совпадение production и локальных ключевых 3D assets на исходной точке `64cb88e`.
- Повторно пройдены 17 исходных unit/integration-наборов и Cloudflare dry-run.
- Добавлен Playwright smoke для desktop и Android-эмуляции.
- Загрузка обычной 3D-библиотеки ограничена 120 секундами; realistic library — 120 секунд на устройствах с ≤4 ГБ deviceMemory и 240 секунд на остальных.
- При timeout realistic/asset 3D интерфейс теперь остаётся в стабильном 3D, а не сразу переходит в 2D. При полном отсутствии WebGL сохраняется совместимый 2D fallback.
- Добавлен 18-й тестовый набор для bounded loading и 3D-first recovery.
- Созданы постоянные файлы состояния, QA и передачи контекста.

## Предыдущая опубликованная точка

- `64cb88e` — исправлен Cloudflare-несовместимый redirect mode в Google OAuth token/signature fetch.
# 2026-11-27 — realistic human materials and facial motion

- Fixed material classification for Rocketbox `Body` meshes by using authored material names (`head`, `body`, opacity hair) as well as node labels.
- Added direct skin micro-normal/roughness variation in the actor shader, crisper alpha-hashed hair and calibrated skin/hair environment response.
- Replaced single-channel rubber-jaw speech motion with deterministic multi-channel jaw, lip, cheek, brow, eyelid and gaze motion.
- Added a commercial-license review: MakeHuman bundled assets are the preferred CC0 replacement candidate; MB-Lab is rejected for the closed GLB library because its generated models are AGPL by default.
- Added `tests/realistic-human-quality.mjs`; 21 suites and Cloudflare dry-run pass.

