# LIVE-DISCO-01 — состояние Builder

Кандидат live-disco-v005 готов к короткой независимой проверке CTO/Visual QA. Код/маски/параметры: этот пакет. Полный редактируемый проект: K:\Agents\R4D\Live-Disco-01\project\. MP4: K:\Agents\R4D\Live-Disco-01\exports\live-disco-v005.mp4 — 16 s, 864×1536, 30 fps, H.264, 480 frames, без звука; SHA-256 956d2e055e9b872432cde866733ec54d783a0add9ecaf6a7d65db8e492ca2a57.

Исходник получен штатным Google Drive fetch; точный SHA/контейнер/размер совпали; полный кадр открыт лично до первого рендера. Provenance в assets/PROVENANCE.json и K source.

Самопроверка: полный кадр в обычном размере, проектная пауза, MP4 playback 46.9 s / 2 стыка цикла, readyState 4, video errors 0; отдельный повторный экспорт 2 s после green.cycles 8→4; отдельная копия проекта открылась/отрендерила кадр после npm ci offline. В headless playback наблюдалось 17 dropped frames из 1404; это не замер игрового runtime. Не заявляется человеческая оценка атмосферы или независимый QA.

Подложка за персонажами — один встроенный ImageGen (запрос сохранён), видимые персонажи — исходные пиксели через ручные маски. Исследование автоматизации/универсальности, перенос PixiJS и музыка не выполнялись. Предварительные MP4 v001–v004 сохранены локально как подготовительные; текущий кандидат только v005.

PUBLISHED / AWAITING_INDEPENDENT_VISUAL_QA. Exact Review: https://superflight.space/review/r4d/live-disco-01/v005/ . Source commit a97d0fc3799b5099ea956f0873d23a9749dac850; полная выдача и receipts — DELIVERY.md. Публичный MP4 проверен после реального перехода из каталога: 90.114 s / 5 стыков, 2704 frames, dropped 0, errors 0, console errors/warnings 0, full composition и no overflow при 390×844. В обоих каталогах добавлена только карточка Live Disco; 1846 чужих browser-файлов сохранены. Первая попытка публикации откатилась из-за раннего 404; повторная активация тех же immutable bytes прошла после короткого ожидания готовности worker. Следующий шаг — короткий независимый Visual QA exact v005 и приёмка CTO. Файл STATE.md принадлежит CTO; Builder его восстановил из CTO commit после пересечения и больше не ведёт.
