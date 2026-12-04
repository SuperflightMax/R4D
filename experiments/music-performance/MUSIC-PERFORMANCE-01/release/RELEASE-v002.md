# MUSIC-PERFORMANCE-01 — Review v002

Статус: `PUBLISHED_REVIEW_PUBLIC_QA_PENDING`.

Действующий exact release-order: `MUSIC-REV2-REVIEW-RELEASE-1DD0681-ONCE`. Product review — `READY_FOR_INDEPENDENT_QA_AND_REVIEW_RELEASE`; independent Technical QA commit `1831ff2ad36e566652f5c4aa0907716df52678ca`, parent ровно candidate, verdict `PASS_WITH_LIMITATIONS`, substantive defects `0`. По прямому порядку Max отсутствие физического телефона и проводных наушников не блокирует обычную Review-публикацию.

## Exact delivery

- URL: <https://superflight.space/review/r4d/music-performance-01/v002/>.
- Runtime candidate: `1dd0681a3ce406f97a57c838b6e34da85917ffc2`; Git tree `bf7f4f9d5fcc2defbff3a2ab564c8740813a6d2a`.
- Candidate checkout runtime tree: `ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27`.
- Candidate Git-archive runtime tree: `d7d997920d90622832a30dbdaed4b3d298ad94336b2c241b97a7a742c7adbbd0`.
- Public payload: 245 files / 24,744,277 bytes; tree `79190ab2b4ba95cc7805b1a6e4b8c9d8a4fefe71715789bc42039dd994392096`.
- Public build identity: `12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v002`.
- Root manifest: `f65fd1f773129b6a4d58837882de92d4f7b968beec40fafa4a9998bacad07ad1`.
- Whole release tree: `61cd6c680ceebaf569fe0dfd2b2415576ba86d8a807573b3254c154f91489ea4`.
- Switch: `2026-12-04T01:33:44.299064+00:00` UTC.

Exact per-file `path / bytes / SHA-256` inventory is `PUBLIC-PAYLOAD-MANIFEST-v002.json`, identical to the server backup copy with SHA-256 `730b88415e39ac8a379b660d96eb4c2d3b3186fcfa854636c6e5cba3850748cf`. MIME was verified per suffix: HTML `text/html`, CSS `text/css`, JS `application/javascript`, JSON `application/json`, MP3 `audio/mpeg`, PNG `image/png`.

## Allowlist

Payload строился по достижимости, а не копированием всего dev runtime:

- entry/module/CSS graph;
- ровно три rev2 package manifests и все их pinned `runtimeFiles`;
- только реально используемые CSS UI PNG;
- generated `credits.json` и `build-identity.json`.

Разбиение exact inventory: runtime/metadata — 19 files / 241,135 bytes / tree `b40f1bdf1825f4a9edd18517f35075b485ad02ea4ac6a996dd9f1574ffcc7548`; audio — 215 files / 21,739,496 bytes / tree `43d8bcc556ab51b8ae6b9f98d9aa12215360f2c646dd5c490c757e501ef7a026`; UI — 11 files / 2,763,646 bytes / tree `342f4ed857268fadafd76fe604eb407bc6fb49cf51c26f6632e32d49839e3bf5`.

QA, tests, package tooling, source/render/output, WAV/OGG, workspace docs, legacy rev1 audio packages, UI atlas и неиспользуемые sprites не опубликованы. Общий Review tree сохранил 1,237 прежних файлов; добавлено 245, changed-existing `0`. Immutable v001 leaf повторно подтверждён tree `7919abe68897b93c4fd561f54315663132c0a5d61b8f82d5095dbfe82f5db662` и остался доступен.

## Commands and preflight

Локальная подготовка:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/release/prepare_public_payload_v002.py --repo . --out <fresh-temp-output>
```

После передачи `public-payload.tar`, manifest и server helper в fresh `/tmp`:

```bash
sudo python3 publish_server_v002.py --payload-tar public-payload.tar --payload-manifest public-payload-manifest.json --preflight-only
sudo python3 publish_server_v002.py --payload-tar public-payload.tar --payload-manifest public-payload-manifest.json
```

Preflight подтвердил отсутствие URL/root/backup v002, noninteractive existing access, свободные `24,696,119,296` bytes при требовании `802,454,048`, `nginx -t`, active nginx, current root/manifest/protected hashes, неизменный v001 leaf и свободную shared release lock. Перед switch helper повторил guards.

Обычный Review mechanism: clone текущего immutable root с сохранением bytes/metadata, добавить только новый leaf, записать полный manifest, создать fresh backup, атомарно заменить только root literal существующего Review snippet, выполнить `nginx -t`, graceful reload, active check и HTTPS exact-resource check. Production containers, DNS, права, portal, DB/sessions, чужие routes/releases не менялись.

## Postchecks

- 244/244 declared resources совпали по HTTPS SHA-256/size/MIME; identity — отдельный 200.
- 12 запрещённых путей вернули 404; localhost/private references — 0.
- Cache-busted public identity сообщает exact candidate `1dd0681…`, runtime tree `ce78e31…` и ровно три rev2 packages.
- Public browser подготовил все три произведения на `390×844` и `320×700`: `24/53/23` tiles, playfield равен viewport width, horizontal overflow отсутствует, console errors `0`.
- Entry point: 200, 6,306 bytes, SHA-256 `eefd3a5345783d9df2ba331a4907f313ba85a9937143e328a9539dda292c0e06`, `text/html`.
- v001 entry point после switch: 200; nginx valid/active; live snippet `a0e150a0540cedaea7c47c6f435c895b241759b90000abaf3fed023eaa55ea63`.

## Rollback

Fresh evidence/rollback: `/opt/superflight-studio/backups/review-music-performance-01-v002`.

Команда:

```bash
sudo python3 /opt/superflight-studio/backups/review-music-performance-01-v002/rollback.py
```

Guard требует live snippet hash `a0e150a0…`, затем атомарно возвращает сохранённый snippet/root `/srv/superflight-review/releases/ho-tp-03-rev2-wall-v002-20946704`, выполняет `nginx -t`, graceful reload и active check. Releases не удаляются, DB/сессии не восстанавливаются; позднейший Review switch заставит rollback отказаться от перезаписи.

## Pending

Existing Technical QA отдельно получает exact public URL и проверяет public identity/resources/mobile load. Физический телефон с проводными наушниками, независимый слушатель, реальный mobile background/foreground, аппаратная latency-граница и музыкальный вкус/желание повторить остаются непроверенными. Последнее оценивает только Max.
