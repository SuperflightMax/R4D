# MUSIC-PERFORMANCE-01 rev5 — execution gate

Рабочая координация Lead по exact card/handoff `d482da3d2231d2e5290461fda63c54274d04535f` (rev5, GO Max). Это не второй канон требований: при расхождении действует карточка `orders/music-performance/MUSIC-PERFORMANCE-01.md` этого commit.

## 1. Полученные входы и исходное состояние

- База реализации и публикации: branch `codex/r4d-music-performance-01`, исходный HEAD/origin `164574bb1c2dae02e4db232bcc189e2a321c7de9`; принятая Review v008 и прежние immutable leaves не изменяются.
- `Astra-Sessions.zip`: `64,018,937` bytes, SHA-256 `7728011bc57aaf74dbf16b51f8c560017257c2abf0234e7388622879f265822b` — фактически проверен на K:.
- `Guitar-Sessions.zip`: `36,102,150` bytes, SHA-256 `4bb117426cab3c827dee428f038085b1d95ec9ab1eb163088bd72d3e5d49477c` — фактически проверен на K:.
- Внутри архивов фактически найдены выбранные FLAC/MIDI/JSON-пары для Shchedryk Industrial, Jingle Western/surf, Mozart Power, Mozart Orchestra 01, Jingle Swing 03 и Polka 05. В Git не переносятся ZIP, закрытые банки/модели, приватные ссылки или невыбранные записи.
- Старые три уровня сохраняются как контроль; сдаваемый каталог содержит девять уровней, первый вход — Shchedryk Industrial.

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
4. Product фиксирует один полный exact runtime candidate: шесть новых уровней от вступления до финала плюс три неизменных контроля. UI делает read-only implementation review этого SHA.
5. Technical QA получает ровно этот SHA и независимо проверяет каждый новый уровень, регрессию старых трёх, real audio output, native/manual tempo, pult/pause/autosave/manual step, two-thumb constraints и public-payload allowlist. Эмуляция desktop не называется физическим phone/headphones PASS; вкус остаётся Max.
6. Подтверждённые дефекты исправляет только Product в `runtime/`; после нового SHA прежний verdict не переносится, выполняется свежий независимый gate.
7. Только после достаточного independent PASS Lead фиксирует exact release candidate, public allowlist/manifest/tree hashes и rollback, затем один раз публикует новую immutable Review-версию и передаёт exact URL тому же QA для public cache-busted postcheck.

## 4. Integration gate

До объявления полного candidate должны одновременно выполняться:

- все шесть exact выбранных аранжировок полны, а не demo cuts; старые три и package-specific settings сохранены;
- реальный tap запускает player phrase со своим authored offset; miss не играет скрытое solo и не переносится на следующий tap; accompaniment остаётся цельным;
- исходные tempo changes/swing/pauses и смена player instruments сохраняются, manual tempo не меняет pitch и не вызывает catch-up/drift;
- начальные рисунки действительно проходимы двумя большими пальцами в native tempo; один hand не получает два одновременных действия, обычный длинный звук не превращается в hold;
- pult/pause/Continue, preview, A→B→A/reload, deterministic layout rebuild и manual step QA используют тот же transport/input/scoring contract;
- все runtime/audio/UI bytes подготовлены до transport: в tap→sound нет network, decode или frame wait; публичный allowlist не содержит private ZIP/banks/links, K:-пути, исходные FLAC/MIDI/JSON, tests/qa/dev payload или невыбранный архивный материал;
- зафиксированы exact runtime candidate/subtree, Music package identities/hashes, selected browser-resource rights/credits и воспроизводимый build.

## 5. Будущий Review route — HOLD

- Следующая версия резервируется как новая immutable `https://superflight.space/review/r4d/music-performance-01/v009/`.
- Предполагаемый leaf/root: `review/r4d/music-performance-01/v009/` / `/srv/superflight-review/releases/music-performance-01-v009`.
- Backup/rollback marker: `/opt/superflight-studio/backups/review-music-performance-01-v009`; перед switch обязательны отсутствие уже существующего v009, exact active-root/catalog/protected-byte hashes, свободное место, allowlist completeness и recoverable rollback.
- V001–v008, active catalog content других работ, production containers, DNS, access/known_hosts и shared cache policy не изменяются.
- Сейчас gate `HOLD`: exact полный Product candidate и независимый QA ещё отсутствуют; server mutation и публикация запрещены.
