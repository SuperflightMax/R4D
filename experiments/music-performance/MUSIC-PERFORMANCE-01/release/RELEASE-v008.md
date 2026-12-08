# MUSIC-PERFORMANCE-01 — Review v008

Статус: `PUBLISHED_REVIEW_PUBLIC_V008_NOSTORE_PASS_WITH_LIMITATIONS`.

v008 — новая immutable версия exact runtime `ac9f079a3feabc39a09d5b5bdb02b54d55a32aab`. Она сохраняет полный 13-path preload contract, но переводит CSS-состояния на уже подготовленные bytes: 12 `data:image/png` и один master `blob:` устанавливаются до transport. Shared Review `Cache-Control: no-store` не менялся.

## Exact delivery

- Game: <https://superflight.space/review/r4d/music-performance-01/v008/>.
- Historical listener: <https://superflight.space/review/r4d/music-performance-01/v008/listen/>.
- Runtime subtree: `6aab085a3ac31b04beeb60297d5c8d07e8af232f`.
- Candidate QA: `ba514c7029f0a9af9a552d7d23de0be7e4934916`, `ANDROID_NOSTORE_CANDIDATE_PASS_WITH_LIMITATIONS`.
- Public QA: `d1d42518891db176d5ca14f28769920d8dee9175`, `PUBLIC_V008_NOSTORE_PASS_WITH_LIMITATIONS`.
- Payload: 305 files / 35,543,417 bytes; tree `b3481df87a399feada65b583c4ba97006943b6c969a3549a6f4ca1b3f189070f`.
- Identity: 113,695 bytes; SHA-256 `ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4`.
- Tar: `9fb0ca90cd45d4a8fd315bcaffa11ea94ab012f743a7aa513e497200bfda16d5`.
- Payload manifest: `d85263b6ab468aa666e19346ed9af40533d212009f787f19572acf1336d59a23`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v008`.
- Server manifest: `3b08fac77d20565869a1849ea61c2a1988005ec3013f7d1fd1a608587d0057d8`.
- Whole release tree: `1fb2eca495f826732b33d9492bcc35bf6b8f8a01c1f02d56134aaf452088eb88`.
- Backup: `/opt/superflight-studio/backups/review-music-performance-01-v008`.
- Guarded rollback: `sudo python3 /opt/superflight-studio/backups/review-music-performance-01-v008/rollback.py`.
- Published snippet: `003e6e031f625fe4b396d00a125ef4662c3c595600865d18236abffe6113079d`.

## Gates and result

Две deterministic сборки совпали по tar/manifest/tree/identity. Local no-store smoke из собранного public payload прошёл на `360×640` и `320×568`: 36/36 assertions, 13 prepared sources, post-input requests/HTTP/fetch-decode `0/0/0`, 24/53/23 и ненулевой PCM.

Guarded server preflight сверил exact active v007 root, snippet, manifest, tree, каталоги, protected files, место и отсутствие v008 root/backup. Publisher клонировал весь active root, добавил только v008 leaf и изменил только две Music-карточки. V001/v002/v004/v005/v006/v007, чужой catalog content и production infrastructure сохранены. Publisher проверил 305/305 HTTPS bytes/MIME/SHA и девять excluded 404.

Independent public QA в двух новых cold/cache-busted Android/touch Chromium contexts подтвердил:

- 305/305 exact public resources, payload tree и identity;
- 37/37 assertions на каждом viewport;
- 13/13 PNG до transport, 12 data + один master blob, atlas 0;
- после gameplay baseline requests любого scheme / HTTP / fetch-decode: `0 / 0 / 0`;
- raw-touch Start, Пульт/Continue, pause freeze, stop/restart, representative states, ненулевой PCM;
- все три произведения: 24/53/23 actions и tiles;
- каталоги ведут на v008, а identities v001/v002/v004/v005/v006/v007 неизменны.

Один внутренний Chromium `blob:` image event до transport наблюдался в каждом cold context; это не HTTP и после baseline не повторялось. Проверка выполнена в desktop Chromium touch emulation, не на физическом Android. Проводные наушники, hardware DAC latency и музыкальный вкус агентами не проверялись. Current music остаётся выбранной Max; A/B в игру не интегрированы.
