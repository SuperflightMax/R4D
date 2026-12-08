# LIVE-DISCO-01 · v006 — опубликованный кандидат для просмотра

**REVIEW_CANDIDATE_PUBLISHED / QA PASS В УЗКОМ НАБЛЮДАЕМОМ ОБЪЁМЕ.** Приёмка Макса и человеческое впечатление от ритма/атмосферы не заявляются.

- Review: https://superflight.space/review/r4d/live-disco-01/v006/
- MP4: https://superflight.space/review/r4d/live-disco-01/v006/live-disco-v006.mp4
- Предыдущая v005 сохранена: https://superflight.space/review/r4d/live-disco-01/v005/
- Exact source: `929d3ab732f6ef93f52dc96a9156c907f8a191cb`; MP4 SHA-256 `f07ed832ef8f2bd9ff600ca69fb17e9582aaa715c7a04be988221a89f4a109e5`, 4698234 байта; H.264/yuv420p, 864×1536, 30 fps, 480 кадров / 16 секунд, без звука.
- Редактируемый проект: `K:\Agents\R4D\Live-Disco-01\versions\v006\project\`. MP4, lighting/config, арт и движения при публикации не менялись; нового рендера не было.

## Основание и точный объём QA

Публикация разрешена адресным техническим продолжением CTO `LIVE-DISCO-V006-PUBLISH-BOUNDED-REVIEW-ONCE` в рамках GO Макса `Sentinel_6cf38773772c8191a7d86d825c018a07`. Финальное уточнение CTO предписало использовать [QA-V006.md](QA-V006.md) именно на commit `f401934de8915bea3439f00d2d13a4d6ae541cb2`, QA turn `01a25638-7025-7791-a2f3-d6df548f96d5`.

Итог QA — PASS для фактически наблюдаемых изменений элементов и сохранности сцены в короткой агентской проверке. По прежним сохранённым фазам отдельно подтверждены пол/EQ, изменения ламп и цветовых ореолов, мембран, звезды и постаментов; проект и сохранность основы подтверждены. Прежний PARTIAL уточнён владельцем QA по тем же доказательствам, без изменения видео и без новых петель/рендеров. В метаданных стоят `qa_reference` / `qa_verdict`, а не ложная ссылка PARTIAL в поле `qa_pass_reference`.

Человеческое ощущение общего ритма, атмосферы и убедительности баса остаётся непроверенным. Последовательные снимки не исключают краткий межкадровый дефект; физический телефон и runtime/performance не проверялись. Художественный PASS и принятие Максом не объявляются. На всех текущих карточках это кандидат коррекции света v006 с указанным узким объёмом QA и ограничением человеческой оценки.

## Штатный выпуск и сохранность

Свежая база — `/srv/superflight-review/releases/music-performance-01-v006`, manifest SHA-256 `d737c8d2939255b6c3adb98d64e84ad3ad4d67767c5be79b14b3641606f03b8d`, snippet SHA-256 `26f0d0825a4c06bc7540bd30c61d59fd3d63e40e90acb77e1c70efab43019cd7`.

Использованы существующий общий Review lock и штатные inventory/atomic-switch helpers. Новый immutable root: `/srv/superflight-review/releases/r4d-live-disco-01-v006-f07ed832`. Добавлены только player/MP4/poster; обновлены три существующие карточки Live Disco в двух каталогах, с отдельной ссылкой на v005. Остальные **2455 файлов** и metadata прежних директорий сохранены; все девять защищённых конфигураций совпали. Менялся только литерал root существующего Review snippet; `nginx -t` и graceful reload прошли. Прежние releases сохранены, игровые/приватные сервисы и production не изменялись.

Release manifest SHA-256: `c7c0649515531ac05eb677b6ffb217b3579dec8293a07413f02c58d79ccf4c22`. Итоговый snippet SHA-256: `a350e61201564d703223d623e4ed6a66e5dfcd69fad5ac1c5560f976dc0b8f4c`. Backup / guarded rollback: `/opt/superflight-studio/backups/review-live-disco-01-v006-20261208T152317Z/`; rollback проверяет отсутствие позднейшего release и сохранность metadata snippet.

## Фактическая публичная проверка доставки

Серверная проверка exact HTML/MP4/poster и двух каталогов прошла. Дополнительно с клиентского компьютера выполнены восемь полных GET: эти пять файлов плюс все три публичных файла v005. HTTP 200, точные размеры/SHA-256 и MIME совпали. Публичный MP4 v005 сохранил `956d2e055e9b872432cde866733ec54d783a0add9ecaf6a7d65db8e492ca2a57` / 4627447 байт; его HTML и poster также совпали с исходной базой.

В изолированном Chromium настоящий переход по карточке из `/review/r4d/` открыл exact v006. На 390×844 нажата штатная кнопка Play; receipt: `currentTime 6.7358`, `paused false`, readyState 4, error null, video 864×1536 / 16 s. Отображение 369.984×657.766, пропорция 0.562487 ≈ 9:16; кадр целиком, horizontal overflow false. Снимок просмотрен; console errors/warnings 0. Это проверка доставки, не новая предметная QA или человеческая оценка атмосферы.

## Receipts

`K:\Agents\R4D\Live-Disco-01\versions\v006\delivery\`:

- `CURRENT-BASELINE.json`, `release-spec-authorized.json`, exact `QA-V006-at-f401934d.md`;
- `RELEASE_MANIFEST.json`, `PUBLISHED.json`, `CLIENT-HTTP.json`;
- `PUBLIC-PLAY.txt`, `public-before-play.png`, `public-playing.png`;
- зафиксированный трёхфайловый архив, сценарий и локальная проверка каталога.

STATE.md и QA-V006.md принадлежат CTO/QA и Builder не изменялись, в публикационный commit не включаются. Следующий шаг — предусмотренный просмотр Максом и его оценка атмосферы; новый опыт или коррекция автоматически не запускаются.
