# V46 — изолированный тест серверной части

Текущий preview остаётся статическим до появления двух НОВЫХ тестовых ресурсов. Не использовать production D1/KV.

1. В Cloudflare создать отдельную пустую D1 `golosovaya-v46-qa` и отдельный пустой KV namespace `golosovaya-v46-qa-files`. Проверить их IDs. Существующий production D1 и KV не изменять.
2. В checkout ветки release/v46-public-beta-integration выполнить `CONFIRM_NEW_QA_RESOURCES=yes node scripts/configure-v46-qa.mjs <D1_ID> <KV_ID>`. Скрипт меняет только previews и создаёт отдельный конфиг миграций. Проверить diff. Нельзя использовать ID существующего рабочего KV даже если его ID отсутствует в исходном wrangler.jsonc.
3. С авторизованным Wrangler: `npx wrangler d1 migrations apply QA_DB --remote --config wrangler.preview-migrations.jsonc`. Проверить, что имя и ID именно новой QA D1. Только после этого сохранить конфиг в тестовой ветке. Не выполнять cloudflare:migrate или cloudflare:deploy.
4. Для реального Google-входа создать отдельный Web OAuth client, разрешить callback `https://release-v46-public-beta-integration-golosovaya.matvejagutka589.workers.dev/api/account/google/callback`. Установить секреты QA_GOOGLE_OAUTH_CLIENT_ID и QA_GOOGLE_OAUTH_CLIENT_SECRET только для конкретного Preview в Cloudflare, не в Git. Не копировать production secrets.
5. Проверить /api/health: qaBackend true, qaGoogle true после настройки OAuth. Проверить регистрацию/вход, Edge-озвучку, передачу 6–60 секунд WAV в V46, экспорт 50 секунд на Android. Проверить, что платежи остаются недоступны.

Сервер использует только QA_DB, QA_FILES_KV и отдельные QA OAuth secrets, существующий metered TTS (только edge-free, без платных ключей), аккаунты и файловые API. Не открывает оплату, админку, платное клонирование. Тесты используют SQLite и искусственные аудиобайты, не доказывают реальную генерацию речи или Google callback. Пока ресурсы не созданы и не подключены, live QA BLOCKED.
