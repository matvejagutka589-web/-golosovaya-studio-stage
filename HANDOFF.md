# Handoff

## V46 production promotion — owner approved

- Owner explicitly requested the existing production domain, without separate QA resources. Source candidate `37e69802cd2ae3fb0dc945a30cf1b884e609b0f5` passed the intended Cloudflare preview build `01e29468`. Production source rollback anchor `9a84d0ea5170bc8505ad131cf24ee4c42e1dca7d` is retained. This is the prior branch head, not a verified live deployment ID.
- V46 is the default only when the integrated manifest marker is present; explicit `?videoBeta=0` retains the old editor, and missing/invalid availability falls back safely. Existing database migrations, lockfile, account and payment handlers are byte-identical to the previous production branch. Keep dashboard variables on deploy (`keep_vars: true`); existing DB/KV bindings and OAuth configuration remain unchanged. No migration, payment activation or new paid resources.
- Targeted routing/WAV transfer harness: 18 assertions PASS (mock environment). Updated real build regression cases; full new build and deployment still pending, live browser/Google/Edge/export acceptance NOT TESTED. If the new build fails, do not report production published. Rollback by Cloudflare previous successful deployment or restoring prior source via reviewed rollback commit.


## V46 isolated backend preparation

- Intended Cloudflare build `3a2ffc8d` for `7280fbb` returned SUCCESS, including final artifact verification. Live browser/device QA is still unverified.
- Prepared opt-in preview-only account/Edge TTS/storage routes, sanitized QA-only environment, explicit origin guard and disabled paid APIs. Added tests with local SQLite, mock KV and synthetic audio, plus configuration generator and `docs/v46-isolated-qa.md`. No real Google/Edge call in these tests. New tests have not yet run in a full checkout; target Cloudflare build pending.
- Live backend remains BLOCKED: no separate D1/KV IDs or QA OAuth secrets are configured. No production resources, migrations, billing, renderer or graphics changed.


## V46 final artifact verification

- Cloudflare check for `d440d71`, build `0b05a2c1`: SUCCESS for the intended `golosovaya` preview; the three unrelated worker/Pages builds failed. Public UI reachability has not been independently verified in this session. No production promotion.
- Mandatory post-build checks now verify every V46 inventory entry (size and SHA-256), actual asset inventory, editor-shell references and isolation, total asset count and per-file size, main content-addressed application bundle and V46 bridge markers, and server markers. Updated `npm run verify:integrated` to use the embedded pinned tree instead of fetching a second checkout. The full command runs real tests and a Wrangler dry-run only; no deploy/migration. Cloudflare runs the artifact-only mode after its normal build.
- New verification code is syntax-checked only; actual new Cloudflare result pending. Live TTS/account operations remain disabled in preview; full browser/device/export acceptance and production approval remain outstanding. Graphics, payment configuration and production branch unchanged.


## V46 preview shell routing

- Owner confirmed successful Cloudflare preview build 7695d15e from bc3df13 and direct V46 editor access. Main URL returned HTTP 403: preview guard excluded the main shell and public app assets.
- Restored full public UI on isolated preview, default V46, explicit stable selection, visible limitations notice. Private APIs and remote synthesis remain blocked; account summary is anonymous preview state. No production bindings attached. New route/isolation tests are mandatory in the preview build; not yet run against full checkout. No production or end-to-end TTS approval.


## V46 build fix — stale realistic renderer test contract

- Cloudflare build a3dc5af9 on b27ba1b: dependency install, 47 integration assertions, hydration fixture, verified hydration of 22 models, and 18 production test suites through video-editor-reliability passed. First failure: tests/realistic-loader.mjs expected version:14 while the actual StudioAsset3D API exports version:15. The same obsolete assertion occurs in realistic-human-quality.mjs. Updated both to the exact version-15 export marker already used by the pinned V46 tests; all other assertions unchanged.
- Executed the three realistic suites' assertion bodies with the fetched source/modules in a JS harness: PASS. This is not a full Node checkout or Cloudflare build. No visual, billing, production or embedded renderer changes. New preview build still needs actual verification.


## V46 build fix — Human V2 test inputs

- Confirmed source-level failure: `tests/human-v2.mjs` checks raw `web/human-v2-assets/*.glb` lengths before `assembleLargeAssets()` runs. The pinned Git manifest records Anton LOD0 as 786445 bytes; its reconstruction manifest specifies 2052236 bytes. Both integration and embedded renderer have 22 reconstruction entries.
- Root test wrapper and renderer build temporarily hydrate the Human V2 source files from the existing SHA-256/format-verified reconstruction pipeline, then restore the original bytes on success or failure. Embedded pinned tree checks stay before and after the build; no changes to the 1012 renderer files or visual assets. Full tests are not skipped.
- Local synthetic fixture verified hydration, restoration after child failure, and corrupt segment rejection with a representative assembler. Full checkout / Cloudflare build still NOT VERIFIED; previous cloud failure log unavailable. No production or sales change.


## Integrated build handoff — actual build still blocked

