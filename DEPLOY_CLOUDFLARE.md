# Cloudflare Pages — бесплатный интерфейс Studio 0.9

Содержимое \`public/index.html\` — самостоятельный редактор Studio 0.9. Никакие серверные секреты в папку \`public\` не скопированы.

## Первое размещение
1. Открой https://dash.cloudflare.com/ → Workers & Pages → Create application → Pages → Connect to Git.
2. Подключи GitHub и выбери приватный репозиторий \`matvejagutka589-web/-golosovaya-studio-stage\`.
3. Production branch: \`main\`.
4. Framework preset: None (нет фреймворка).
5. Build command: оставь пустым.
6. Build output directory: \`public\`.
7. Root directory: \`/\` (корень репозитория; по умолчанию).
8. Save and Deploy — Cloudflare покажет рабочий адрес вида \`https://<имя>.pages.dev\`.

Важно: это только статический интерфейс. Он не запускает Node.js/FFmpeg и внешние AI-модели.
Для FFmpeg требуется подключённый сервер (например, Railway), для AI — настроенный защищённый API.
Cloudflare Pages хостит только содержимое \`public\`; Dockerfile и \`server.mjs\` не публикуются.

Если Cloudflare не показывает приватный репозиторий, в настройках GitHub App "Cloudflare Workers and Pages" разреши доступ именно к нему.
