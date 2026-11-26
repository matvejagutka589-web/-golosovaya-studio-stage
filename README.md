# Голосовая · Studio

В редакторе `/motion-lab.html` можно озвучить сценарий локальным eSpeak NG и собрать MP4. Код доступа Studio задаётся через `STUDIO_STAGING_ACCESS_CODE`. Для покадрового экспорта нужен браузер с WebCodecs, для сведения и проверки MP4 на сервере нужны FFmpeg и ffprobe.

Сценарий по теме доступен при настройке локального llama.cpp. Запустите `llama-server` на `127.0.0.1` с параметром `--api-key-file` и совместимой instruct-моделью. Передайте серверу Studio порт в `STUDIO_LOCAL_WRITER_PORT` и тот же ключ в `STUDIO_LOCAL_WRITER_KEY`. Локальная проверка использовала [Qwen3-0.6B GGUF](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF) с лицензией Apache-2.0. Черновики фактических форматов требуют редакторской проверки.

Приёмочный набор `scripts/motion-narration-browser.cjs` запускает шесть сценариев через интерфейс Studio, скачивает MP4 и проверяет декодированные кадры. Укажите `STUDIO_QA_URL`, `STUDIO_QA_ACCESS_CODE` и при необходимости `CHROME_BIN`, `STUDIO_QA_OUT` и `STUDIO_QA_TIMEOUT_MS`. Тест использует Playwright Core, Chromium и FFmpeg.
