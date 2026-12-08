# MUSIC-PERFORMANCE-01 rev3 — гейт Lead

Состояние: `CURRENT_MUSIC_SELECTED / V005_FAIL / V006_FAIL / V007_FAIL / V008_PUBLIC_NOSTORE_PASS_WITH_LIMITATIONS`.

Lead: `lead-r4d-music-performance-01` · заказчик: `cto-r4d-music-performance-01`.

## 1. Exact receipt и неподвижный baseline

Lead полностью прочитал через `git show` единственный канон rev3: `65f313726394d621d62d92b0ef4d05d478757695:orders/music-performance/MUSIC-PERFORMANCE-01.md`, редакция 3, blob `996b9a344a7a6b26b969ccf8ef87bded37191340`, статус «Передача CTO: МОЖНО». Этот файл фиксирует только исполнение и зависимости; требований не дублирует.

Игровой принцип v002 принят Max; на момент получения rev3 музыка ещё не была принята. Позднейшее решение Max выбрать current зафиксировано в §7 и заменяет только прежний статус музыкального выбора. Неподвижный контроль:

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

## 5. Доставка rev3 — фактическая история

Первый composite был один раз опубликован как отдельная v003, затем штатно откатан: существующий `X-Frame-Options: DENY` блокировал iframe-listener. V003 не перезаписывалась; её immutable root и rollback evidence сохранены. Исправленный direct-listener был выпущен отдельной v004, а не заменой v003:

- game: <https://superflight.space/review/r4d/music-performance-01/v004/>;
- listener: <https://superflight.space/review/r4d/music-performance-01/v004/listen/>;
- runtime candidate `44e98524a6e1fb685378338b520bcc2792df0fa3`;
- public tree `f36321d146cc7774662fd749b8f403df0409d9bccacdbb9f2031b96acf25cbf6`;
- independent public QA `5d81952ec9ad41017fd5fd150966d97cd16aabb1`: `PUBLIC_V004_PASS_WITH_LIMITATIONS`;
- release record `ee89689b8c6426214c71c2f5a0e20483f36d8f21`.

V001/v002/v003/v004, их manifests, public leaves и QA evidence immutable. Следующее изменение публичных bytes получает только новую отдельную versioned версию. Production containers, DNS, права, чужие Review routes/releases и соседние R4D-проекты не затрагиваются.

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

Music comparison был сохранён отдельно от основной игры: exact current v002 + A event + B prepared для одного 12-тактового Mountain King slice; девять full/accompaniment/solo outputs, права, hashes, tempo/pause/browser PCM проверены. Позднее Max выбрал current. A/B не интегрируются в основную игру и не открывают новый Product cycle; исторический comparison может сохраняться побайтно только как уже существующий package material.

Rev3 publication завершилась v004 и independent public QA, как записано в §5. Технический PASS не снимает ограничения physical phone/wired path/mobile background и не заменяет вкусовое решение Max.

## 7. DREAM-PIANO-V004-ANDROID — bounded follow-on route

Действующий direct order: `DREAM-PIANO-V004-ANDROID-START-ONCE`. Scope ровно один: на основной Android-like высоте `360×640` и стресс-высоте `320×568` пользователь с `scrollY=0` максимум двумя обычными touch-swipe естественно добирается до полностью видимого Start не меньше `44×44` CSS px, обычным tap запускает игру, затем открывает «Пульт» и продолжает через Continue. DOM click, `scrollIntoView`, присваивание `scrollTop`, скрытый auto-scroll и подмена touch keyboard/mouse вводом не считаются доказательством. Gameplay screen, три произведения, пульт, audio/control contracts и current music не должны измениться.

### Фактические turns и зависимости

