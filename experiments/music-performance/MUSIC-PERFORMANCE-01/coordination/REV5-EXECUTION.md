# MUSIC-PERFORMANCE-01 rev5 — execution gate

Рабочая координация Lead по exact card/handoff `d482da3d2231d2e5290461fda63c54274d04535f` (rev5, GO Max). Это не второй канон требований: при расхождении действует карточка `orders/music-performance/MUSIC-PERFORMANCE-01.md` этого commit.

## 1. Полученные входы и исходное состояние

- База реализации и публикации: branch `codex/r4d-music-performance-01`, исходный HEAD/origin `164574bb1c2dae02e4db232bcc189e2a321c7de9`; принятая Review v008 и прежние immutable leaves не изменяются.
- `Astra-Sessions.zip`: `64,018,937` bytes, SHA-256 `7728011bc57aaf74dbf16b51f8c560017257c2abf0234e7388622879f265822b` — фактически проверен на K:.
- `Guitar-Sessions.zip`: `36,102,150` bytes, SHA-256 `4bb117426cab3c827dee428f038085b1d95ec9ab1eb163088bd72d3e5d49477c` — фактически проверен на K:.
- Внутри архивов фактически найдены выбранные FLAC/MIDI/JSON-пары для Shchedryk Industrial, Jingle Western/surf, Mozart Power, Mozart Orchestra 01, Jingle Swing 03 и Polka 05. В Git не переносятся ZIP, закрытые банки/модели, приватные ссылки или невыбранные записи.
- Старые три уровня сохраняются как контроль; сдаваемый каталог содержит девять уровней, первый вход — Shchedryk Industrial.
- Принятые rev5 входы на текущем integration baseline: Product contracts `70d32854744188d687ab740b3497f9af4c3428d6`, UI handoff `d8fdc3ad2e5c191a7ceacd222651a7e8c6f7295e`, QA preflight harness `b7978c8be51534c2d6d299764726765f4b841041`, Music inventory/Shchedryk risk gate `12241c2e49416b0e9bd5591345baf8dafce73bd7`.
- Full-six Music handoff получен exact commit `2378350b5c41ebfcea158015f5b34dec1805379a`: private collection `music-rev5-astra-full-six-v001`, aggregate manifest SHA-256 `dadc3c72eec8245106b66b4e718233b261453ed573458f6a2d806e653fa49311`, validation SHA-256 `00ffd87f3d61d3015fcfb882a9ee38aa824261c940ea3de6772b885100fff336`. Проверено `534/534` PCM24 WAV, полные окончания и structural anchors; audio bytes остаются только на K: и не входят в Git/webroot.
- Первый full-six Product candidate `a2fdf4796d14dd51753e3c300293acb36863bbf4` независимо воспроизвёл дефект: быстрый Restart сбрасывал package BPM (Shchedryk `130→108`, Jingle Western `146→122`). Он зафиксирован как known-failing pre-fix и не является релизным кандидатом.
- Superseding Product candidate: commit `2095f8fbbab9189228c7ec774fa4946abf0a027f`, tree `15d332feb81680f180f37d8b5e4610995f57b99e`, runtime subtree `0c6ca8c878e688112b8fdc5ff77a89fcb283ee6c`; изменены только `runtime/src/app.js` и regression test. Product checks `58/58`, `check`, `integration-check`, `private-astra-check` — PASS.
- Независимый exact gate завершён verdict `PRIVATE_FULL_SIX_LOCAL_PASS_WITH_LIMITATIONS`, QA commit `730247df0c6e4d60619fcad1757331c17aaaa2c7`. Restart-дефект закрыт на `2095f8…`; все шесть полных пакетов прошли `23/23` browser assertions каждый, trusted PCM, slow/default/fast, complete tails, miss/hands-off, hold/release, A→B→A/reload, manual step и регрессию старых `24/53/23` уровней.
- Исходная проверка Music `RIGHTS.md` верно установила отсутствие лицензии внутри exact ZIP. Позднее Max дал отдельное письменное подтверждение открытой Review-публикации: `Sentinel_1eca83e9bd7c8191a633985dab7412d1` в ответ на `Sentinel_a7c2f20173508191b7a8b3308a7b1836`, публичный GO `Sentinel_ae4c1dfbe8e0819195b0c6fc030e28e0`. Разрешение ограничено exact шестью Astra masters и их runtime-производными; source ZIP/FLAC/stems/source locks/banks, приватные ссылки и иные материалы не разрешены. Дополнительных credit-условий не сообщено: сохраняются только уже известные обязательные notices, новые не изобретаются.

