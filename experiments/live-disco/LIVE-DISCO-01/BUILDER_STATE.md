# LIVE-DISCO-01 — Builder v006

**LOCAL_CANDIDATE_READY / STOP_BEFORE_PUBLICATION.** Поручение LIVE-DISCO-LIGHTING-AFTER-MAX-V005-ONCE выполнено до локальной выдачи. Exact source commit 929d3ab732f6ef93f52dc96a9156c907f8a191cb; полная выдача — CANDIDATE-V006.md и CANDIDATE.json.

MP4: K:\Agents\R4D\Live-Disco-01\versions\v006\exports\live-disco-v006.mp4, SHA-256 f07ed832ef8f2bd9ff600ca69fb17e9582aaa715c7a04be988221a89f4a109e5, 4698234 bytes, H.264/yuv420p, 864×1536, 30fps, 480 frames/16s, без звука. Проект: K:\Agents\R4D\Live-Disco-01\versions\v006\project\.

Первый checkpoint: baseline v005 сохранён из a97d0fc3 в versions\v005\project\, 14 файлов/ассетов и BASELINE.json. Прежний K project оставлен v005; 17 файлов проверены. Source/clean plate, локальный и публичный MP4 v005 совпали с прежними SHA. PRESERVATION-V006.json подтверждает неизменные silhouettes/pivots/sprite construction, оба участка формул движения и все characters values. STATE.md/MAX-REVIEW-V005.md и записи приёмки — CTO; не тронуты.

Свет: локальное приглушение и включение запечённых отражений с сохранённой светлой фактурой пола; реальные LED-ячейки исходника и меняющаяся высота столбцов; цветовой свет ламп, звезда/постаменты; более выразительные мембраны. Ранние чёрные пятна исправлены в рамках того же v006. Арт/генерация/музыка/новый редактор не добавлялись.

Самопроверка exact MP4 на 390×844 при 1×: 102.861s/6 стыков, errors [], readyState4, no horizontal overflow, 9 dropped из3148 frames. Просмотрены 8 последовательных playback-кадров за два полных цикла; также 0.3/1.3s в обычном/телефонном размере. Receipts и картинки в versions\v006\selfcheck\. Не физический телефон и не независимый QA.

Следующий шаг только CTO → существующий Visual QA exact v006; затем отдельное техническое продолжение на публикацию. QA Builder не запускал; v006/каталог/production не публиковал. Hardcoded v005 publisher не запускался.

## Подготовка публикации v006

Выдача CANDIDATE-V006.md уже commit/push b337fe60. Зафиксированные MP4/source/lighting/config не менялись; их входные SHA повторно совпали. Подготовлены отдельные review-v006.html / publish-review-v006.py / RELEASE-SPEC-V006.template.json и exact трёхфайловый пакет в K:\Agents\R4D\Live-Disco-01\versions\v006\review-package\; архив/хеши и порядок — RELEASE-PREP-V006.md. Локальный dry-run на текущих GET-копиях каталогов обновил три существующие карточки, сохранив остальной HTML; пакет/ссылки/хеши проверены. Старые v005 templates не менялись.

WAIT_FOR_QA_AND_CTO_TECHNICAL_CONTINUE. Удалённых записей, загрузок, root switch/reload, --activate и публикации v006 не было. STATE/MAX-REVIEW/QA остаются у CTO.

---

История Builder v005:

# LIVE-DISCO-01 — состояние Builder

Кандидат live-disco-v005 готов к короткой независимой проверке CTO/Visual QA. Код/маски/параметры: этот пакет. Полный редактируемый проект: K:\Agents\R4D\Live-Disco-01\project\. MP4: K:\Agents\R4D\Live-Disco-01\exports\live-disco-v005.mp4 — 16 s, 864×1536, 30 fps, H.264, 480 frames, без звука; SHA-256 956d2e055e9b872432cde866733ec54d783a0add9ecaf6a7d65db8e492ca2a57.

Исходник получен штатным Google Drive fetch; точный SHA/контейнер/размер совпали; полный кадр открыт лично до первого рендера. Provenance в assets/PROVENANCE.json и K source.

Самопроверка: полный кадр в обычном размере, проектная пауза, MP4 playback 46.9 s / 2 стыка цикла, readyState 4, video errors 0; отдельный повторный экспорт 2 s после green.cycles 8→4; отдельная копия проекта открылась/отрендерила кадр после npm ci offline. В headless playback наблюдалось 17 dropped frames из 1404; это не замер игрового runtime. Не заявляется человеческая оценка атмосферы или независимый QA.

Подложка за персонажами — один встроенный ImageGen (запрос сохранён), видимые персонажи — исходные пиксели через ручные маски. Исследование автоматизации/универсальности, перенос PixiJS и музыка не выполнялись. Предварительные MP4 v001–v004 сохранены локально как подготовительные; текущий кандидат только v005.

PUBLISHED / AWAITING_INDEPENDENT_VISUAL_QA. Exact Review: https://superflight.space/review/r4d/live-disco-01/v005/ . Source commit a97d0fc3799b5099ea956f0873d23a9749dac850; полная выдача и receipts — DELIVERY.md. Публичный MP4 проверен после реального перехода из каталога: 90.114 s / 5 стыков, 2704 frames, dropped 0, errors 0, console errors/warnings 0, full composition и no overflow при 390×844. В обоих каталогах добавлена только карточка Live Disco; 1846 чужих browser-файлов сохранены. Первая попытка публикации откатилась из-за раннего 404; повторная активация тех же immutable bytes прошла после короткого ожидания готовности worker. Следующий шаг — короткий независимый Visual QA exact v005 и приёмка CTO. Файл STATE.md принадлежит CTO; Builder его восстановил из CTO commit после пересечения и больше не ведёт.
