# MUSIC-PERFORMANCE-01 — Review v005

Статус: `PUBLISHED_REVIEW_PUBLIC_ANDROID_TOUCH_FAIL_HOLD`.

v005 опубликована один раз как отдельная immutable Android-accessibility версия. Она сохраняет выбранную Max музыку current, не интегрирует A/B в игру и исправляет достижимость Start и touch-through Пульта. Exact deployment и основной touch/audio flow прошли, но независимый cold public QA обнаружил три ленивых UI PNG-запроса после первого plaque touch. Поэтому полный release gate не пройден. По прямому распоряжению v005 не откатывается автоматически и не перепубликовывается; она остаётся активным immutable failed candidate до нового Product preload candidate.

## Exact delivery

- Game: <https://superflight.space/review/r4d/music-performance-01/v005/>.
- Historical listener: <https://superflight.space/review/r4d/music-performance-01/v005/listen/>.
- Runtime candidate: `09ddae6dd6a5a5a57dc4dd012a2042df194f8d97`; subtree `819c3d91b60226bd3c53e7b02434514a3fa2979e`.
- Candidate QA: `6793b52d89c6a2822ab382baa2f9167986b7f123`, `ANDROID_TOUCH_CANDIDATE_PASS_WITH_LIMITATIONS`.
- Public QA: `c4bd1a0c7913f7f1867db9d0ad4d3486c0226ee4`, `PUBLIC_ANDROID_TOUCH_FAIL`.
- Public payload: 303 files / 35,416,824 bytes; tree `a49a49c772e2a1bcc244760a6da375c766456ac6d038c2585da927541e6ff865`.
- Build identity: `38d9c9e852a9c60e8f55ce5de5e1d55232d0942b5c6c093e77aafdb2f63f1426`.
- Deterministic tar: `43bfca09966378175dede817989a12d3424e1729976bf6adb68dc6918eee5bd7`.
- Payload manifest: `387a72a33fae335a276037f89d4513241e697ceb94d4dc9b6127855577d3635c`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v005`.
- Server release manifest: `17cbaf69494198c5f1110cd11b974f4231c22938b495913312bf0c09bf324681`.
- Whole release tree: `9563a42eae676d9eaa6198eebf40b918e4ee991958f7d52dbd94a40d14997a51`.
- Published snippet: `8376bcbeef5a44ae2422a7f389355ace0292ba540d58548f6d68bcf80349e832`.
- Switch: `2026-12-08T14:27:12.786592+00:00` UTC.

`PUBLIC-PAYLOAD-MANIFEST-v005.json` содержит exact path/size/MIME/SHA-256 allowlist. `PUBLICATION-v005.json` дополнительно фиксирует runtime/audio identities, catalog mutations, rollback и независимый public failure.

## Guarded publication

Доверенный route — существующий SSH alias `vps1-direct`, который разрешается в `193.181.212.108` и использует уже закреплённый host key. Stale `92.113.148.255` не использовался; `known_hosts` не менялся и host-key checking не обходился.

Preflight сверил active root `/srv/superflight-review/releases/review-index-editor-catalog-r03-once-20261208`, его manifest/tree, snippet, текущие Music-card bytes, v001/v002/v004 identities, protected hashes, shared lock, `nginx -t`, active nginx, отсутствие v005 root/backup и свободный объём. Публикация побайтно клонировала этот active root, добавила только v005 leaf, изменила только две Music-карточки каталога, создала manifest/backup/rollback и атомарно заменила только Review root literal. Production containers, DNS, права, DB/sessions, host keys и чужие releases/routes не менялись.

Server publisher затем анонимно проверил 303/303 resources по SHA-256/size/MIME, 9 запрещённых путей как 404, HTTPS, каталоги и сохранённые v001/v002/v004.

## Independent public QA

На `360×640` и `320×568` raw touch прошёл:

- Start достижим одним/двумя естественными swipe и запускается одним tap;
- Пульт остаётся на паузе, logical/beat/tile state не меняется за 500 ms;
- отдельный Continue возвращает ту же сессию без reset/catch-up;
- три произведения дают 24/53/23 actions;
- trusted plaque input даёт ненулевой browser PCM;
- audio fetch/decode после input: `0/0`;
- console/page/HTTP errors: `0`;
- каталоги ведут на v005; v004/v002 identity неизменны.

Блокер воспроизведён в 2/2 cold cache-busted contexts. После первого plaque touch начинаются три UI-запроса:

```text
assets/ui/rev2/sprites/short-down.png
assets/ui/rev2/sprites/contact-left.png
assets/ui/rev2/sprites/short-miss.png
```

Это не audio resources и звук не ждал их, но назначенный total post-input network gate требует `0`; фактически `3`. Поэтому verdict — `PUBLIC_ANDROID_TOUCH_FAIL`.

## Build and publication commands

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/release/prepare_public_payload_v005.py --repo . --out <fresh-output>
```

```bash
sudo python3 publish_server_v005.py --payload-tar public-payload.tar --payload-manifest PUBLIC-PAYLOAD-MANIFEST.json --preflight-only
sudo python3 publish_server_v005.py --payload-tar public-payload.tar --payload-manifest PUBLIC-PAYLOAD-MANIFEST.json
```

## Rollback and HOLD

Backup: `/opt/superflight-studio/backups/review-music-performance-01-v005`.

```bash
sudo python3 /opt/superflight-studio/backups/review-music-performance-01-v005/rollback.py
```

Rollback guarded: он требует live snippet hash `8376bcbeef5a44ae2422a7f389355ace0292ba540d58548f6d68bcf80349e832` и возвращает exact previous root `/srv/superflight-review/releases/review-index-editor-catalog-r03-once-20261208`. Но прямое текущее распоряжение — **не выполнять automatic rollback**: v005 остаётся immutable active failed candidate.

Release HOLD до нового узкого Product candidate, который гарантирует доступность трёх state sprites до первого gameplay input. После fresh UI/candidate QA следующая публикация получает новый immutable versioned leaf; v005/v004/v002, current music и чужой catalog content не перезаписываются.

## Limitations

Проверка выполнена в desktop Chromium с Android/touch emulation. Она не доказывает физический Android, mobile OS background/foreground, проводные наушники, hardware DAC latency или акустического слушателя. A/B остаются только историческим listener material и не интегрированы в игру.