| Владелец | Текущий turn | Фактическое состояние |
| --- | --- | --- |
| Product Builder | `01a255e2-a298-79e3-a777-b23ee318458b` | `SUPERSEDING_CANDIDATE_READY`: commit `09ddae6dd6a5a5a57dc4dd012a2042df194f8d97`, runtime tree `819c3d91b60226bd3c53e7b02434514a3fa2979e`; setup-scroll сохранён, touch-through исправлен, 45/45/check/integration PASS |
| UI Designer | recheck exact `09ddae6d…` | `UI_IMPLEMENTATION_PASS`: natural Start и отдельные Пульт/Continue прошли на `360×640` и `320×568`; runtime не менялся |
| Technical QA | independent exact `09ddae6d…` | commit `6793b52d89c6a2822ab382baa2f9167986b7f123`, `ANDROID_TOUCH_CANDIDATE_PASS_WITH_LIMITATIONS`; pushed |
| Lead | этот update | v005 опубликована один раз; exact deployment и touch flow прошли, public verdict `FAIL` из-за трёх cold post-input UI requests; automatic rollback запрещён, release HOLD |

Product остаётся единственным владельцем `runtime/`. UI делает read-only implementation review exact SHA; QA пишет только `qa/rev3/` и не исправляет продукт. Lead пишет `coordination/`, а `release/` открывает только после обоих gates. Никаких новых людей, второго Product fix, музыкального handoff или A/B-интеграции нет.

### Gate chain

1. QA зафиксировал exact `360×640` natural-touch baseline v004: Start bounds `y=870…928`; три trusted swipe не изменили scroll position; `body { overflow:hidden }`, а `#setup-view` имеет `clientHeight == scrollHeight == 1085`, поэтому реального scroll container нет. Evidence commit `e79b2ef9847cacfe7dccc72b2aa371a511aa091f`. Это defect evidence immutable v004, не verdict будущего кандидата.
2. Первый Product candidate `7f167f1ea119d4762fa0d62721ca44c89c83fde6`, runtime tree `2d82f83a19b631be5560f889fd85ccdadd887b33`, исправил естественную достижимость Start и сохранил current/A-B границу, но UI выдал `NEEDS_PRODUCT_FIX`: `pointerdown` Пульта открывал overlay и ставил intentional pause, затем завершающий click того же жеста попадал в появившийся под пальцем Continue и немедленно делал intentional continue. Этот SHA superseded, не публикуется и не может открыть QA/release gate.
3. Superseding Product candidate `09ddae6dd6a5a5a57dc4dd012a2042df194f8d97`, runtime tree `819c3d91b60226bd3c53e7b02434514a3fa2979e`, сохраняет setup-scroll и открывает Пульт завершённым button click; note tiles сохраняют обязательный note-on по `pointerdown`. Fresh UI verdict: `UI_IMPLEMENTATION_PASS`. Independent QA commit `6793b52d89c6a2822ab382baa2f9167986b7f123`: `ANDROID_TOUCH_CANDIDATE_PASS_WITH_LIMITATIONS`, 45/45/check/integration, четыре touch viewport, три произведения, ненулевой browser PCM, post-input fetch/decode `0/0`, errors `0`.
4. UI на exact Product SHA проверяет тем же viewport/gesture sequence: Start видим либо естественно достижим; tap запускает; «Пульт» и Continue работают; running gameplay не получил clipping/overlay/overflow regression. Browser touch emulation не называется физическим телефоном.
5. Independent QA получает только этот exact SHA и повторяет baseline/candidate A→B: raw touch swipe/tap, Start → running → Пульт → Continue, 320×700 и 390×844 regression, три произведения, console/network/audio smoke и отсутствие catch-up/state reset. Confirmed defect возвращается только Product; UI/QA/Lead runtime не правят.
6. Только `UI_IMPLEMENTATION_PASS` и достаточный independent QA verdict открывают Lead freeze. До этого нет payload build, server preflight, catalog patch или publication.
7. Lead собирает selective allowlist из exact Product runtime candidate. Основная игра использует только current. Уже входящий в composite comparison package допустимо сохранить byte-exact как historical material, если его требует существующий `./listen/` contract; A/B не выбираются и не подключаются к игре.
8. Будущая доставка зарезервирована как новая immutable v005: `https://superflight.space/review/r4d/music-performance-01/v005/`, root `/srv/superflight-review/releases/music-performance-01-v005`, fresh backup `/opt/superflight-studio/backups/review-music-performance-01-v005`. V004/v002 leaves и их catalog/history source bytes не перезаписываются; canonical catalog update выполняется только внутри нового full immutable Review root и сохраняет v004 в истории.
9. Preflight повторно сверяет exact active root/snippet/protected hashes, свободное место, lock, `nginx -t`, отсутствие v005 root/backup/URL и rollback baseline. Текущее SSH host-key warning нельзя обходить: `known_hosts` не меняется, а server mutation остаётся заблокированной до доверенной сверки ключа через штатный согласованный route.
10. После guarded switch независимый QA получает exact cache-busted public v005 URL и проверяет тот же natural-touch flow, resources/MIME/hashes, каталоги и неизменность v001/v002/v004. Rollback разрешён только guarded script с exact post-switch snippet hash; releases не удаляются.

