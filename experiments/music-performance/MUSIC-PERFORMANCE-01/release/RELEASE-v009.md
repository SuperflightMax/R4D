# MUSIC-PERFORMANCE-01 — Review v009

Статус: `PUBLISHED_REVIEW_PUBLIC_QA_PENDING`.

V009 — отдельная immutable Review-версия exact staged r9. Она добавляет шесть полных Astra-уровней к трём контрольным произведениям. Публичные audio bytes ограничены разрешёнными runtime derivatives; source ZIP/FLAC/WAV/stems/source locks/banks/private metadata не опубликованы.

## Exact delivery

- URL: <https://superflight.space/review/r4d/music-performance-01/v009/>.
- Product: `2cfdf335889b07c7814dffc3e98f1f91025d9929`; tree `014619ce3353929250df914a137492b34c146a5f`; runtime `51db4716924e9acd316dc2eea348d7037d729a85`.
- Audio: `73d7a322b0453e677caae08586ccd33995e912b0`; allowlist `19859654bee6fdc29034d8d3869a3577b0105c73a1911bc2842d7ba1d3857504`.
- Candidate QA: `9d3a3cff0f5503f292a5e1fcc7244cbd294d0de4`, `STAGED_V009_R9_PASS_WITH_LIMITATIONS`.
- Payload: 861 files / 89,982,311 bytes; tree `64a3ef01aca22c2eefb10d939de74ad26de5221c557fe3e99afd50665f68149a`.
- Payload manifest: `738720e573d03712c8acf08be3d0800660eb67a1cc371baba56b45ca99dd2684`.
- Tar: `c5a2ec264bd22d9b26b1a4d9142545fc4bcb2462ff34af24ae71276974df5a63`.
- Build identity: `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v009`.
- Server manifest: `e5d215ac00357c3c0444e1108c4e8bc78c7530f2ef88be932bec49056509fd87`.
- Whole release tree: `acaf5f8e8ab6304feb5e62091c85fa1ea1cafeead2f865074ab98ab9605e1ccd`.
- Published snippet: `c97d0ea63294510b750581200fcb393dd5da9393f32417c5b7bc6017b65ba3d6`.

## Guarded release

Под shared Review lock publisher повторно прочитал active root `/srv/superflight-review/releases/millionko-aztec-living-astronomical-temple-v02-exact-d43f0376-20261211`, проверил его manifest/tree/protected hashes, отсутствие v009 и запас места. Новый root побайтно сохранил inherited content, добавил только exact v009 leaf и изменил только две canonical Music-карточки каталога. V008 identity `ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4` и остальные прежние leaves сохранены.

После root-only switch прошли `nginx -t`, reload/active check и HTTPS-проверка 861/861 ресурсов по SHA-256, size и MIME. Дополнительно подтверждены девять произведений, default Shchedryk, все шесть public Astra manifests, representative `audio/mpeg`, оба catalog hash и отсутствие private/local references.

## Catalog and rollback

- `review/index.html`: `8d72ce96e16a9e222d7ed33d6bc3b2896ca942bac71e8c5a9cc16d5b81b12a3f`.
- `review/r4d/index.html`: `26ed4abe1d9d360b376ed9bd9db735c72ab1a5e2c5c4c80a5a5f5d635f3d98db`.
- Backup: `/opt/superflight-studio/backups/review-music-performance-01-v009`.
- Rollback: `sudo python3 /opt/superflight-studio/backups/review-music-performance-01-v009/rollback.py`.
- Rollback SHA-256: `add694085c469234c136a492208843920936a0461ef4063df0c83352a9ec0286`.

Rollback guarded: он требует live snippet hash v009 и exact v009 server manifest, затем возвращает сохранённый предыдущий snippet/root, выполняет `nginx -t`, reload и active check. При более позднем Review switch он откажется вмешиваться. Immutable roots не удаляются.

Production containers, DNS, access/known_hosts, shared cache policy и чужие routes/releases не менялись. Независимый внешний HTTPS QA ещё pending. Физический телефон, проводные наушники, OS mixer/DAC latency и музыкальный вкус агентами не принимались.
