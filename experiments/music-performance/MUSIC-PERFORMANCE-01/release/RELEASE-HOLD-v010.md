# MUSIC-PERFORMANCE-01 rev6 — v010 publication HOLD (историческая подготовка)

Этот HOLD снят узким route-scoped MIME-разрешением в продолжение прямого public GO Макса `Sentinel_b3033fd2d9788191a8a1b4cf33000960`. Фактическая immutable публикация и текущие identities зафиксированы в `RELEASE-v010.md` и `PUBLICATION-v010.json`; ниже сохранён pre-publication audit trail.

Статус: `MAX_PUBLICATION_GO_RECEIVED / BLOCKED_BEFORE_SERVER_MUTATION_MIME`.

27 декабря 2026 в 19:44 Kyiv Max прямо разрешил одну открытую публикацию exact v010: `Sentinel_b3033fd2d9788191a8a1b4cf33000960`, «На Magic Piano, конечно, можно выложить, нужно». Permission gate HOLD снят, однако fresh preflight обнаружил новый технический blocker до server transfer.

## Fresh release preflight после Max GO

- Duplicate gate: v010 URL HTTP `404`; v010 leaf/root/backup отсутствуют; upload/transfer `0 bytes`, catalog mutation и switch не выполнялись.
- Active root всё ещё `/srv/superflight-review/releases/music-performance-01-v009`; snippet `c97d0ea63294510b750581200fcb393dd5da9393f32417c5b7bc6017b65ba3d6`; manifest `e5d215ac00357c3c0444e1108c4e8bc78c7530f2ef88be932bec49056509fd87`; v009 identity `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`.
- Lock свободна, nginx active/config PASS, server free space `58,591,485,952` bytes.
- Exact prepared package повторно совпал: manifest `187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e`, tar `57c4e047d84b3711e2a6425f57cb6b3ba00f561f98bd3c1d199eb115e957c1c7`, tree `175b0e345b04bce693a762d7c1406edf56f05957a17a226ea78999652ff021be`.

**Blocker:** public allowlist содержит `1,349` exact runtime WAV (`243,665,572` bytes) с обязательным MIME `audio/wav`. Effective `nginx -T` не содержит mapping для `.wav`; единственная строка с `wav` — `application/x-shockwave-flash swf`. В active Review root опубликованных WAV нет, поэтому существующего route-specific override также нет. При неизменной конфигурации эти assets будут отданы как `application/octet-stream`, и exact MIME/hash public gate в `publish_server_v010.py` закономерно остановится после switch.

Release не ослабляет этот gate и не меняет продукт самовольно. Возможные unblock-пути требуют нового точного решения/authority: (1) разрешить минимальный Review MIME mapping `.wav → audio/wav`; (2) новый перекодированный/переименованный payload с новым Product/QA cycle; либо (3) явно принять `application/octet-stream` и выпустить новый manifest/QA gate. Текущее поручение запрещает server config changes, transcoding/rebuild и substantive drift, поэтому публикация остановлена до мутации.

Исторический permission HOLD `PIANO-REV6-PUBLICATION-HOLD-1647-URGENT-ONCE` был получен до server transfer, leaf creation, catalog mutation или Review switch и соблюдён. Теперь он снят Sentinel Max выше; текущая остановка вызвана только новым MIME blocker.

## Exact candidate и локальная подготовка