Безопасная commit-очередь этого follow-on: `Product candidate → UI exact read-only review → independent QA exact candidate → Product fix only if confirmed → UI/QA recheck → Lead release manifest/publisher → one versioned switch → independent public QA`. Local gates exact `09ddae6d…` завершились положительно, но independent public QA v005 завершился `FAIL`; следующий шаг снова Product, не повторная публикация v005.

## 8. v005 publication и подтверждённый HOLD

Lead выпустил exact candidate `09ddae6dd6a5a5a57dc4dd012a2042df194f8d97` один раз как отдельную immutable v005:

- game: <https://superflight.space/review/r4d/music-performance-01/v005/>;
- historical listener: <https://superflight.space/review/r4d/music-performance-01/v005/listen/>;
- public payload: 303 files / 35,416,824 bytes;
- public tree: `a49a49c772e2a1bcc244760a6da375c766456ac6d038c2585da927541e6ff865`;
- build identity: `38d9c9e852a9c60e8f55ce5de5e1d55232d0942b5c6c093e77aafdb2f63f1426`;
- server release manifest: `17cbaf69494198c5f1110cd11b974f4231c22938b495913312bf0c09bf324681`;
- immutable root: `/srv/superflight-review/releases/music-performance-01-v005`;
- rollback evidence: `/opt/superflight-studio/backups/review-music-performance-01-v005`.

До switch trusted preflight сверил фактический более новый active catalog root `review-index-editor-catalog-r03-once-20261208`. V005 клонировала именно его, поэтому чужая каталожная работа сохранена; добавлен только v005 leaf, изменены только две Music-карточки. V001/v002/v004 identities, production containers, DNS, права, host keys и чужие routes/releases не менялись.

Independent public QA commit `c4bd1a0c7913f7f1867db9d0ad4d3486c0226ee4` дал `PUBLIC_ANDROID_TOUCH_FAIL`. Exact identity, 303/303 resources, Start, отдельные Пульт/Continue, pause freeze, три произведения 24/53/23, ненулевой browser PCM, audio fetch/decode `0/0`, catalogs и v004/v002 preservation прошли. Единственный blocker воспроизведён 2/2 на cold `360×640` и `320×568`: после первого trusted plaque touch начинаются запросы `short-down.png`, `contact-left.png`, `short-miss.png`; total post-input network равен 3 вместо 0.

По прямому распоряжению v005 остаётся immutable active failed candidate: automatic rollback и перепубликация запрещены. Release HOLD до нового узкого Product preload candidate и свежих UI/independent candidate gates. Следующий публичный результат получает новый versioned leaf; current music, A/B-only-as-history, v005/v004/v002 и чужой catalog content сохраняются.

## 9. Superseding preload chain: v006 и v007

Product runtime-only candidate `014b175ad6be90e13676d351ecb5b6085067d959`, subtree `e8a8566b2cf9696a9568099e4f868ee7787d394b`, добавил подготовку master + 12 state sprites до gameplay. UI дал `UI_IMPLEMENTATION_PASS`; independent candidate QA `48508e1aa4ae85d9bd6fd89aec37e0d3050d8a3d` — `ANDROID_PRELOAD_CANDIDATE_PASS_WITH_LIMITATIONS`.

V006 выпущена отдельным immutable leaf, но public QA `bd26dcbabec6405365569adf483af4579f70f260` дал `PUBLIC_V006_PRELOAD_FAIL`: internally exact 303-file allowlist не содержал `success-consumed.png` и `contact-two-finger.png`; оба 404, поэтому Start не доходил до transport.

