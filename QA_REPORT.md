# QA report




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


## Gemini large-asset recovery and Human V2 integrity, 2026-11-28

| Проверка | Статус | Результат |
| --- | --- | --- |
| 8 original Gemini binaries | PASS local | Original ZIP bytes; size, SHA-256 and HDR/GLB/JPEG structure verified |
| Universal build-time assembly | PASS local | Bounded parts to byte-identical files in dist/client; no mobile reassembly |
| Environment JavaScript | PASS local | UTF-8/module markers, 1,033,522 bytes, SHA-256 fb34d3ed…4229e |
| Cloudflare Free compatibility | PASS production | Build-time assembly completed; resulting files are ordinary static assets |
| Production hashes | PASS | All 8 repaired Gemini binaries plus JavaScript match original size and SHA-256 on workers.dev |
| Full Gemini production library | PASS | 90/90 resources byte-identical to the saved ZIP; 0 failures |
| 40 Human V2 paths | PASS inventory | 20 identities × LOD0/LOD1 present |
| Human V2 binary integrity | FAIL | 22 GLB share the 786,442–786,446 truncation signature; recorded original totals do not match Git totals |
| Human V2 physical Android QA | BLOCKED | Do not test until original 22 GLBs are restored; no Blender rebuild performed |

Дата: 2026-11-27 UTC. Проверенная исходная revision: `64cb88e`; локальные изменения описаны в `CHANGELOG.md`.

## Human V2 — блок 2 (внешность), 2026-11-28

| Проверка | Статус | Результат |
| --- | --- | --- |
| Pilot Anton + Alina, Blender full/portrait | PASS limited | Отбракованные прототипы не сохранены; финальные пилоты без рваной ткани, z-fighting, непрозрачной роговицы и плавающих прядей |
| 40 GLB rebuilt | PASS | 20 идентичностей × LOD0/LOD1, исходная анатомия не пересоздавалась |
| Rig/animation/morph regression | PASS | 53 joints, skin weights и Idle у всех файлов; семь facial targets у LOD0 |
| Appearance structure | PASS | Skin/cloth/iris textures; hair/top/trousers; sclera/iris/pupil/cornea проверяются тестом |
| Mobile budget | PASS | LOD0 46,3 MiB; LOD1 15,4 MiB (33,2% суммарно); каждый LOD1 меньше LOD0 и не превышает 2,1 MiB |
| License audit | PASS | Новых third-party/paid assets нет; appearance project-authored, MPFB geometry CC0 |
| Full unit/integration regression | PASS | `npm test`, 22 suites |
| Cloudflare build/dry-run | PASS | 153 static assets; DB/KV/ASSETS bindings |
| Browser smoke | BLOCKED | Chromium binary отсутствует до запуска страницы: `/usr/lib/chromium/chromium` not found |
| Physical Android artistic acceptance | NOT TESTED | Требуется Anton + Alina по `docs/human-v2-android-qa.md` |

## Human quality stage 1

| Проверка | Статус | Результат |
| --- | --- | --- |
| Material-aware skin/hair unit suite | PASS | Head/body/hair profiles, bounded multi-channel facial weights |
| Full unit/integration regression | PASS | 21/21 suites |
| Cloudflare build/dry-run | PASS | Worker build and DB/KV/ASSETS bindings |
| Stage 1 comparative Studio video | BLOCKED | Local executor/browser has no WebGL; GitHub rejected the runner before startup because account payments failed or its spending limit must be raised. QA script is preserved; failed workflow was removed and no paid setting was changed. |
| Stage 1 artistic acceptance | NOT TESTED | No claim until real before/after frames are inspected |

## Сводка текущего прогона

