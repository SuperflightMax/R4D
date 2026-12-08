# LIVE-DISCO-01 · v005 — передача CTO / Visual QA

**PUBLISHED / AWAITING_INDEPENDENT_VISUAL_QA.** Это производственная выдача Builder, не приёмка Макса.

- Review: https://superflight.space/review/r4d/live-disco-01/v005/
- Сам MP4: https://superflight.space/review/r4d/live-disco-01/v005/live-disco-v005.mp4
- Исходники кандидата: commit `a97d0fc3799b5099ea956f0873d23a9749dac850`, ветка `codex/r4d-live-disco-01`.
- Редактируемый проект: `E:\R4D\live-disco-01\experiments\live-disco\LIVE-DISCO-01\`; полная отдельная копия с ассетами — `K:\Agents\R4D\Live-Disco-01\project\`.
- Локальный ролик: `K:\Agents\R4D\Live-Disco-01\exports\live-disco-v005.mp4`, 4627447 bytes, SHA-256 `956d2e055e9b872432cde866733ec54d783a0add9ecaf6a7d65db8e492ca2a57`; H.264, 864×1536, 30 fps, 480 кадров / 16 секунд, без музыки.

## Первый обязательный checkpoint

До первого рендера оригинальные 175152 байта получены штатным Google Drive connector и сохранены в `K:\Agents\R4D\Live-Disco-01\source\Millionko-disco-source-2026-12-08.png`. Фактический WebP, RGB, 864×1536; SHA-256 `9dd6e9a828827defd7bfd2edf4e6d16f8ec2d1b6ddfb6f2d1c43410c8077718f`. Весь кадр лично открыт через `functions.view_image`; надпись/корона, все пять персонажей, две колонки, поле и пять отверстий подтверждены. Provenance сохранён рядом и в проекте.

## Что фактически проверено Builder

Полная композиция в обычном размере, отдельные движения пяти персонажей, мембраны/свет/индикаторы; проектная пауза. MP4 в изолированном Chromium воспроизвёл более двух полных циклов: 46.9 секунды / два стыка, video errors 0, readyState 4. За время проверки были 17 dropped frames из 1404: это наблюдение headless-плеера, не измерение игрового runtime. Отдельная копия проекта открылась после `npm ci --offline`; повторный экспорт 2 секунд после локальной правки `characters.green.cycles: 8 → 4` выполнен. Музыка/реальный PixiJS/производительность/человеческая оценка атмосферы не проверялись.

Публичная выдача HTML, MP4, обложки и обоих каталогов дала HTTP 200 с точными SHA-256. Настоящий переход по карточке общего Review ведёт на exact v005; стандартный плеер загрузил ролик 864×1536 / 16 s. Публичный MP4 воспроизводился 90.114 секунды: пять стыков, 2704 кадра, dropped frames 0, video errors 0, console errors/warnings 0, readyState 4. В браузере 390×844 вся сцена видна целиком, горизонтального overflow нет. Это браузерная проверка, не физический телефон. Авторская проверка доставки не заменяет назначенный независимый Visual QA.

## Штатная публикация

Использованы существующий `/run/lock/superflight-domain-split.lock` и функции inventory/атомарного переключения из предыдущей штатной доставки. Новый immutable root: `/srv/superflight-review/releases/r4d-live-disco-01-v005-956d2e05`. В него добавлены только HTML-плеер, MP4 и обложка; в `/review/` и `/review/r4d/` добавлена карточка Live Disco из одной записи данных. Остальные 1846 browser-файлов сохранены побайтно вместе с владельцами/правами; защищённые конфигурации сохранены. Менялся только root существующего Review snippet, `nginx -t` и graceful reload; игровые/приватные сервисы не менялись.

Первое переключение получило ранний 404 и было автоматически откачено. Неизменный staged-пакет повторно включён после добавления короткого ожидания готовности нового nginx worker; все публичные проверки прошли. Первое неудачное состояние сохранено, результат им не подменяется.

Manifest SHA-256: `eb152c6a8c0a0f9de7c6dd64e20268e53756a0fd3f273e2029d98f85551c128a`. Snippet SHA-256: `3d0148e81effc784b441a7358e29cc10296548b97f9befd4d4cbfe2da826c30e`. Backup и guarded rollback: `/opt/superflight-studio/backups/review-live-disco-01-v005-20261208T130251Z/`. Локальные receipts: `K:\Agents\R4D\Live-Disco-01\delivery\`.

## Входы независимой проверки

CTO / `visual-qa-r4d-live-disco-01`: использовать exact v005 по ссылкам выше, commit `a97d0fc3`, `CANDIDATE.json` и полный проект в K. По карточке — два полных повтора, явные отвлекающие дефекты/стык, опубликованный MP4 и открытие проекта с локальной правкой/повторным экспортом. Штатную художественную приёмку Макса не объявлять агентским PASS.
