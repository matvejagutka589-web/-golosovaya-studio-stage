# Настоящий FFmpeg для Голосовая Studio

Этот проект содержит Node.js сервер с установленным FFmpeg в Docker, не браузерный монтаж.

1. Открыть https://railway.com/new в Chrome и войти через GitHub.
2. Нажать Deploy from GitHub repo; дать Railway доступ к приватному репозиторию matvejagutka589-web/-golosovaya-studio-stage; выбрать main.
3. Railway найдёт корневой Dockerfile (Node 22 + FFmpeg).
4. В сервисе открыть Variables → New Variable. Создать STUDIO_STAGING_ACCESS_CODE со случайным секретом длиной минимум 24 символа. Никому его не отправлять. Тот же секрет вводится в тестовом интерфейсе Studio.
5. Deploy. В Settings → Networking → Public Networking нажать Generate Domain.
6. Проверить URL вида https://XXXX.up.railway.app/health. Если показывает ok:true, открыть https://XXXX.up.railway.app/video.html.
7. В Studio создать 2 сцены, загрузить 2 JPG/PNG и WAV, открыть Продакшен, выключить субтитры для первого теста, нажать Собрать MP4, скачать результат.

Только тест: до 10 сцен, H.264/AAC, 720×1280, максимум 3 попытки. Бесплатный хостинг может остановить сервис, временные файлы при рестарте исчезнут. AI модели не подключены. Free/trial у Railway возможен без карты, но аккаунт может не пройти проверку и тогда развёртывание будет недоступно; не выбирать платный план без отдельного решения.

GitHub Actions → FFmpeg smoke test → проверка сборки MP4 на Linux без карты. Путь /offline-render.html больше не нужен.
