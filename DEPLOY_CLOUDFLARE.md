# Cloudflare Pages — бесплатная сборка «Голосовая Studio»

## Актуальная публикация Pages

> Этот документ описывает **браузерную бесплатную сборку** в папке `free-start`. 
> Старая статическая публикация из `public` — отдельный экспериментальный интерфейс,
> не используйте её вместо `free-start/dist`.

Проект GitHub: `matvejagutka589-web/-golosovaya-studio-stage` (приватный), ветка `main`.

В Cloudflare Dashboard:

1. Workers & Pages → Create application → внизу «Continue to Pages».
2. Import an existing Git repository → Get started → выбрать репозиторий.
3. Framework preset: `None`.
4. Production branch: `main`.
5. Build command:
   ```sh
   cd free-start && npm install --ignore-scripts --no-audit --no-fund && npm run build
   ```
6. Build output directory: `free-start/dist`.
7. Root directory: оставить по умолчанию (корень репозитория).
8. Save and Deploy.

Cloudflare Pages публикует только файлы из `free-start/dist`. Скрипт
`free-start/build.mjs` собирает HTML/JS и локальные библиотеки
`@ffmpeg/*`, а 31-МиБ WASM-файл делит на части не больше 16 МиБ.

## Если возникает 404

- Открыть **Pages**, а не одноимённый **Worker**.
- Проверить **Settings → Builds**: каталог `free-start/dist`, команда выше, root — корень.
- После изменения настроек инициировать **новую сборку** (например, коммитом в `main`).
  Старый деплой автоматически не меняет содержимое.
- Проверить статус **Deployments**. Если сборка неуспешна:
  **Deployments → View details → Build log** — прочитать ошибку.
- При успешном деплое проверить `/`, `/app.js`, `/wasm.js` и
  `/vendor/core/chunks.json` на действующем домене Pages.

## Границы бесплатной версии

Это браузерный экспериментальный монтажный инструмент. Изображения,
озвучка, музыка и SRT загружаются с устройства клиента. Рендер идёт
локально, без платных API. AI-генерация речи/изображений, платёжная
интеграция, защищённые пользовательские заказы и стабильный Android MP4
**ещё не подтверждены**. Рабочий Railway-сервис и подключённый диск
могут начислять плату; их нужно отдельно проверить перед отключением.
