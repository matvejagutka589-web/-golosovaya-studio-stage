# Текущее состояние проекта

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


## Integrated build handoff — actual build still blocked

- Integration branch remains based on stable production 9a84d0e. Current renderer pin f7a49f5. GitHub compare lists all 13 original ZIP archives in the renderer commit; both checkouts have package-lock.json. This is repository metadata evidence, not archive byte validation. No archive or source checkout available in current local container; getent hosts for github.com and the production Worker returned no address. Repository is private; no automatic hosted CI triggered because included minutes/billing are unknown.
- Added `npm run verify:integrated` (Node 22+, Git, Python 3, network-enabled clean checkout of release/v46-public-beta-integration). It creates a separate temporary Git worktree at the pinned renderer commit, checks all archive paths and invokes pinned archive SHA verification, installs lockfile dependencies, runs actual integration and full test suites, builds both checkouts, verifies output inventory/asset SHA-256, shell references, stable/beta separation and server bundle, then runs installed Wrangler with --dry-run only. It cleans up only its own temporary worktree and leaves integrated dist available. No deployment, remote migration, sale, paid service, or OAuth modification. New script syntax checked in JS execution environment only; execution on actual checkout BLOCKED. Prior 47 mock/pure assertions are not newly run or evidence of a full build.
- Next action is not another development stage: run the command in a network-enabled checkout (e.g. Codex attached to repo), return actual log with any first failure. Do not use npm run cloudflare:deploy or cloudflare:check after integrated build (would rebuild without beta); no production promotion without real tests and mobile/browser acceptance. No graphical changes. Production remains unchanged.


## V46 integration candidate — freeze graphics and preserve production

- Branch release/v46-public-beta-integration starts at production 9a84d0e, frozen renderer input f7a49f5d9409481d3f5d76ead2e47d552216ceb9. Owner accepted speech sync and stopped graphical changes. V46 actual report: 50s, 1500/1500, 11 episodes, office/forest, 212 observed speech frames and 0 silent-mouth violations; 291 blocked travel frames, 0 actual travel, 62 missing pointing target frames, missing door. Explicit experimental beta; not universal film generator or commercial acceptance.
- Optional same-origin entry `/?videoBeta=1`, iframe `/video-beta/video-editor/?araPilot=1&v=46&look45=1&fix=2`. Stable editor remains default. Beta entry hidden unless package-generated shell marker and matching availability manifest are present. Normal build does not request missing beta assets. Existing same-origin/window message guards and transfer queue preserved. Link opens separate tab so current work is not switched mid-export; transfer uses the existing voice editor in that tab. Production voice provider and API/auth/billing behavior unchanged.
- Separate integration builder runs pinned clean preview checkout, validates V46 camera2 shell/export/runtime/bridge markers, then builds stable app from integration checkout. Copies only preview static editor, permitted asset roots and styles into a separate /video-beta/ subtree, rebases known root-relative static URLs, hashes inventory, checks 25 MiB individual and 20,000 combined asset limits, rejects symlinks. No preview Worker bundled, no database migrations, no external runtime proxy. Rollback by normal build without beta assets. `npm run build:integrated` requires ARA_PREVIEW_CHECKOUT pointing to separate pinned checkout with dependencies and original archives. Run `npm run test:beta-integration`, `npm test`, then integrated build, `npx wrangler deploy --dry-run` (not normal cloudflare:check, which would rebuild without beta), desktop/mobile smoke and physical 50-second export; only after approval promote to production. Do not publish automatically or enable sales.
- 12 pure packaging assertions and 35 simulated parent bridge assertions PASS. Source JS syntax parsed with mocked environment. Full pinned artifact build/actual asset URL dependencies, Cloudflare dry-run, browser and live main site NOT TESTED: current DNS cannot resolve github.com or production Worker. The integration is an unpublished candidate, not completed deployment. Full artifact size/asset count and production dependencies remain to verify. Production branch unchanged; no paid resources.


Обновлено: 2026-11-27 UTC. Ветка: `unified-cloudflare`. Исходная точка аудита: `64cb88e`.

## Восстановленный контекст

- В новой среде незакоммиченных файлов предыдущей сессии не было.
- Production и remote `unified-cloudflare` совпадали по ключевым 3D-файлам; последний опубликованный коммит — исправление Cloudflare-совместимого OAuth fetch redirect `64cb88e`.
- История кинематографической Studio находится в отдельной несвязанной Git-истории ветки `main`. Её итог `8d7637f` (V73) был перенесён в объединённый сайт снимком в `c48d1b4`, а не merge-коммитом.
- Ключевые `motion-3d.js`, `motion-director.js`, `motion-engine.js`, `motion-offline-export.js`, `motion-quality.js` в объединённой ветке побайтно совпадают с V73. `motion-lab-ui.js` дополнительно содержит интеграцию с основным редактором голоса и безопасный fallback.
- Сохранённых шести тестовых видео предыдущей сессии в Git нет. В репозитории есть только три маленьких demo MP4; выдавать их за доказательство реалистичного 3D нельзя.

## Production

- `/api/health`: HTTP 200, статус `beta`.
- Все 12 коммерческих readiness-условий сейчас `false`: TTS, mail, billing, seller, protection, admin, backup, deviceQA, paymentQA, voiceQA, legalQA, alerts.
- Продажи корректно закрыты.
- Production раздаёт стандартные 3D assets и шесть realistic pilot GLB через Worker-прокси на Railway. Суммарный размер шести realistic GLB — около 74 МБ без учёта декодирования/WebGL.

