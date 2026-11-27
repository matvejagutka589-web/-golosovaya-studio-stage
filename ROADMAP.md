# Roadmap

## Этап 1 — аудит и стабилизация (текущий)

- [x] Восстановить Git-контекст двух историй и production revision.
- [x] Повторить 17 исходных unit/integration-наборов.
- [x] Добавить ограничение времени 3D-загрузки и 3D-first fallback.
- [x] Добавить воспроизводимый Playwright smoke для desktop/Android-эмуляции.
- [ ] Автоматически инвентаризировать все UI controls и API routes в QA manifest.
- [ ] Проверить authenticated flows изолированным тестовым пользователем без доступа к данным владельца.

## Этап 2 — голос и клонирование

- Проверить реальный браузерный TTS: короткий/длинный текст, паузы, эмоции, диалоги, словарь, WAV/MP3/MP4 upload.
- Проверить Qwen/Chatterbox/Fish только с разрешёнными бесплатными endpoint и честно фиксировать нестабильность.
- Подтвердить списание/возврат токенов при успехе, timeout, отмене и повторе.

## Этап 3 — realistic 3D

- [x] Перейти к загрузке cast по необходимости вместо шести GLB до первого кадра.
- [x] Добавить adaptive cinematic/balanced/software профили для resolution, теней, postprocessing и readback.
- Сделать отдельный mobile LOD для геометрии, лиц и волос без потери likeness.
- Расширять окружения процедурно и CC0-ресурсами с manifest лицензий.
- Улучшить анатомию, facial morphs, lip sync, gait/IK, физические контакты и continuity личности.
- [x] Сохранить baseline и candidate видео для шести обязательных тематик.
- [x] Сохранить первый realistic baseline 720p30 и контрольные кадры.

## Этап 4 — автоматический конвейер

- Тема → сценарий → narration → storyboard → cast/set/props → animation/camera → sound/subtitles → verified MP4.
- Убрать ручное подтверждение этапов, сохранив отмену, прогресс, checkpoint и повтор после сбоя.
- Изолировать очередь, проекты и storage между пользователями.

## Этап 5 — экспорт и устройства

- 720×1280/30 как mobile baseline; 1080×1920/30 после preflight; 60 FPS только по измеренной возможности.
- [x] Проверить локальный H.264/AAC, frame count, duration и 30/60-секундную transport stability без повторного 3D-render.
- Проверить authenticated production conversion и уникальные 30/60-секундные постановки.
- Провести отдельные реальные тесты Android; эмуляция не закрывает deviceQA.

## Этап 6 — коммерческий запуск

- Закрыть все 12 readiness-флагов реальными доказательствами.
- Тестовые платежи — только после разрешения; реальные платежи не проводить.
- Проверить legal seller data, privacy/terms, abuse protection, backup restore и alerts.