Lead исправил только packaging и выпустил отдельную immutable v007 с 305 files и обязательным 13-path completeness gate. Payload tree `05aeee55612578f5af6361c6537f5b39c4966d0f92515fba9eb7daf826597e7f`, identity `57eb9750a4e1bf5735282e25a675588d2f4d0e7fefd3cee4d0edea707cd14a2a`, root `/srv/superflight-review/releases/music-performance-01-v007`. Перед switch был сохранён более новый чужой active root `r4d-live-disco-01-v006-f07ed832`; v007 клонировала именно его.

Independent public QA `61184a8e591788c19d969b807cff2ab00053cd76` дал `PUBLIC_V007_PRELOAD_FAIL`. Packaging blocker закрыт: 305/305 exact, 13/13 decode до transport, оба прежних 404 стали exact HTTP 200, Start/Pause/Continue/PCM/24-53-23 прошли. Оставшийся blocker — семь post-baseline UI GET в обоих cold contexts; первый plaque input даёт три. Review отвечает `Cache-Control: no-store`, поэтому CSS state backgrounds повторно получают URL resources, несмотря на prepared `Image` objects; audio fetch/decode остаётся `0/0`.

V005/v006/v007 immutable. Release HOLD: следующий узкий Product candidate должен подать CSS states уже подготовленные bytes (например, object URLs) и доказать total post-input network `0` под фактической no-store policy. После fresh UI/candidate QA следующая доставка получает новый versioned leaf; current music, historical A/B, все прежние версии и чужой catalog content сохраняются.

## 10. v008 — prepared bytes и закрытый public gate

Product выпустил узкий runtime-only candidate `ac9f079a3feabc39a09d5b5bdb02b54d55a32aab`, runtime subtree `6aab085a3ac31b04beeb60297d5c8d07e8af232f`. Он сохраняет 13-source preload до transport, но устанавливает CSS state sources из уже подготовленных bytes: 12 `data:image/png` и один master `blob:`. Shared Review `Cache-Control: no-store` не менялся.

Fresh gates exact candidate:

- UI: `UI_IMPLEMENTATION_PASS` на `360×640` и `320×568`, raw touch, failure path и 13-source atomic install;
- independent candidate QA `ba514c7029f0a9af9a552d7d23de0be7e4934916`: `ANDROID_NOSTORE_CANDIDATE_PASS_WITH_LIMITATIONS`, 36/36 на каждом viewport, post-input any/HTTP/fetch-decode `0/0/0`, PCM и 24/53/23 PASS.

Lead выпустил candidate один раз отдельной immutable v008:

- game: <https://superflight.space/review/r4d/music-performance-01/v008/>;
- listener: <https://superflight.space/review/r4d/music-performance-01/v008/listen/>;
- public payload: 305 files / 35,543,417 bytes;
- payload tree: `b3481df87a399feada65b583c4ba97006943b6c969a3549a6f4ca1b3f189070f`;
- build identity: `ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4`;
- root: `/srv/superflight-review/releases/music-performance-01-v008`;
- rollback evidence: `/opt/superflight-studio/backups/review-music-performance-01-v008`.

Перед switch guarded preflight подтвердил active v007 root, exact snippet/manifest/tree/catalog/protected hashes, свободное место и отсутствие v008 root/backup. Publisher клонировал весь active root, добавил только v008 leaf и изменил только две Music-карточки. V001/v002/v004/v005/v006/v007 и чужой catalog content сохранены; production containers, DNS, права, host keys, shared cache policy и чужие routes/releases не менялись.

Independent public QA `d1d42518891db176d5ca14f28769920d8dee9175` дал `PUBLIC_V008_NOSTORE_PASS_WITH_LIMITATIONS`: 305/305 exact bytes/MIME/SHA, два genuinely fresh cold context по 37/37, 13/13 до transport, post-input any/HTTP/fetch-decode `0/0/0`, ненулевой PCM, pause/Continue/restart и 24/53/23 PASS. Каталоги ведут на v008; identities v001/v002/v004/v005/v006/v007 неизменны. Bounded внутренний `blob:` image event существует только до transport, не является HTTP и после baseline не повторяется.

Ограничения неизменны: это desktop Chromium touch emulation, не физический Android, проводные наушники или hardware DAC latency. Музыкальный вкус агентами не оценивается. Current остаётся выбранной Max; A/B не интегрированы. V008 и вся прежняя публичная история immutable; повторная публикация не требуется.

