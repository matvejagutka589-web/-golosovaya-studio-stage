# Changelog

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