## Подтверждено

- 19 локальных unit/integration-наборов проходят после добавления проверок надёжности и выборочной 3D-загрузки.
- Cloudflare dry-run проходит: 117 статических файлов, Worker bindings `FILES_KV`, `DB`, `ASSETS`.
- Production browser smoke проходит в desktop и Android-эмуляции без console/request errors и без горизонтального переполнения.
- Google OAuth unit/integration регрессия проходит; владелец ранее подтвердил реальный Android OAuth.
- Из предыдущего V73-аудита восстановлено: 409 внутренних Studio-тестов PASS, 1 skip; 6-секундный 1080×1920/30 FPS H.264/AAC proof; диагностические 30/60 секунд только 432×768/6 FPS; Full HD 30/60 секунд остановлены после 150 кадров.

## Не подтверждено или не готово

- Реалистичный 3D не готов для слабых устройств: software-WebGL Chromium не закончил подготовку realistic library за 240 секунд.
- Физический Android performance/export не проверен в этой сессии.
- Реальная генерация TTS, клон, длинная озвучка и MP4 со звуком требуют настроенных провайдеров/доступа и отдельной проверки.
- Полные 30/60-секундные 1080p30 MP4 не подтверждены.
- Художественная оценка шести новых тематик и сохранённые before/after видео отсутствуют.
- Railway остаётся внешней зависимостью assets/MP4; бесплатность и лимиты нужно сверять по реальному аккаунту, а не обещать.

## Текущий технический фокус

1. Выборочная загрузка одного героя/нужного cast реализована; следующий шаг — LOD и снижение стоимости самого рендера.
2. Создать воспроизводимый six-theme realistic QA с сохранением MP4, кадров, ffprobe и художественной матрицы.
3. После успешного 6-секундного 720p30 WebM проверить MP4/AAC, затем 1080p30 и длинные checkpoint/recovery.

## Новый realistic baseline

- Storyboard запросил и загрузил один pilot GLB вместо всех шести.
- Preview при локально доступных assets: 9,462 секунды.
- Production preview через Cloudflare/Railway: 12,725 секунды, один pilot GLB, ошибок 0.
- Реальный экспорт сайта: `qa-artifacts/realistic-baseline-720p30.webm`.
- 720×1280, 30 FPS, 6 секунд, 180/180 уникальных кадров; software render 351,397 секунды.
- Художественная оценка сохранена в `qa-artifacts/realistic-baseline-review.md`; это инженерный baseline, не финальный киноуровень.

## Performance/export pass после `85b0302`

- Adaptive profiles: cinematic, balanced и software/SwiftShader; preview остаётся cinematic.
- Сопоставимый одноактёрный 720p30 export: 29,532 с вместо 351,397 с, то есть 11,90× быстрее.
- 180/180 декодированных и уникальных кадров; SSIM с baseline 0,899791. Лицо в software profile заметно мягче.
- Главная оставшаяся стоимость — импорт/масштабирование WebGL frame в software WebCodecs (23,942 с).
- Шесть тематических WebM сохранены; время 28,480–40,540 с. Сложные 3–4-rig сцены не достигают 10× относительно одноактёрного baseline.
- H.264/AAC 1080×1920/30 proof: 6,000 с, 180 кадров, синхронный AAC 48 kHz.
- 30/60-секундные transport proofs: 900/1800 кадров и точные audio/video durations; источник зациклен, поэтому уникальные длинные постановки всё ещё не подтверждены.
- Production free Edge demo TTS скачан и проверен. Protected MP4 endpoint без owner access code ожидаемо вернул 401.
- Художественный уровень остаётся BLOCKED: generic/game-like identities, волосы/глаза/руки и мимика не достигли premium realism.
- Performance commit `94d4244` и deployment-state follow-up `95bacc1` pushed. Automatic Cloudflare deploy подтверждён тремя совпавшими asset hashes, health HTTP 200 и desktop/Android-emulation smoke. Продажи остаются закрыты: 0/12 readiness.


## V46 camera direction handoff — 2026-12-03

- Updated `scripts/build-integrated-beta.mjs`: special tracking and continuous push shots now derive the actor's screen travel direction from the episode samples and the actual selected camera view, then store it in same-group camera continuity and include it in per-shot QA metadata. An explicit `null` now clears a direction when the episode has no meaningful travel, instead of silently retaining stale direction.
- Expected effect: the next episode's camera candidate ranking can use the immediately preceding walking/push shot's real screen direction, reducing wrong-way travel continuity after a special shot. This is a source-level expectation; no WebGL clip was viewed.
- No tests, build, WebGL, Android check, deployment, production branch, or paid service was run/changed in this step.


## V46 repeated walking recognition — 2026-12-03

- QA review of the submitted R2 export found that only the first of five episodes walked. `motion-director.js` recognized `идёт` but missed `продолжает идти` and `делает ещё несколько шагов`; the exported report showed later episodes as idle and no active push.
- Added a build-time patch for those continuation forms plus integrated regression assertions requiring both continuation beats to keep the walk clip and remain in one scene group. Preview UI/cache and QA repair markers now identify the new build as `продолжение ходьбы` / `v46-r2-walk-continuity-1`.
- Local full checkout is unavailable, so these assertions have not run here. The test branch preview build and a fresh WebGL export remain to verify; no artistic-success claim is made. Production is unchanged.
