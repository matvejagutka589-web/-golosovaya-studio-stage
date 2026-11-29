# Голосовая — полная объединённая версия

Это полный исходный код опубликованного сайта «Голосовая — ИИ-озвучка» из Sites, включая интерфейс, дизайн, браузерные движки озвучки, видеостудию, Worker API, зависимости, тесты и D1-миграции.

## Cloudflare Workers Free

Конфигурация уже нацелена на существующие ресурсы:

- Worker: `golosovaya`
- D1: `golosovaya-db`
- D1 binding: `DB`
- D1 ID: `808c011a-5246-4d5a-b252-634f936d09b0`
- KV: `golosovaya-files`
- KV binding: `FILES_KV`

KV ID намеренно не записан в репозиторий: `wrangler.jsonc` наследует уже подключённый `FILES_KV` у существующего Worker `golosovaya`. Это не создаёт второй namespace и не требует публиковать идентификатор ресурса в исходниках.

```sh
npm ci
npm test
npm run cloudflare:check
npm run cloudflare:migrate
npm run cloudflare:deploy
```

Сначала применяются все миграции из `drizzle/`, затем публикуется Worker. Секреты провайдеров задаются только через Cloudflare Secrets и не хранятся в Git. Без необязательных облачных ключей остаются доступны встроенные браузерные движки и весь локальный интерфейс; код интеграций сохранён полностью.

Для Google OAuth создать бесплатный OAuth 2.0 Client типа **Web application** и добавить точный redirect URI `https://golosovaya.matvejagutka589.workers.dev/api/account/google/callback`. В Worker задать `GOOGLE_OAUTH_CLIENT_ID` и `GOOGLE_OAUTH_CLIENT_SECRET` через Secrets; при необходимости можно явно задать `GOOGLE_OAUTH_REDIRECT_URI`. Используются Authorization Code + PKCE и проверка подписи Google ID token. Совпадение email не связывает старый аккаунт автоматически: владелец один раз подтверждает прежний пароль, затем выбирает Google-аккаунт с тем же подтверждённым email.

Подробный безопасный порядок переноса существующих данных описан в `docs/cloudflare-migration.md`.

## Автоматическое развёртывание

Production branch: `unified-cloudflare`. Build: `npm run build`. Deploy: `npm run cloudflare:migrate && npx wrangler deploy`. Миграции создают схему D1; перенос существующих данных и секретов выполняется отдельно по инструкции выше.
