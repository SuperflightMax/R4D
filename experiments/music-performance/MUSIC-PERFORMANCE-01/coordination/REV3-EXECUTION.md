# MUSIC-PERFORMANCE-01 rev3 — гейт Lead

Состояние: `REV3_RECEIVED / PRODUCT_QA_PASS_WITH_LIMITATIONS / MUSIC_COMPARISON_TECHNICAL_PASS_AWAIT_MAX / NO_RELEASE`.

Lead: `lead-r4d-music-performance-01` · заказчик: `cto-r4d-music-performance-01`.

## 1. Exact receipt и неподвижный baseline

Lead полностью прочитал через `git show` единственный канон rev3: `65f313726394d621d62d92b0ef4d05d478757695:orders/music-performance/MUSIC-PERFORMANCE-01.md`, редакция 3, blob `996b9a344a7a6b26b969ccf8ef87bded37191340`, статус «Передача CTO: МОЖНО». Этот файл фиксирует только исполнение и зависимости; требований не дублирует.

Игровой принцип v002 принят Max, музыка не принята. Неподвижный контроль:

- public URL: <https://superflight.space/review/r4d/music-performance-01/v002/>;
- source candidate: `1dd0681a3ce406f97a57c838b6e34da85917ffc2`;
- candidate git tree: `bf7f4f9d5fcc2defbff3a2ab564c8740813a6d2a`;
- candidate runtime tree SHA-256: `ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27`;
- public payload tree SHA-256: `79190ab2b4ba95cc7805b1a6e4b8c9d8a4fefe71715789bc42039dd994392096`;
- independent public QA: `f00331fcce15f48c2f569b480094a1823f1f1dd5`, `PUBLIC_REVIEW_PASS_WITH_LIMITATIONS`.

Public v001/v002, candidate `1dd0681…`, `release/` и прежние QA evidence immutable. Их не исправлять, не пересобирать и не перезаписывать.

## 2. Фактически запущенные turns и write scopes

Все четыре прежних исполнителя продолжают тот же заказ; новый состав не создан.

| Владелец | Фактический rev3 turn | Единственный write scope | Первый результат |
| --- | --- | --- | --- |
| Product Builder | `01a25477-aa4f-7553-b893-3351a5f9b22d`, `IN_PROGRESS` | `runtime/` | пульт внутри попытки, настоящая pause/resume, autosave, управляемая раскладка и manual-step QA на контрольном v002-звуке |
| Music/Audio Builder | `01a25477-a5da-7f52-babc-1c33a5b168a2`, `IN_PROGRESS` | `music/rev3/`; большие рендеры — `K:\Agents\R4D\Music-Performance-01\rev3\` | current + improved A + improved B одного 12-тактового Mountain King slice |
| UI Designer | `01a25477-aebe-71a2-9df8-4c73d3cf9ae2`, `IN_PROGRESS` | `ui/rev3/` | handoff состояний active/pause/pending-or-conflict/manual-step в мире v002 |
| Technical QA | `01a25477-b246-71e0-b3b9-697173e4de3a`, `IN_PROGRESS` | `qa/rev3/` | независимый baseline/evidence contract и затем проверка exact кандидатов |
| Lead | этот пакет; только `coordination/`, позднее новый `release/` | `coordination/`; `release/` только после gate | identities, зависимости, freeze и новый versioned release |

Product Builder остаётся единственным runtime write-owner. Music не пишет в runtime и не выбирает победителя; UI не интегрирует handoff; QA читает продукт, но не исправляет его. Чужие dirty/untracked файлы сохранять. Запрещены `git add -A`, `git add .`, `git commit -a`, широкий glob, reset/restore чужих файлов и force-push. Каждый commit индексирует только свой exact pathspec; общий index и push используются строго по одному владельцу.

## 3. Два независимых observables

### Product observable

Контрольный Mountain King v002 preset остаётся побайтно/семантически узнаваемым. Из активной попытки кнопка «Пульт» замораживает единое логическое время, падение, оценку, accompaniment и будущие solo events. Preview не возобновляет игру. «Продолжить» возвращает в ту же музыкальную позицию без cold start, повторных атак, catch-up и stuck hold/voice. Минимальный сквозной показ также включает:

- одну реально применяемую настройку геометрии/визуального предупреждения и одну музыкальную настройку с autosave;
- pending/conflict вместо молчаливого изменения несовместимой раскладки;
- manual step: следующий кадр/Δt/значимое событие, удерживаемый контакт между шагами, журнал и reset/replay;
- один и тот же записанный input даёт одинаковый логический результат в realtime и step-mode.

Product не ждёт выбора музыки: первый exact runtime candidate использует current v002 music package и явно помечает музыку как непринятую.

### Music observable

Один 12-тактовый Mountain King slice при выбранных `96 BPM`: exact current v002 control и два содержательно улучшенных варианта A/B с сопоставимой воспринимаемой громкостью. Для каждого доступны `full / accompaniment-only / solo-only`, простой локальный телефонный вход, manifest path/bytes/SHA-256/rights и честное описание различий.

A доказывает event-based путь с более качественными инструментами/аранжировкой. B доказывает отдельное качественное accompaniment без solo и отзывчивый solo, плюс жизнеспособный manual-tempo путь без изменения pitch, включая pause/resume. Это comparison package, не два законченных движка. Ни Music, ни Lead не объявляют победителя и не копируют A/B в runtime до выбора Max.

## 4. Сведение и gates

1. UI передаёт Product exact scoped handoff; Product реализует его в `runtime/`, не передавая UI право записи продукта.
2. QA harness может готовиться параллельно, но verdict относится только к названному exact SHA и не заменяет Max в оценке музыки.
3. Lead принимает отдельно `PRODUCT_CANDIDATE_SHA` и `MUSIC_COMPARISON_SHA` с чистыми scope manifests. Готовность одного не блокируется отсутствием другого.
4. Product candidate проверяется на трёх прежних песнях: pause/resume, autosave и A→B→A state, deterministic layout identities/conflicts, real hit-test geometry, manual step/realtime equivalence, reset и отсутствие повторной загрузки уже подготовленных ресурсов.
5. Music package проходит только фактические проверки identity, stems, output, headroom, pitch/tempo и pause/resume feasibility. Слышимо понравившийся подход выбирает Max.
6. **Max product gate нужен только перед интеграцией выбранного музыкального подхода.** Он не нужен для пульта, manual-step QA или подготовки/прослушивания A/B.
7. После выбора Product один интегрирует exact выбранный handoff в новый runtime candidate; способ затем отдельно доказывается на двух остальных композициях. Independent QA получает один exact candidate, UI/Music делают read-only implementation checks.
8. Только достаточный QA verdict позволяет Lead заморозить release manifest/rollback. До этого server actions и публикация запрещены.

Безопасная commit-очередь общего worktree: `Lead coordination → UI rev3 handoff → QA rev3 baseline/harness → Music rev3 comparison → Product runtime candidate → read-only reviews/QA → Product fixes if confirmed → QA retest → Lead release`. Содержательная работа параллельна; commit/push — сериализованы и всегда поверх фактического нового HEAD без rebase/force.

## 5. Будущая доставка — сейчас reservation only

Первый прошедший rev3 runtime candidate может получить только новый immutable URL `https://superflight.space/review/r4d/music-performance-01/v003/`. Если последующая интеграция выбранной музыки меняет публичные байты, она получает следующую отдельную versioned версию, а не перезаписывает v003. V001/v002 не меняются ни при каком исходе.

