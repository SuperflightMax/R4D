# MUSIC-PERFORMANCE-01 — Review v010

Статус: `PUBLISHED_REVIEW_LEAD_POSTCHECK_PASS_INDEPENDENT_PUBLIC_QA_PENDING`.

Прямой public GO Макса: `Sentinel_b3033fd2d9788191a8a1b4cf33000960`, «На Magic Piano, конечно, можно выложить, нужно». Опубликована одна новая immutable Review-версия exact rev6 candidate; v009 и прежние leaves не перезаписывались.

## Exact delivery

- URL: <https://superflight.space/review/r4d/music-performance-01/v010/>.
- Product: `85df24186a757120337520798ba2a65723ce6de4`; tree `a07f286fba47284fb7cc1f043736a4305cf34918`; runtime `f909a7bd5dfd8699ee1a05f913482b58e84917d2`.
- Independent candidate QA: `78207725b7377416518af53e7e551bde8c619d35`, `PASS`.
- Payload: 2,220 files / 337,922,372 bytes; tree `175b0e345b04bce693a762d7c1406edf56f05957a17a226ea78999652ff021be`.
- Payload manifest: `187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e`.
- Tar: `57c4e047d84b3711e2a6425f57cb6b3ba00f561f98bd3c1d199eb115e957c1c7`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v010`.
- Server manifest: `07343cfbde74cad518aa8375b8de5e048f2f66c474daae9f643e822aa0df0a80`.
- Whole release tree: `25f0dec10e68d6dbe90faf12874db63488c5959252d7f4703e07c700415bf8c5` (6,299 files / 1,052,698,833 bytes).
- Published snippet: `4a10c10acaa7ace171b00f564b7eec3346f1283cac1fa7c3faa25e0ce125da51`.

## Guarded publication

Publisher заново сверил shared lock, active v009 root, свободное место, protected configuration и отсутствие публичной v010. Exact tar был принят только после SHA-256. Первый switch автоматически вернулся на v009, когда внутренний postcheck ошибочно потребовал неизменности двух каталогов, которые штатно обновляются. После исправления validator’а сохранённый staged root прошёл отдельный `RESUME_PREFLIGHT_PASS`; финальный switch прошёл под тем же lock.

Для v010 добавлен один более специфичный nginx `location ^~ /review/r4d/music-performance-01/v010/`, копирующий действующие Review guards и добавляющий только `wav → audio/wav`. Общий `/review/` и другие MIME mappings не менялись. `sudo nginx -t`, reload и active check прошли; production containers, DNS, TLS, access/auth/firewall, shared cache policy и чужие routes не затронуты.

Full public gate подтвердил 2,220/2,220 ресурсов по SHA-256, size и MIME. Representative WAV: `144,764` bytes, `audio/wav`, SHA-256 `8328843a2b9b01724831d4b8e374ba2fb09cbde8405dfe6ea376e70dd95f08ab`. Девять уровней, default Shchedryk, required manifests и пять excluded/private paths (`404`) подтверждены; localhost/private-reference hits — `0`.

## Catalog, preservation and rollback

- `review/index.html`: `05f82a57f6b0452a1d5beb53b3a57c7973bb6d130c0de0ce938308e2c0a8707b`.
- `review/r4d/index.html`: `1bc38970a43c94ad50a221528c956570e1289a6485d2d4a8381087a0fda00ed2`.
- V009 server manifest остался `e5d215ac00357c3c0444e1108c4e8bc78c7530f2ef88be932bec49056509fd87`; public identity — `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`.
- Backup: `/opt/superflight-studio/backups/review-music-performance-01-v010`.
- Rollback: `sudo python3 /opt/superflight-studio/backups/review-music-performance-01-v010/rollback.py`.
- Rollback SHA-256: `2b58a3f49978b3fa6f0e79181bb5921f5883a7eb3d497d7f8ef7dca2a7cb2542`.

Rollback guarded: он требует exact live v010 snippet/root/manifest и откажется при более позднем Review switch. Он восстанавливает сохранённый v009 snippet, затем выполняет `nginx -t`, reload и active check; immutable roots не удаляются.

## Lead external HTTPS postcheck

- 320×700, fresh mobile Chromium context: Start достигнут двумя обычными touch-свайпами; raw trusted touch Start, moving plaque hit, hold→pointercancel release, Pause/Continue PASS. Browser graph `soloDry` peak `0.06844`; post-input requests `0`; console/page/request/HTTP errors `0`.
- Difficulty controls до Start фактически меняли linked 5→7 по всем осям и реальные метрики; unlink сохранил независимость осей. Девять selectable levels и default Shchedryk видимы.
- 390×844: Start завершил подготовку чуть позже 240-second boundary текущего Lead harness; assets были HTTP 200, console errors/warnings `0`. После появления performance raw trusted touch Pause/Continue, frozen beat/logical time и return to running PASS; 117 actions/attacks.

Это bounded browser/mobile emulation, не независимый public QA и не физический телефон. Не проверены проводные наушники, OS mixer/DAC latency, акустический выход и human two-thumb 10/10/10. Музыкальный вкус остаётся решением Макса. Независимый внешний HTTPS QA exact URL — следующий шаг; повторная публикация v010 запрещена.
