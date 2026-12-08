# MUSIC-PERFORMANCE-01 — Review v007

Статус: `PUBLISHED_REVIEW_PUBLIC_V007_PRELOAD_FAIL`.

v007 — новая immutable packaging-complete версия exact runtime `014b175ad6be90e13676d351ecb5b6085067d959`. Она добавила два пропущенных v006 PNG и build/server gate, который сравнивает exact 13-path runtime preload contract с public allowlist. Packaging и обычный Start исправлены; public QA всё равно дал FAIL по строгому total post-input network gate при реальной Review `Cache-Control: no-store`.

## Exact delivery

- Game: <https://superflight.space/review/r4d/music-performance-01/v007/>.
- Listener: <https://superflight.space/review/r4d/music-performance-01/v007/listen/>.
- Runtime subtree: `e8a8566b2cf9696a9568099e4f868ee7787d394b`.
- Public QA: `61184a8e591788c19d969b807cff2ab00053cd76`, `PUBLIC_V007_PRELOAD_FAIL`.
- Payload: 305 files / 35,541,872 bytes; tree `05aeee55612578f5af6361c6537f5b39c4966d0f92515fba9eb7daf826597e7f`.
- Identity: `57eb9750a4e1bf5735282e25a675588d2f4d0e7fefd3cee4d0edea707cd14a2a`.
- Tar: `11d9a60c7e802d06095f5095d09c8e2b693d6a1ba0137cfcd583777332fa743d`.
- Payload manifest: `648cd868ec2e21c822d6a657a3627445c1ccb79c4bba8ddf60f404c8c5f8a9b8`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v007`.
- Server manifest: `60a1676a30d4a57a795e753bb186681573c44e15a0013a29abca4120cfe26450`.
- Whole release tree: `8b5700d9b1ae0ce0c04772d87387852df2d704141038d245e0f92eaa8c284a15`.
- Backup: `/opt/superflight-studio/backups/review-music-performance-01-v007`.
- Published snippet: `698c3264d6d7398f224bb94cab30db7d3da562b6037c0f7dd3924a917e7bda4d`.

## Local and public result

Две deterministic локальные сборки совпали. Completeness gate подтвердил 13/13 exact paths. Локальный browser smoke из собранного payload получил оба ранее отсутствовавших PNG с HTTP 200, загрузил все 13 UI resources, открыл performance и дал console errors/warnings 0.

Independent public QA подтвердил:

- 305/305 exact resources/tree/identity;
- оба исправленных PNG имеют exact SHA/MIME и HTTP 200;
- 13/13 decode до `transport_start`, atlas 0;
- raw-touch Start, Пульт/Continue, PCM, 24/53/23 и representative states работают;
- audio fetch/decode после input: `0/0`;
- каталоги ведут на v007; v006/v005 сохранены как historical FAIL.

Оставшийся blocker воспроизводится 2/2: после baseline игровые CSS states делают семь новых UI-image GET; первый plaque input — три. Каждый получает новый HTTP 200 с `Cache-Control: no-store`. Значит prepared `Image` objects не предотвращают повторную сеть для CSS background URL при реальной Review policy.

Следующий Product gate должен использовать уже подготовленные bytes непосредственно (например, runtime blob/object URLs), а не полагаться на HTTP cache. Новая доставка — только следующий immutable versioned leaf после fresh UI/candidate QA. V007/v006/v005 не перезаписывать.

Current music остаётся выбранной Max; A/B не интегрированы. Проверка — desktop Chromium, не physical Android/headphones/DAC.