- Product: `85df24186a757120337520798ba2a65723ce6de4`; tree `a07f286fba47284fb7cc1f043736a4305cf34918`; runtime subtree `f909a7bd5dfd8699ee1a05f913482b58e84917d2`.
- Independent QA: commit `78207725b7377416518af53e7e551bde8c619d35`, verdict `PASS`, report `qa/rev6/REPORT-CANDIDATE-85DF2418.md`.
- Immutable source staging preserved unchanged: `K:\Agents\R4D\Music-Performance-01\Review\rev6-difficulty\candidate-85df2418\`.
- Source collection `17bf2fdcd01b6e039629fec66a9ece60143cbf7ff1b572808de1b6d45f14f60c`; validation `76d9b0b552911c63705431153cc1d108f819efa397449ba8acf22762f8769773`; risk slice `f73634e4ca270da25145111a82eea31ce03f69e1b5da448c994022a552e8c8b2`; allowlist `a3991219464f22dccbc8693c812e044b866f0980984cdd0642289fd1247b7428`.
- Source payload manifest `2b8030fdc8f4c3e3b88ebe14b8f22c25015415c5c6ad74252e403a437fba0e77`; source staged tree `11177889f3652fcae6c4473341f317e8dc65b86e105f77370f6e28b11795f456`.
- Canonical local selective release payload retained at `K:\Agents\R4D\Music-Performance-01\Review\rev6-difficulty\release-v010-85df2418-r2\`: `2,220` files / `337,922,372` bytes; public tree `175b0e345b04bce693a762d7c1406edf56f05957a17a226ea78999652ff021be`; deterministic tar `57c4e047d84b3711e2a6425f57cb6b3ba00f561f98bd3c1d199eb115e957c1c7`; manifest `187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e`.
- `rev6-qa-export.json`, SHA-256 `2d2dac7fd14e0ff54f2cc2e03a3019712bb77150fcd8fbabc90fe80d18053517`, явно исключён из public payload; runtime на него не ссылается. Build/staged manifests и QA evidence не входят в leaf. Девять level manifests и required runtime/audio/credits/notices сохранены побайтно.
- Предыдущий локальный каталог `release-v010-85df2418` — superseded precheck output с неверным HTTP MIME metadata для JS/PNG; он никогда не передавался на сервер и не является release input.

Подготовлены, но не запускались на сервере:

- `prepare_public_payload_v010.py` — exact-byte selection, forbidden/private boundary, MIME и deterministic packaging;
- `publish_server_v010.py` — guarded shared-lock publisher, fresh active-root clone, v009 preservation, exact catalog delta, immutable root и rollback.

## Фактический публичный/server snapshot после HOLD

- `https://superflight.space/review/r4d/music-performance-01/v010/` — HTTP `404`.
- v010 leaf, release root `/srv/superflight-review/releases/music-performance-01-v010` и backup `/opt/superflight-studio/backups/review-music-performance-01-v010` отсутствуют.
- Active Review root: `/srv/superflight-review/releases/music-performance-01-v009`.
- Live snippet SHA-256: `c97d0ea63294510b750581200fcb393dd5da9393f32417c5b7bc6017b65ba3d6`.
- Active manifest SHA-256: `e5d215ac00357c3c0444e1108c4e8bc78c7530f2ef88be932bec49056509fd87`.
- V009 build identity SHA-256: `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`.
- Canonical catalogs unchanged: `review/index.html` `8d72ce96e16a9e222d7ed33d6bc3b2896ca942bac71e8c5a9cc16d5b81b12a3f`; `review/r4d/index.html` `26ed4abe1d9d360b376ed9bd9db735c72ab1a5e2c5c4c80a5a5f5d635f3d98db`.
- Nginx active. Server upload/transfer: none. Switch: none. Rollback не требовался.

## Permission gate

Прочитанные exact card rev6 `c6f9bc0f006efb2260196a164cd6c7cb75fee6c2` и product brief `2ee3dccc61075a0c1639ccd25ced227d60094974` задают реализацию и будущую выдачу через Review, но не содержат отдельного актуального Sentinel/ссылки с прямой формулировкой Max, разрешающей открытую публикацию этого exact rev6 candidate. Формулировка карточки «Выдача Максу: прямая ссылка … штатным Review-маршрутом» по приоритетному уточнению не заменяет такой permission gate.

Следующий допустимый release-шаг — только после прямого актуального разрешения Max именно на открытую выкладку: заново проверить SHA кандидата/QA/local payload, свежий active root/lock/free space/v010 absence, затем выполнить один guarded transfer/preflight/switch и independent public QA. Этот snapshot нельзя использовать вместо свежего preflight.

Физический телефон, проводные наушники, акустический тракт и human two-thumb `10/10/10` остаются OPEN; технический candidate PASS их не подтверждает.
