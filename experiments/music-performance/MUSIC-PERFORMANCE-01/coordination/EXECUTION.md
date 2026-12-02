# MUSIC-PERFORMANCE-01 — пакет исполнения Lead

Состояние: `COORDINATION_READY / EXECUTION_STARTED / NO_CANDIDATE / NOT_PUBLISHED`

Lead: `lead-r4d-music-performance-01` · заказчик: `cto-r4d-music-performance-01`

Общая ветка: `codex/r4d-music-performance-01` · исходная точка: `46d370c1427f28489953e38c5343a173cf46ce87`

## 1. Источник и граница пакета

Единственный канон требований — `orders/music-performance/MUSIC-PERFORMANCE-01.md` из commit `fffd7c5df454383386ed4e174f062e8624dbecf3`, blob `bf950f9b54421b34e2ad3973174d1c0739e83574`, с прямым GO Max и exact-поручением CTO Stage 2. Этот файл регулирует зависимости, интеграцию, Git и выпуск; он не изменяет и не дублирует заказ.

Запрещены production-контейнеры, новые постоянные права, платные сервисы/лицензии/покупки и изменения чужих Review-маршрутов. До exact-кандидата публикации нет. Новые сессии и обращения к другим командам этим пакетом не создаются.

## 2. Владение и передаваемые результаты

| Владелец | Единственный write scope | Передача следующему |
| --- | --- | --- |
| Lead | `coordination/`, позднее `release/` | состояние, exact SHA кандидата, release manifest и rollback |
| Music/Audio Builder | `music/`; большие файлы только в `K:\Agents\R4D\Music-Performance-01\music\` | commit в `music/` с manifest происхождения/прав, хешами больших файлов и явно разрешённым интеграционным пакетом |
| UI Designer | `design/mobile-v1/` | commit с мобильным handoff, состояниями и используемыми ресурсами |
| Product Builder | `runtime/`, включая скопированные в продукт web-аудиоресурсы | самодостаточный runtime commit; подключает только переданные и разрешённые Music/UI-входы |
| Technical QA | `qa/` | отчёт по названному exact candidate SHA; `runtime/` только читает и не исправляет |

Чужой scope не редактировать, не форматировать и не «прибирать». Music/Audio Builder не кладёт большие исходники в Git и не пишет в `runtime/`; Product Builder не меняет `music/` или `design/mobile-v1/`, а копирует только принятые runtime-ресурсы в собственный scope. Неподтверждённый для публичного размещения Wellerman не передаётся в интеграцию: Music/Audio handoff вместо него фиксирует Jingle Bells по заказу.

## 3. Зависимости и порядок интеграции

1. **Параллельные входы.** Music/Audio Builder готовит разрешённый музыкальный пакет и его manifest; UI Designer готовит `mobile-v1`. Каждый передаёт отдельный scoped commit. Их художественная или техническая работа не даёт права писать в `runtime/`.
2. **Интеграция.** После наличия обоих handoff-коммитов Product Builder строит единый runtime. Ранний интегрированный срез проверяет настоящий путь ввода/звука/удержания и мобильный интерфейс; итоговый runtime подключает только файлы, названные в handoff-manifest и совпавшие по хешам.
3. **Кандидат.** Product Builder делает scoped self-check и передаёт Lead один exact commit `CANDIDATE_SHA` с чистым `runtime/`. Lead проверяет ancestry общей ветки, отсутствие посторонних путей и фиксирует SHA без публикации.
4. **Независимая QA.** Technical QA получает именно `CANDIDATE_SHA`, проверяет собранный продукт и пишет только в `qa/`. Отчёт обязан назвать проверенный SHA и verdict. Наличие отчёта на более старый SHA не относится к новому кандидату.
5. **Исправления.** Подтверждённые дефекты возвращаются Product Builder одним связным набором. Он исправляет только `runtime/`, создаёт новый SHA; QA повторяет затронутые и необходимые общие проверки на новом exact SHA. Цикл заканчивается только независимым `PASS` без незакрытого обязательного дефекта.
6. **Заморозка.** После PASS Lead объявляет проверенный Product Builder commit `RC_SOURCE_SHA`, создаёт в `release/` ресурсный manifest с `path / bytes / SHA-256`, происхождением интегрированных входов, QA-ссылкой, планом rollback и отдельным `RELEASE_RECORD_COMMIT`. Добавление release-документов не меняет байты `runtime/`; их равенство `RC_SOURCE_SHA` проверяется повторно.
7. **Выпуск.** Только после пункта 6 Lead выполняет существующий маршрут Review, проверяет публичные байты и записывает фактическую доставку. Следующий опыт и следующий URL автоматически не открываются.

## 4. Commit-протокол общего worktree

Содержательная работа Music/Audio и UI может идти параллельно, но операции с общим Git index и commit выполняются строго по одному владельцу за раз в порядке:

`Lead coordination → Music/Audio → UI → Product runtime candidate → QA → Product fixes → QA recheck → Lead release`.

Перед каждым commit:

1. Дождаться свободного Git index; при существующем `.git/index.lock`, staged-файлах или незавершённой Git-операции остановиться и передать факт Lead. Не снимать и не перезаписывать чужое состояние.
2. Проверить `git status --short` и сохранить все чужие dirty/untracked как есть.
3. Добавлять только адресно: `git add -- <назначенный-scope>/<конкретные-файлы>`. Запрещены `git add -A`, `git add .`, `git commit -a`, широкие glob и захват соседних директорий.
4. Проверить `git diff --cached --name-only`, `git diff --cached --check` и убедиться, что каждый staged path находится в write scope текущего владельца. При постороннем staged path commit запрещён; владелец не делает общий reset/restore.
5. Commit содержит одну понятную передачу и только назначенный scope. Не делать rebase, force-push, checkout/reset чужих файлов или исправление чужого commit задним числом.
6. Следующий владелец начинает от нового HEAD общей ветки. Lead перед интеграцией и выпуском проверяет линейную ancestry и соответствие handoff SHA. Push общей ветки выполняется последовательно; force-push запрещён.

## 5. Предполагаемый exact-маршрут Review

- Версионный URL: `https://superflight.space/review/r4d/music-performance-01/v001/`.
- Каталог route внутри Review tree: `review/r4d/music-performance-01/v001/`.
- Новый immutable server root: `/srv/superflight-review/releases/music-performance-01-v001`.
- Fresh pre-switch backup/rollback: `/opt/superflight-studio/backups/review-music-performance-01-v001`.

