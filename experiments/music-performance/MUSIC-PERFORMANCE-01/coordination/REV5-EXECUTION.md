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
- Music `RIGHTS.md` фактически установил: ни один exact ZIP не содержит отдельного `LICENSE`/`COPYING` или иного письменного разрешения публично разместить шесть masters/производные audio. Поэтому private/local работа разрешена, а arrangement/master publication имеет отдельный статус `BLOCKED_PENDING_WRITTEN_PERMISSION`.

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
8. Даже достаточный local QA PASS не открывает Review при `BLOCKED_PENDING_WRITTEN_PERMISSION`. Только после письменного rights-unblock Lead фиксирует exact release candidate, public allowlist/manifest/tree hashes и rollback, затем один раз публикует новую immutable Review-версию и передаёт exact URL тому же QA для public cache-busted postcheck.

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
- `ARRANGEMENT_MASTER_PUBLICATION`: `BLOCKED_PENDING_WRITTEN_PERMISSION`. В public Git/webroot запрещены шесть master/derived player/backing/motif audio, private ZIP/source-locks/banks/links и любые эквивалентные извлечённые bytes.

Минимальный unblock для второго gate: письменное подтверждение права разместить в Superflight Review шесть названных Astra masters — Shchedryk Industrial, Jingle Western, Mozart Power, Mozart Orchestra 01, Jingle Swing 03 и Polka 05 — и производные player/backing/motif audio, с указанной допустимой формой attribution и режима доступа. Это подтверждение сейчас не запрашивается как условие внутренней работы; команда продолжает все независимые private/local части.

## 5. Будущий Review route — HOLD

- Следующая версия резервируется как новая immutable `https://superflight.space/review/r4d/music-performance-01/v009/`.
- Предполагаемый leaf/root: `review/r4d/music-performance-01/v009/` / `/srv/superflight-review/releases/music-performance-01-v009`.
- Backup/rollback marker: `/opt/superflight-studio/backups/review-music-performance-01-v009`; перед switch обязательны отсутствие уже существующего v009, exact active-root/catalog/protected-byte hashes, свободное место, allowlist completeness и recoverable rollback.
- V001–v008, active catalog content других работ, production containers, DNS, access/known_hosts и shared cache policy не изменяются.
- Сейчас v009 gate `HOLD`: exact полный Product candidate `2095f8…` и independent local QA `730247df…` существуют, но `ARRANGEMENT_MASTER_PUBLICATION` остаётся `BLOCKED_PENDING_WRITTEN_PERMISSION`. До письменного rights-unblock запрещены server mutation, публикация v009 и копирование audio/private sources в public Git/webroot; v008, release/server и прежние immutable leaves неизменны.