## 2. Владельцы и write scopes

| Владелец | Единственный write scope | Фактический rev5 ACK/старт |
| --- | --- | --- |
| Music/Audio Builder | `music/rev5/astra/`; крупные/приватные рабочие данные только `K:\Agents\R4D\Music-Performance-01\music\rev5\astra\` | Existing thread `01a237bd-c369-7c60-8bf7-9216443adbc6`: exact card/handoff прочитаны, оба ZIP проверены; начаты source-lock и Shchedryk risk gate без runtime-write |
| Product Builder | только `runtime/` | Existing thread `01a237bd-c36b-7630-886b-0492186a4d11`: начаты nine-package/storage/native-tempo contracts; незвучащие новые IDs не выставляются как playable до Music handoff |
| UI Designer | только `design/rev5/` | Existing thread `01a237bd-c369-7e23-b182-5ab6d8cbd8dc`: начат конкретный nine-level/pult handoff с различимыми Mozart/Jingle и фактами/конфликтами раскладки; runtime не меняется |
| Technical QA | только `qa/rev5/`; читает candidate, не исправляет | Existing thread `01a237bd-c369-7942-9f8d-e6ba0069b55e`: начат независимый harness/preflight/manual/public contract без выдачи PASS отсутствующему candidate |
| Lead | `coordination/`; `release/` только после exact candidate и независимого gate | Этот документ; серверных и release-изменений сейчас нет |

Никаких широких `git add -A`, `git add .` или захвата чужих файлов. Каждый commit включает только назначенный pathspec. Перед commit владелец повторно читает `HEAD`, `git status --short` и чужие завершённые commits; при движении HEAD сначала синхронизируется без переписывания чужой работы. Lead не включает известный чужой untracked `qa/rev3/evidence/android-candidate-7f167f1e/`.

## 3. Исполнимая последовательность

1. Music и UI работают параллельно. Music выдаёт exact allowlisted package identities, authored tempo map, разделённые player/accompaniment roles, playable gesture groups и происхождение/условия браузерных ресурсов; UI выдаёт только implementation handoff.
2. Product независимо готовит общий девятипакетный runtime-контракт, pult/autosave/manual-step инфраструктуру и сохраняет v008-механику. Интегрирует только exact Music handoff; он один пишет runtime и встроенные публичные audio resources.
3. Первый Shchedryk observable — внутренняя последовательность риска, не отдельный уровень сдачи: Music доказывает на обязательных местах около `0:09`, `0:34–0:53` и возврате тяжёлой части управляемую роль без скрытого дубля; Product подключает тот же authored tempo/gesture/audio contract end-to-end; UI проверяет фактическую реализацию; QA воспроизводит tap/miss/return/pause/tempo/step и отсутствие network/decode после Start. Только после этого тот же контракт тиражируется на остальные пять полных аранжировок.
4. Music full-six private packages и exact manifests/hashes получены в `2378350b…`; Product интегрировал их как private dependency. Прежний `ffd8cf94c8f70fe972a2a450e4f4f6f48fee1ffb` остаётся только ранним Shchedryk observable и не используется как финальный QA candidate.
5. Первый полный candidate `a2fdf479…` не прошёл Restart gate. Подтверждённый дефект исправил только Product; PASS старого SHA не переносился.
6. Technical QA получил ровно superseding full SHA `2095f8…` с pinned Music identity и завершил новый независимый gate commit `730247df…`. Доказан локальный browser/runtime contract для всех шести новых уровней и регрессии старых трёх. Desktop touch/browser PCM не называются физическим phone/headphones PASS; настоящий mobile background, аппаратный тракт и вкус остаются вне доказанного.
7. Следующий исполнимый шаг не требует нового Product/QA цикла при неизменных bytes: сохранять exact private candidate и QA evidence. Любое изменение runtime/Music создаёт новый SHA и требует свежего независимого gate.
8. Rights gate открыт точными Sentinel-подтверждениями выше, но local private PASS не переносится на новый public payload. Music сначала выдаёт exact public-derivative allowlist/package, Product собирает на K: один staged public candidate, затем Technical QA независимо проверяет exact candidate. Только после PASS Lead фиксирует manifest/tree hashes и rollback, один раз публикует новую immutable Review-версию и передаёт exact URL тому же QA для public cache-busted postcheck.

## 4. Integration gate

До объявления полного candidate должны одновременно выполняться:

- все шесть exact выбранных аранжировок полны, а не demo cuts; старые три и package-specific settings сохранены;
- реальный tap запускает player phrase со своим authored offset; miss не играет скрытое solo и не переносится на следующий tap; accompaniment остаётся цельным;
- исходные tempo changes/swing/pauses и смена player instruments сохраняются, manual tempo не меняет pitch и не вызывает catch-up/drift;
- начальные рисунки действительно проходимы двумя большими пальцами в native tempo; один hand не получает два одновременных действия, обычный длинный звук не превращается в hold;
- pult/pause/Continue, preview, A→B→A/reload, deterministic layout rebuild и manual step QA используют тот же transport/input/scoring contract;
- все runtime/audio/UI bytes подготовлены до transport: в tap→sound нет network, decode или frame wait; публичный allowlist не содержит private ZIP/banks/links, K:-пути, исходные FLAC/MIDI/JSON, tests/qa/dev payload или невыбранный архивный материал;
- зафиксированы exact runtime candidate/subtree, Music package identities/hashes, selected browser-resource rights/credits и воспроизводимый build.

Два gate независимы:

- `INTERNAL_PRIVATE_INTEGRATION`: **PASS_WITH_LIMITATIONS** на exact `2095f8fbbab9189228c7ec774fa4946abf0a027f` / QA `730247df0c6e4d60619fcad1757331c17aaaa2c7`. Настоящий Android background/foreground, проводные наушники/DAC, физическая two-thumb playability и человеческое прослушивание не проверены; это не публичное распространение и не музыкальная приёмка Max.
- `ARRANGEMENT_MASTER_PUBLICATION_RIGHTS`: **CLEARED_FOR_EXACT_REVIEW_SCOPE** по `Sentinel_1eca83e9bd7c8191a633985dab7412d1` и `Sentinel_ae4c1dfbe8e0819195b0c6fc030e28e0`. В public payload разрешены только шесть названных masters и необходимые runtime player/backing/motif derivatives; private ZIP/FLAC/stems/source locks/banks/links и unrelated bytes запрещены.
- `V009_RELEASE`: **PUBLISHED_REVIEW_PUBLIC_QA_PENDING**. R7 остаётся failed evidence. Exact r9 `2cfdf335889b07c7814dffc3e98f1f91025d9929` получил `STAGED_V009_R9_PASS_WITH_LIMITATIONS`, QA `9d3a3cff0f5503f292a5e1fcc7244cbd294d0de4`, и опубликован один раз как новая immutable v009. Независимый внешний HTTPS QA ещё не завершён.

Rights-unblock получен ровно для Superflight Review и шести названных Astra masters — Shchedryk Industrial, Jingle Western, Mozart Power, Mozart Orchestra 01, Jingle Swing 03 и Polka 05 — вместе с runtime player/backing/motif derivatives. Он не расширяет права на исходники или иные материалы и не заменяет technical packaging/QA gate.

## 5. Review v009 — published, public QA pending

- Следующая версия резервируется как новая immutable `https://superflight.space/review/r4d/music-performance-01/v009/`.
- Leaf/root: `review/r4d/music-performance-01/v009/` / `/srv/superflight-review/releases/music-performance-01-v009`; canonical Review catalog update входит в тот же один serialized release.
- Backup/rollback marker: `/opt/superflight-studio/backups/review-music-performance-01-v009`; перед switch обязательны отсутствие уже существующего v009, exact active-root/catalog/protected-byte hashes, свободное место, allowlist completeness и recoverable rollback.
- Public staging выполняется только на `K:\Agents\R4D\Music-Performance-01\release\v009\`; на E: payload не собирается. На момент reservation свободно K: `58,658,799,616` bytes (`54.63 GiB`), E: `12,372,865,024` bytes (`11.52 GiB`).
- Read-only server preflight 2026-12-18 подтвердил: live root `/srv/superflight-review/releases/millionko-aztec-living-astronomical-temple-v02-exact-d43f0376-20261211`, snippet SHA-256 `d609742a66e65f5dd04ead22e997880bf553d3ff2b0712a0d52f844cae19c449`, manifest SHA-256 `1caeba919a14a232138565c006ecc71c047b9d77346d70235e9e799a64b87518`, `3,218` files / `624,792,699` bytes, Review free `45,161,779,200` bytes. V009 leaf/root/backup отсутствуют; shared lock `/run/lock/superflight-domain-split.lock` не имеет holders; nginx active и config test PASS.
- Будущий publisher под общей lock клонирует именно заново прочитанный актуальный active root, сохраняет все чужие bytes/metadata и v008 identity `ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4`, добавляет только exact v009 leaf и guarded catalog delta. Приведённый preflight — snapshot, не разрешение pin-ить старый root при более позднем switch.
- V001–v008, active catalog content других работ, production containers, DNS, access/known_hosts и shared cache policy не изменяются.
- Read-only Lead preflight r7 подтвердил exact `861` files / `89,990,369` bytes, manifest `ed682db728a5852a3b8eb12521acba4b0995430d1713088517c98082cc8e622b`, tar `2188bfeac43d0ff7a1fe436d96dc08af587d173e31b03f419e6aadf94548442e`, public tree `0faab805449e1386fd0bfd2f078f78a54aba6b976c1e96e6a62103f48c145392`, build identity `c618ab4f5fc71644c109d668718d6579b911f3dd35efeadc26f19e8d40ec02ca`, full Audio allowlist and отсутствие v009/занятой lock на сервере. Этот preflight и rollback route сохраняются как метод, но не разрешают публиковать failed bytes.
- QA r7 нашёл в allowlisted public bytes шесть запрещённых private/internal references: stale v003 server root в `build-identity.json`, два private-local label в `src/app.js`, private route в `src/audio/web-audio-engine.js`, private query и catalog route в `src/core/astra-catalog-delivery.js`. Build identity также ошибочно сохранял QA commit/verdict старого v008 candidate и утверждение про неизменный v002 control sound. Private audio/source bytes не найдены; функциональные six-level checks прошли, но не отменяют boundary/provenance blocker.
- R7 не опубликован и не переиспользован. Superseding r9: manifest `738720e573d03712c8acf08be3d0800660eb67a1cc371baba56b45ca99dd2684`, tar `c5a2ec264bd22d9b26b1a4d9142545fc4bcb2462ff34af24ae71276974df5a63`, public tree `64a3ef01aca22c2eefb10d939de74ad26de5221c557fe3e99afd50665f68149a`, identity `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`.
- V009 опубликована под shared lock из фактического active root. Root `/srv/superflight-review/releases/music-performance-01-v009`, server manifest `e5d215ac00357c3c0444e1108c4e8bc78c7530f2ef88be932bec49056509fd87`, release tree `acaf5f8e8ab6304feb5e62091c85fa1ea1cafeead2f865074ab98ab9605e1ccd`, snippet `c97d0ea63294510b750581200fcb393dd5da9393f32417c5b7bc6017b65ba3d6`. HTTPS 861/861 bytes/MIME, nine works/default Shchedryk, six Astra manifests, catalogs и неизменный v008 прошли Lead postcheck.
- Fresh backup/rollback: `/opt/superflight-studio/backups/review-music-performance-01-v009`; rollback script SHA-256 `add694085c469234c136a492208843920936a0461ef4063df0c83352a9ec0286`. External public QA должен проверить exact URL; до его verdict статус не повышается выше `PUBLIC_QA_PENDING`.