Сейчас нет staging, server preflight, release commit, catalog edit или deploy. Production containers, DNS, права, чужие Review routes/releases и соседние R4D-проекты не затрагиваются.

## 6. Фактический rev3 gate

Точная линейная цепочка после стартового coordination commit `85111ef589f75892ee7c232d309cb7fb6cd1248f`:

- UI handoff: `fac94ab0d4a2e7558ff408f4d7ef1b45f419532b`;
- QA preflight contract: `67f8758a2598575797e486aefe8d783625855ade`, только `PREFLIGHT_ONLY`;
- Music comparison: `a77090630eabaac52ff322906911543e8b0ed8f1`, package `r4d-music-mountain-king-rev3-comparison-01`;
- первый Product candidate: `089fbda617b62453b50b8a1ba4561bafc30b6800`;
- UI review `2d03a7b3b493ab067476baa1e4edc170ed51b91b`: `NEEDS_PRODUCT_FIX` по narrow overflow и неполному manual-step visual state;
- independent QA `d2185f0cce4091b8359ba61fc0310e88c7327a93`: Product `PARTIAL` из-за uncaught zero-lane error; Music `TECHNICAL_PASS_WITH_LIMITATIONS`;
- исправленный Product candidate: `b86ec81716bea9d7f46e003980ec440f57aae97c`, runtime subtree `b91559cbd69dd3e37e2acb86f4e4835549e0cce7`;
- UI recheck `42c2d63a004db105ff5bd1acb6768b4815954f94`: `UI_IMPLEMENTATION_PASS`;
- independent QA recheck `2ad688f891984b12071f1ab9aa958b8d950461ce`: Product `PASS_WITH_LIMITATIONS`; Music package unchanged and its `TECHNICAL_PASS_WITH_LIMITATIONS` confirmed.

Исправленный Product candidate проходит 42/42 tests, static/integration checks, three-song zero-lane managed conflicts без page/console errors, narrow conflict/pending без horizontal overflow и живой manual-step projection с двумя независимыми trusted contacts. QA также подтвердил ненулевой browser solo PCM, post-input fetch/decode `0/0`, pause/continue/hold, source conservation и realtime/step logical equivalence. Это технический desktop-browser gate, не физический телефон, проводной тракт, mobile OS background или музыкальная приёмка Max.

Music comparison остаётся отдельным от runtime: exact current v002 + A event + B prepared для одного 12-тактового Mountain King slice; девять full/accompaniment/solo outputs, права, hashes, tempo/pause/browser PCM проверены. Победитель не выбран. Следующая разрешённая зависимость — слуховой выбор Max: current, A, B либо отклонить все. Только после выбора Product может интегрировать exact handoff и распространить способ на две остальные композиции с новым candidate/QA cycle.

Публикация не выполнялась. Технический PASS текущего пульта не открывает автоматический v003: до release нужен явный выбор дальнейшего показываемого candidate, новый immutable manifest и существующий release gate. V001/v002 и их evidence остаются неизменными.