| Проверка | Статус | Результат |
| --- | --- | --- |
| 17 исходных unit/integration suites | PASS | Все завершились с exit 0 |
| Новый 3D reliability suite | PASS | Bounded loading и 3D-first fallback |
| Storyboard-scoped loader suite | PASS | Выборочный cast, shared requests, воспроизводимая сборка |
| Cloudflare build/dry-run | PASS | 117 assets; DB/KV/ASSETS bindings |
| Production `/api/health` | PASS | HTTP 200, beta; продажи закрыты |
| Desktop Playwright smoke | PASS | Нет console/request failures; 1440 px без overflow |
| Android Playwright emulation | PASS | Нет console/request failures; 393 px без overflow |
| Шесть realistic GLB endpoints | PASS | HTTP 200; суммарно ≈74 МБ |
| Previous all-six preparation, software WebGL | FAIL | Исходный loader не завершился за 240 секунд |
| Selective realistic preview | PASS | 1 pilot GLB, 9,462 с при локальных assets, ошибок 0 |
| Production selective realistic preview | PASS | 1 pilot GLB, 12,725 с через Cloudflare/Railway, ошибок 0 |
| Realistic 720p30 WebM | PASS | 6 с, 180/180 уникальных кадров, 351,397 с render time |
| Physical Android | NOT TESTED | Эмуляция не является аппаратной проверкой |
| Production publish `6b0277e` | PASS | Production-хеш UI совпал; post-deploy health и Playwright PASS |

## Прогон после `85b0302`

| Проверка | Статус | Результат |
| --- | --- | --- |
| Adaptive profile unit suite | PASS | SwiftShader detection и cinematic/balanced/software policy |
| Comparable realistic 720p30 | PASS | 29,532 с; 11,90×; 180/180 unique; SSIM 0,899791 |
| Six-theme realistic WebM | PASS technical | 6 файлов; каждый 720×1280/30, 6 с, 180/180 unique |
| Six-theme artistic acceptance | FAIL | Оценки 3–5/10; generic likeness и game-like материалы/анимация |
| 1080p H.264/AAC | PASS local | 180 H.264 frames + AAC 48 kHz; обе дорожки 6,000 с |
| 30 sec Full HD transport | PASS | 900 frames; audio/video 30,000 с; source looped |
| 60 sec Full HD transport | PASS | 1800 frames; audio/video 60,000 с; source looped |
| Unique 30/60 sec Studio stories | NOT TESTED | Transport proofs не заменяют уникальный long-form render |
| Production free Edge demo TTS | PASS | MP3, 24 kHz mono, 4,224 с, download PASS |
| Authenticated production MP4 | BLOCKED | Нет owner Studio access code; endpoint без него корректно отвечает 401 |
| Live clone/token debit | BLOCKED | Нет изолированного production test account/provider configuration |
| 20 unit/integration suites | PASS | Все завершились с exit 0 после performance/export pass |
| Cloudflare dry-run | PASS | 117 assets; FILES_KV, DB, ASSETS |
| Desktop/Android-emulation smoke | PASS | HTTP 200, overflow/errors/request failures отсутствуют |
| Push `94d4244` | PASS | `origin/unified-cloudflare` обновлён |
| Production deploy performance pass | PASS | Automatic Cloudflare deploy; 3 production/local hashes match; health + desktop/Android-emulation smoke PASS |

Полный performance breakdown: `qa-artifacts/realistic-performance-2026-11-27.md`.
Художественная матрица: `qa-artifacts/six-theme-review-2026-11-27.md`.

## Human V2 — блок 1 (геометрия людей)

| Проверка | Статус | Результат |
| --- | --- | --- |
| CC0 provenance | PASS | Официальный MPFB commit pinned; GPL-код и third-party assets не включены |
| Identity library | PASS structural | 20 индивидуальных GLB, не цветовые варианты |
| Skeleton | PASS structural | 53 bones, skin/Joints/Weights и Idle у всех 40 LOD-файлов |
| Face compatibility | PASS structural | LOD0: 7 morph targets у каждой личности |
| Mobile LOD | PASS structural | 27.5 MiB LOD0 library; 9.9 MiB LOD1; selective storyboard loading |
| Neutral geometry render | PASS limited | Blender-rendered pilots осмотрены; формы тела/кистей/лица присутствуют, повреждений topology не выявлено |
| Studio comparative 6-second video | BLOCKED | В executor нет рабочего WebGL; отсутствие ролика не выдано за PASS |
| Physical Android artistic acceptance | NOT TESTED | Требуется инструкция `docs/human-v2-android-qa.md`; эксперимент не выбран по умолчанию |

Финальная регрессия этого этапа: `npm test` PASS (22 suites), `npm run cloudflare:check` PASS (153 static assets). Browser smoke в текущем executor BLOCKED: установленный `/usr/bin/chromium` ссылается на отсутствующий `/usr/lib/chromium/chromium`; это инфраструктурная ошибка до запуска страницы.

## Матрица функций

