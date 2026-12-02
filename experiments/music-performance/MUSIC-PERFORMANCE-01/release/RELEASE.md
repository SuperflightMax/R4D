# MUSIC-PERFORMANCE-01 — Review v001

Статус: `PUBLISHED_EARLY_DEMO_PUBLIC_QA_PENDING`.

Прямой GO Max: `Sentinel_43ab88bfe0088191a83dce4cf022eecb`. Physical phone/wired gate явно не блокирует эту раннюю Review-публикацию. Это не полный rev1 PASS и не утверждение о музыкальном вкусе.

## Exact delivery

- URL: <https://superflight.space/review/r4d/music-performance-01/v001/>.
- Runtime candidate: `1c56e05157f1c743a2282fe5a3afe6effc6542ae`.
- QA checkout runtime tree: `53ad5dd8937c844d780b69ec04888e39fd31dbafd3eb4721c67e7c6ceda08803`.
- Public payload tree: `7919abe68897b93c4fd561f54315663132c0a5d61b8f82d5095dbfe82f5db662`.
- Public `build-identity.json`: `b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v001`.
- Root manifest: `884c753f6b0273eac11e416222703e2ede0f90cfc6c265612dbaf43a5e3d16f6`.
- Whole release tree: `613049380166d6acc8c6e3528459c65769f94363184c9981f1caf7a9a118db16`.
- Switch: `2026-12-02T23:51:41.026371+00:00` UTC.

Новый leaf содержит только allowlisted HTML/CSS/JS/JSON/MP3, `credits.json` и `build-identity.json`: 162 файла / 12,979,069 bytes. README, package tooling, tests, QA, source packages, WAV/OGG, music sources и workspace docs не опубликованы. Общие каталоги не менялись. Все 1060 прежних browser-файлов и их metadata сохранены; changed-existing = 0.

`core.autocrlf=true` объясняет две честно записанные identity: Git-archive LF tree `79f799b942db932f5afa552860096b41fb386f30a00cd4b870a30913754ca042` и уже проверенный independent-QA Windows checkout tree `53ad5d…`. Публичные runtime bytes взяты из clean checkout exact candidate и совпадают с QA identity; Git object inventory candidate и HEAD совпал по всем 170 runtime paths.

## Publication and checks

Использован существующий Review mechanism: nonblocking shared lock, factual full-tree inventory, независимый immutable root, protected hashes, root-only atomic snippet switch, `nginx -t`, graceful reload и active check. Production containers, portal, DB/sessions, auth, DNS, права, чужие routes/releases не менялись.

Выполненный внешний postcheck:

- index: 200, 5,396 bytes, SHA-256 `e69cf849fab1541fc3c10fbae243d7654368d398a5441ab9528a552c2918995b`, `text/html`;
- build identity: 200, 53,703 bytes, exact SHA-256 выше, `application/json`;
- credits: 200, 2,225 bytes, SHA-256 `545cd9ba18c4919c01c7fd12d750363badbf96517f9c4612d7348f38dc7721c9`, `application/json`;
- 161/161 declared resources совпали по HTTPS size/SHA-256/MIME;
- восемь запрещённых server paths и отдельные внешние README/package/test/WAV/OGG probes вернули 404;
- final URLs остались на HTTPS host `superflight.space`; localhost/private references — 0;
- live snippet `9cda20c185a0e590e373c6b3af25d022fcb505b2fd81e22449499ae2c4ea24e6`, nginx valid/active.

Два pre-publication switch-attempt были автоматически откачены тем же guard: сначала readback попал в старый graceful-reload worker, затем выявил 24 неэкранированных `#` в сгенерированной QA identity. Runtime candidate не менялся. Identity была resealed только заменой `#` на `%23`; доказательства до исправления сохранены в backup. Успешная публикация выполнена один раз на том же v001/root.

## Rollback

Fresh evidence/rollback: `/opt/superflight-studio/backups/review-music-performance-01-v001`.

Команда: `sudo python3 /opt/superflight-studio/backups/review-music-performance-01-v001/rollback.py`.

Guard сначала требует live snippet hash `9cda20c…`; затем атомарно возвращает сохранённый snippet/root `tail-evolution-rev2-b2a4da0`, выполняет `nginx -t`, graceful reload и active check. Releases не удаляются, DB/сессии не восстанавливаются. При позднейшем изменении snippet rollback отказывается его затирать.

## Next gate

Existing Technical QA должен получить exact URL от CTO/заказчика и независимо проверить public identity/resources/mobile load. Physical phone+wired path, реальный mobile background/foreground, доступная hardware-latency граница и вкус Max остаются pending. Подтверждённый public defect означает guarded rollback и решение CTO; published `v001` не исправляется на месте.
