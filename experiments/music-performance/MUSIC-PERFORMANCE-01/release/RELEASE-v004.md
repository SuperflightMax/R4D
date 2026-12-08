# MUSIC-PERFORMANCE-01 — Review v004

Статус: `PUBLISHED_REVIEW_PUBLIC_QA_PASS_WITH_LIMITATIONS`.

v004 — отдельная immutable recovery-версия rev3 composite: игра с неизменным control v002 sound находится в корне, а current/A/B Mountain King comparison — непосредственно в `listen/`. Музыкальный вариант не выбран. Предыдущая v003 не перезаписывалась: после public QA FAIL на iframe при действующем `X-Frame-Options: DENY` она была штатно откатана, а её immutable root и backup сохранены как audit evidence.

## Exact delivery

- Game: <https://superflight.space/review/r4d/music-performance-01/v004/>.
- Listener: <https://superflight.space/review/r4d/music-performance-01/v004/listen/>.
- Runtime candidate: `44e98524a6e1fb685378338b520bcc2792df0fa3`; subtree `9c6e6d64709c0c0d7530361f67f855a0c47b81a4`.
- Runtime checkout/archive SHA-256: `4a16f68e7ab79d83464a00defa16a7884871e84b57f13096acae2d515d280e0a` / `b6632ac5184dbb4f00f847e71dbb91566b7faba93db20af858dfed9c655f010f`.
- Audio: commit `a77090630eabaac52ff322906911543e8b0ed8f1`; package `r4d-music-mountain-king-rev3-comparison-01`; source manifest `fb380daa452c00fefeb2f0512baf31654bf8efa0e98c267920f56c3ef4fcdb78`.
- Public payload: 303 files / 35,416,004 bytes; tree `f36321d146cc7774662fd749b8f403df0409d9bccacdbb9f2031b96acf25cbf6`.
- Build identity: `6379b958ce601b099aa0f0837c479c9e62bf0bcbaf47840b77a5e924504443f7`.
- Deterministic tar: `d8d207949e659c5be495196e5a8c88877ef136e53ce6e65fab487e47c3c8e8dd`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v004`.
- Server root manifest: `7930b0c073e6064487485745cde8d4a85b6f072b569462ffc3421301fc9b139f`.
- Whole release tree: `58b9e50796aaaecbeec1373e142899e12a7ed715052f68abc905378438a665ef`.
- Switch: `2026-12-08T11:52:21.911880+00:00` UTC.

Exact per-file path/size/MIME/SHA-256 inventory is `PUBLIC-PAYLOAD-MANIFEST-v004.json`, SHA-256 `9682408fef75aa95789e38d25efef28fa4995b8fa92e0afef05c65a86786a239`. `PUBLICATION-v004.json` additionally pins the runtime entry files, all nine current/A/B reference MP3 hashes, all published UI PNG hashes, catalog mutations and public QA evidence.

## Allowlist and listener recovery

Payload построен по достижимости runtime и exact listener dependency graph. Опубликованы только runtime-файлы, используемые UI assets, права/credits/manifests, девять MP3 current/A/B и нужные comparison data/worklet files. QA, tests, source/render/output, WAV/OGG, node/dev payload, localhost/private references и недостижимые legacy assets не опубликованы.

`/listen/` не использует iframe. Адаптированный entry `9a27449a7ef064437e701d3ce6881abcf5e870aecf2ad2d75c1d9795bd808621` задаёт `<base href="./comparison/">`; оригинальный comparison entry сохранён byte-exact под `/listen/comparison/` с SHA-256 `b2caf340580f348a922e7c5d21328dfc0941a588e89c6a2dfc7d947708aba7d3`. Back-navigation остаётся относительной `../../`. Это устраняет публичный blocker v003, не ослабляя действующую frame-policy.

## Gates and public QA

- UI implementation review exact `42c2d63a004db105ff5bd1acb6768b4815954f94`: `PASS`.
- Local composite QA exact `550398a300576e85144c29c56f38b3b4724364c8`: `COMPOSITE_V004_LOCAL_PASS_WITH_LIMITATIONS`.
- Independent public QA exact `5d81952ec9ad41017fd5fd150966d97cd16aabb1`: `PUBLIC_V004_PASS_WITH_LIMITATIONS`; substantive public defects `0`.

Public QA cache-busted весь exact payload: 303/303 resources, 35,416,004 bytes, SHA-256/size/MIME совпали; private/local references `0`. Root → listener → root работает trusted clicks; listener имеет iframe count `0` при реальном `X-Frame-Options: DENY`. На `390×844` и `320×700` horizontal overflow отсутствует. Все три произведения загрузили `24/53/23` tiles. Trusted game input вызвал реальный Web Audio source start; четыре browser captures дали ненулевой PCM. Все девять current/A/B references получили HTTP 200, независимо декодировались и играли; A/B tap, pause/resume и AudioWorklet подтверждены. Вне намеренных 404/media probes page/console/request/response errors — `0`.

v001 и v002 остались доступны и byte-exact по build identities `b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e` и `12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02`. `/review/` и `/review/r4d/` показывают v004 как current, причём v002 сохранена в истории.

## Build and publication commands

Deterministic local preparation:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/release/prepare_public_payload_v004.py --repo . --out <fresh-output>
```

После передачи `public-payload.tar`, manifest и helper в fresh server temp directory:

```bash
sudo python3 publish_server_v004.py --payload-tar public-payload.tar --payload-manifest public-payload-manifest.json --preflight-only
sudo python3 publish_server_v004.py --payload-tar public-payload.tar --payload-manifest public-payload-manifest.json
```

Preflight подтвердил fresh v004 root/backup, pinned previous snippet/root/manifest/tree, неизменные v001/v002, exact catalog baselines, достаточный свободный объём, shared release lock, `nginx -t`, active nginx и protected hashes. Перед switch те же guards были повторены. Механизм Review: byte/metadata-preserving clone предыдущего immutable root, добавление только v004 leaf, guarded patch двух canonical catalog files, полный manifest, fresh backup, атомарная замена только root literal существующего Review snippet, `nginx -t`, graceful reload и anonymous HTTPS byte/MIME/catalog verification. Production containers, DNS, права, DB/sessions и чужие releases/routes не менялись.

## Rollback

Fresh evidence/rollback: `/opt/superflight-studio/backups/review-music-performance-01-v004`.

```bash
sudo python3 /opt/superflight-studio/backups/review-music-performance-01-v004/rollback.py
```

Guard требует live snippet hash `6553b083c0a7ecb0d2859cfa12226e404f377623c83932ac561aa745b8f1a828`, затем возвращает сохранённый snippet/root `/srv/superflight-review/releases/millionko-editor-catalog-01-r02-7a1c4ac0`, выполняет `nginx -t`, graceful reload и active check. Immutable release roots не удаляются. При более позднем Review switch rollback откажется переписывать live state.

После публикации дополнительная необязательная SSH readback-проверка была остановлена локальным клиентом из-за сообщения о сменившемся host key. Проверка не обходилась и `known_hosts` не менялся. Это не затрагивает уже полученные publisher receipts или независимый HTTPS QA, но перед будущей SSH-операцией, включая rollback, host key нужно сверить через доверенный канал.

## Limitations

Headed desktop Chromium с мобильными viewport не доказывает физический телефон, mobile background/foreground, проводные наушники, DAC latency или акустического слушателя. Технический PASS не выбирает current/A/B и не принимает музыкальный вкус: удовольствие и выбор остаются исключительно за Max.
