# LIVE-DISCO-01 rev2 — private v007 delivery

8 декабря 2026. Единственный канон rev2: `8c1328ef51c7c37450987d183af2552106184f36`.
Source `04e2a0f3342951dc34de04369dc95cf51852506d`, кандидат/пакет Builder `6730c167`.
Независимый QA: **PASS observed scope**, фактически доставленный результат проверен; QA commit `23232844`. Приёмка Макса не заявляется.

## Выданные файлы

| Файл | Ограниченный Drive | SHA-256 | Bytes |
| --- | --- | --- | --- |
| MP4 со звуком | [live-disco-v007.mp4](https://drive.google.com/file/d/11EQCZbiQ_OdYZeAjQaQkwIkHY3GfdPLY/view) | `f7846012e823c3917f2c6c00cc9b394aec2694b04d25baaa7c404771f8a9b95c` | 10020936 |
| Редактируемый проект | [live-disco-v007-project.zip](https://drive.google.com/file/d/1JFysBgR2c4wRXsT2cuM99fD_AGvqspNB/view) | `5923be3a3ef442d9953db0568ada4235e174c21fd358f2c55b2eab4796bfa46d` | 16243260 |

Папка [LIVE-DISCO-01-rev2-private](https://drive.google.com/drive/folders/1DS_GtaYatGN5eSDh1mv7cn8n1Ghym_DO) — существующий внутренний Drive-маршрут Agents/R4D. В ней также `CREDITS-v007.md`, id `1tqHaUTuoaKx52FI7Muj28J2UqKpZLPof`; атрибуция есть внутри ZIP и MP4 comment. CTO загрузил каждый файл один раз. Readback folder/MP4/ZIP/credits: shared=false, permissions только user/owner, никаких anyone/domain/shares. MP4/ZIP metadata совпали по полному SHA-256, размеру и MIME; raw fetch от подключённого аккаунта успешен. QA отдельно скачал доставленные байты и подтвердил оба hash/size.

Нового публичного Review URL нет. Публичная v006 и её карточки не менялись; publish scripts/сервер/production не запускались. В Git только код и текстовые материалы, медиа/музыка/ZIP/новые подложки исключены. Доступ к Drive определяется ACL, а не скрытностью ссылки.

## Формат и редактирование

MP4: 864×1536, 30 fps, 501 frames, 16.7 s, H.264 High/yuv420p faststart, AAC-LC stereo 48 kHz. Локально `K:\Agents\R4D\Live-Disco-01\versions\v007\exports\live-disco-v007.mp4`.

Проект: `K:\Agents\R4D\Live-Disco-01\versions\v007\project\`, ZIP рядом в `versions\v007\`. 30 файлов: код, lockfile, README, исходный WebP, character plate и две локальные подложки, разрешённый оригинал музыки/готовый WAV, beat timeline, credits и manifest hashes. Относительные asset/audio пути, без node_modules/промежуточных кадров/мастера MP4. README описывает npm ci, local preview и повторный H.264+AAC экспорт с имеющимся FFmpeg.

Оба целых корпуса колонок дают басовый акцент 1.7× и возврат. Полные сетки семи EQ с дискретными уровнями/приглушёнными ячейками, вращение обоих винилов при неподвижных основаниях, отдельные фазы всех групп освещения по rev2. Удачные character masks/pivots/formulas/parameters сохранены; цикл 16→16.7 s даёт небольшую адаптацию темпа. Подробности и сохранность — [CANDIDATE-V007.md](CANDIDATE-V007.md).

Музыка: Disco Medusae — Kevin MacLeod, [официальный источник](https://www.incompetech.com/music/royalty-free/index.html?isrc=USUAN1500041), 115 BPM, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 32 доли, фрагмент с16.7606521739 s, подгонка16.695652→16.7 s, gain0.72 и6ms fades; изменения указаны в credits. Главные акценты используют сохранённые beat-маркеры, без FFT/музыкального движка/расходов.

## Независимая проверка

Назначенный Visual QA `visual-qa-r4d-live-disco-01`, session `01a255a7-13d7-7460-87c6-d621ad714ba2`, actual turn `01a256a6-4ae1-7ee1-bb6b-09249fcb5b31`. [QA-V007.md](QA-V007.md): **PASS observed scope**, явного воспроизводимого дефекта/технического blocker не обнаружено. Один короткий проход именно приватной выдачи: два лупа при1×/34.1213s с активным аудиотрактом, затем mute, весь кадр на390×844 без overflow, 25 значимых состояний и начальный кадр. Плеер readyState4/media errors0; наблюдаемы акценты всех групп и сохранность композиции на стыках.

Независимая распаковка доставленного ZIP: CRC/29 входов manifest совпали, npm ci offline/открытие проекта успешны; относительные assets/audio реально используются. Локальная eqIntensity1→0.35 дала видимое изменение и отдельный1s/30frame H.264+AAC экспорт. Основные exact MP4/ZIP и v006 не изменялись. Полный decode звука успешен, ненулевые каналы, clipping0, beat-маркеры/главные визуальные фазы согласованы по одной32-дольной шкале. Подробные receipts остаются в `K:\Agents\R4D\Live-Disco-01\qa\v007\`.

Модель не принимает аудио на вход. Decode/непустой сигнал/активный аудиотракт/beat-маркеры проверяемы; человеческое прослушивание и удовольствие от атмосферы не заявляются. Это граница наблюдения, не найденный дефект и не новый продуктовый gate. Оценка атмосферы остаётся Максу.

Замороженная v006: source `929d3ab732f6ef93f52dc96a9156c907f8a191cb`, MP4 SHA-256 `f07ed832ef8f2bd9ff600ca69fb17e9582aaa715c7a04be988221a89f4a109e5` /4698234 bytes — повторно совпал у CTO. Все18 baseline-файлов, исходный WebP и character plate сохранены по manifest Builder.