До выпуска Lead перечитывает актуальные серверные инструкции и делает preflight: route должен отсутствовать либо уже побайтно совпадать с тем же manifest; server root и backup нельзя перезаписывать. Отличающийся существующий путь, занятая release-блокировка, изменившаяся процедура или необходимость новых прав означают STOP и возврат CTO, а не обход.

Обычный механизм Review: взять существующую release-блокировку; прочитать фактический active root и protected hashes; из текущего Review tree собрать новый полный immutable root, сохранив все прежние файлы и metadata побайтно и добавив только новый leaf route; не менять общие индексы и чужие маршруты. Сверить полное множество, размеры и SHA-256 с manifest, сохранить прежний и candidate nginx snippet и состояние в fresh backup. Затем атомарно заменить только строку Review `root` в существующем snippet, выполнить `nginx -t`, graceful reload и проверку active; production-контейнеры, portal, БД, auth, другие vhost/routes и сервисы не трогать.

Проверка неизменности байтов выполняется на трёх границах: `RC_SOURCE_SHA:runtime/` против Git release manifest; подготовленный server root против того же manifest до switch; публичные HTTPS-файлы против manifest после switch. Проверяются также загрузка exact URL с телефона/мобильного браузера, отсутствие запросов к непредусмотренным ресурсам и сохранность прежнего Review baseline.

Rollback не удаляет releases и не восстанавливает БД/сессии. Guarded rollback сначала сравнивает SHA-256 активного snippet с записанным post-switch hash; только при совпадении атомарно возвращает сохранённый прежний snippet/root, выполняет `nginx -t` и graceful reload. При более позднем изменении конфигурации rollback отказывается её затирать и работа останавливается для ручного решения CTO.

## 6. Фактическое состояние на открытии Stage 2

- Pinned commit является предком общей ветки; blob заказа в текущем HEAD совпадает с pinned blob.
- Координационный пакет создан; предметные handoff-коммиты, runtime candidate, QA и `release/` ещё отсутствуют.
- Публичная доступность exact URL и наличие одноимённого server root в этом ходе не проверялись; публикация и серверные изменения не выполнялись.
- Следующий разрешённый переход: параллельные scoped handoff Music/Audio и UI, затем Product Builder по зависимости выше.