- Integration branch remains based on stable production 9a84d0e. Current renderer pin f7a49f5. GitHub compare lists all 13 original ZIP archives in the renderer commit; both checkouts have package-lock.json. This is repository metadata evidence, not archive byte validation. No archive or source checkout available in current local container; getent hosts for github.com and the production Worker returned no address. Repository is private; no automatic hosted CI triggered because included minutes/billing are unknown.
- Added `npm run verify:integrated` (Node 22+, Git, Python 3, network-enabled clean checkout of release/v46-public-beta-integration). It creates a separate temporary Git worktree at the pinned renderer commit, checks all archive paths and invokes pinned archive SHA verification, installs lockfile dependencies, runs actual integration and full test suites, builds both checkouts, verifies output inventory/asset SHA-256, shell references, stable/beta separation and server bundle, then runs installed Wrangler with --dry-run only. It cleans up only its own temporary worktree and leaves integrated dist available. No deployment, remote migration, sale, paid service, or OAuth modification. New script syntax checked in JS execution environment only; execution on actual checkout BLOCKED. Prior 47 mock/pure assertions are not newly run or evidence of a full build.
- Next action is not another development stage: run the command in a network-enabled checkout (e.g. Codex attached to repo), return actual log with any first failure. Do not use npm run cloudflare:deploy or cloudflare:check after integrated build (would rebuild without beta); no production promotion without real tests and mobile/browser acceptance. No graphical changes. Production remains unchanged.


## V46 integration candidate — freeze graphics and preserve production

- Branch release/v46-public-beta-integration starts at production 9a84d0e, frozen renderer input f7a49f5d9409481d3f5d76ead2e47d552216ceb9. Owner accepted speech sync and stopped graphical changes. V46 actual report: 50s, 1500/1500, 11 episodes, office/forest, 212 observed speech frames and 0 silent-mouth violations; 291 blocked travel frames, 0 actual travel, 62 missing pointing target frames, missing door. Explicit experimental beta; not universal film generator or commercial acceptance.
- Optional same-origin entry `/?videoBeta=1`, iframe `/video-beta/video-editor/?araPilot=1&v=46&look45=1&fix=2`. Stable editor remains default. Beta entry hidden unless package-generated shell marker and matching availability manifest are present. Normal build does not request missing beta assets. Existing same-origin/window message guards and transfer queue preserved. Link opens separate tab so current work is not switched mid-export; transfer uses the existing voice editor in that tab. Production voice provider and API/auth/billing behavior unchanged.
- Separate integration builder runs pinned clean preview checkout, validates V46 camera2 shell/export/runtime/bridge markers, then builds stable app from integration checkout. Copies only preview static editor, permitted asset roots and styles into a separate /video-beta/ subtree, rebases known root-relative static URLs, hashes inventory, checks 25 MiB individual and 20,000 combined asset limits, rejects symlinks. No preview Worker bundled, no database migrations, no external runtime proxy. Rollback by normal build without beta assets. `npm run build:integrated` requires ARA_PREVIEW_CHECKOUT pointing to separate pinned checkout with dependencies and original archives. Run `npm run test:beta-integration`, `npm test`, then integrated build, `npx wrangler deploy --dry-run` (not normal cloudflare:check, which would rebuild without beta), desktop/mobile smoke and physical 50-second export; only after approval promote to production. Do not publish automatically or enable sales.
- 12 pure packaging assertions and 35 simulated parent bridge assertions PASS. Source JS syntax parsed with mocked environment. Full pinned artifact build/actual asset URL dependencies, Cloudflare dry-run, browser and live main site NOT TESTED: current DNS cannot resolve github.com or production Worker. The integration is an unpublished candidate, not completed deployment. Full artifact size/asset count and production dependencies remain to verify. Production branch unchanged; no paid resources.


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



## V46 R2 unified stages 1–4 — local verification, 2026-12-02

- Candidate combines single-actor plans, spatial target handling, world-camera turn and arm gesture repairs, and camera composition/push-in inside the integration build script. The pinned `renderer-v46/` source tree remains unchanged.
- Local Node 24.22.3 verification: `npm run test:beta-integration`, `npm test`, `npm run build`, and `npm run cloudflare:check` PASS. Build inventory: 693 V46 assets / 1023 client files; pinned renderer: 1012/1012 exact blobs. Wrangler completed `--dry-run` with DB, KV, and ASSETS bindings; no deploy or migration.
- Corrections discovered by execution are in the candidate script: escaped dynamic-regex whitespace, obstacle test now blocks the tested camera path and allows a verified reroute or motivated cut, and turn sampling uses at least 30 samples per second.
- `npm run test:browser` is BLOCKED before page launch because the configured Chromium wrapper points to missing `/usr/lib/chromium/chromium`. Real WebGL/WebM, WAV synchronization and physical Android acceptance are NOT TESTED.
- Next: use a functioning browser/Android to export the specified control scenario with the same R2 WAV; inspect WebM and QA JSON, then decide separately whether to promote. Production remains unchanged.


## V46 camera direction handoff — 2026-12-03

- Updated `scripts/build-integrated-beta.mjs`: special tracking and continuous push shots now derive the actor's screen travel direction from the episode samples and the actual selected camera view, then store it in same-group camera continuity and include it in per-shot QA metadata. An explicit `null` now clears a direction when the episode has no meaningful travel, instead of silently retaining stale direction.
- Expected effect: the next episode's camera candidate ranking can use the immediately preceding walking/push shot's real screen direction, reducing wrong-way travel continuity after a special shot. This is a source-level expectation; no WebGL clip was viewed.
- No tests, build, WebGL, Android check, deployment, production branch, or paid service was run/changed in this step.


## V46 repeated walking recognition — 2026-12-03

- QA review of the submitted R2 export found that only the first of five episodes walked. `motion-director.js` recognized `идёт` but missed `продолжает идти` and `делает ещё несколько шагов`; the exported report showed later episodes as idle and no active push.
- Added a build-time patch for those continuation forms plus integrated regression assertions requiring both continuation beats to keep the walk clip and remain in one scene group. Preview UI/cache and QA repair markers now identify the new build as `продолжение ходьбы` / `v46-r2-walk-continuity-1`.
- Local full checkout is unavailable, so these assertions have not run here. The test branch preview build and a fresh WebGL export remain to verify; no artistic-success claim is made. Production is unchanged.