| Область | Статус | Доказательство / ограничение |
| --- | --- | --- |
| Google OAuth и session cookie | PASS | Unit/integration; реальный Android ранее подтверждён владельцем |
| Email/password legacy linking | PASS | OAuth regression suite; password Google не хранится |
| Токены: reserve/commit/refund/idempotency | PASS | `tests/product.mjs`, Qwen timeout/failover tests |
| Изоляция private storage | PASS | Account/private asset integration tests |
| Короткая/длинная реальная озвучка | BLOCKED | Нет настроенного подтверждённого production TTS provider |
| Эмоции, паузы, шёпот, интонации | BLOCKED | DSP/контракты тестируются; слушательская проверка не выполнена |
| Диалоги несколькими голосами | PASS | Script splitting/assignment contract; реальное качество BLOCKED |
| Словарь произношения | NOT TESTED | Полный production flow не проверен |
| Клонирование голоса | BLOCKED | Контракты Qwen/Chatterbox/Fish PASS; живые бесплатные upstream ранее нестабильны |
| MP3/MP4/WAV upload | PASS | MIME/size/PCM tests; полный mobile flow NOT TESTED |
| Прослушивание и скачивание аудио | PASS | UI contract и локальная история; реальный новый TTS BLOCKED |
| Проекты, облако, версии | PASS | Revisions/conflicts/private binary manifests tests |
| Автогенерация сценария | BLOCKED | Нет подтверждённого production writer provider; heuristic director существует |
| Storyboard/director | PASS | V73: 96 сценарных случаев; текущий код совпадает |
| Stable procedural 3D | PASS | Production preview загружается в Playwright |
| Realistic 3D | BLOCKED | Loader PASS; baseline создан, но художественный уровень 5–6/10 и render 58,6× realtime |
| Анимация/IK/жесты | PASS | V73 tests; визуальная естественность остаётся BLOCKED |
| Музыка/SFX/subtitles | PASS | V73/local mix and subtitle tests; exact lip sync BLOCKED |
| WebM export | PASS | Предыдущие реальные proof и per-frame checks |
| MP4 H.264/AAC со звуком | BLOCKED | V73 6-sec proof PASS; current authenticated production export не повторён |
| 30/60 sec Full HD | FAIL | Только первая checkpoint 150/900 и 150/1800; завершённого MP4 нет |
| Тарифы и free limits | PASS | Plans/complimentary tests; продажи закрыты |
| Платёжные маршруты test mode | BLOCKED | Signature/idempotency tests PASS; provider QA flag false |
| Промокоды/рефералы | PASS | Atomic/replay/limit tests |
| Административные функции | BLOCKED | Owner-only contracts PASS; production ADMIN readiness false |
| Backup/restore | PASS | Encrypted snapshot/TAR/tamper/fresh SQLite restore tests |
| Abuse protection | BLOCKED | Registration protection readiness false |
| Privacy/terms | PASS | Страницы есть; legal review BLOCKED |
| Mobile layout | PASS | Эмуляция; physical device NOT TESTED |
| Ошибки/recovery | PASS | Quota refund, job timeout, checkpoint/recovery tests; realistic timeout исправлен локально |

## Восстановленные результаты V73 (не новый прогон)

- 409 PASS, 0 FAIL, 1 skip во внутренних Studio-тестах.
- 1080×1920, 30 FPS, 180 кадров, H.264/AAC для шестисекундного proof.
- Software render занял около 611 секунд на двух CPU; Railway proof около 294 секунд.
- 30/60 секунд при 432×768/6 FPS прошли диагностику и midpoint recovery.
- Full HD 30/60 секунд завершили только первые 150 кадров; считать их готовыми нельзя.
- Десять диагностических тем были созданы в 432×768/6 FPS; сохранённых файлов в текущем Git нет.

## Артефакты

- В Git есть три старых demo MP4 в `web/demos/`; они не являются realistic 3D QA.
- Новый реальный baseline: `qa-artifacts/realistic-baseline-720p30.webm` и три контрольных PNG.
- Production loader report: `qa-artifacts/realistic-selective-load-production.json`.
- `qa-artifacts/realistic-baseline-720p30.ffprobe.json` подтверждает геометрию, FPS, длительность и 180 кадров.
- Strict before/after отсутствует: прежний realistic-файл не был сохранён в Git, поэтому сравнение не выдумывается.
