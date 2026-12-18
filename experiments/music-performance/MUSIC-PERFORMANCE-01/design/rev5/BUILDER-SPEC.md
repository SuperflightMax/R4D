# MUSIC-PERFORMANCE-01 rev5 — Astra levels mobile UI handoff

Канон прочитан полностью: `d482da3d2231d2e5290461fda63c54274d04535f`, `orders/music-performance/MUSIC-PERFORMANCE-01.md`, редакция 5 от 18 декабря 2026.

Это bounded UI direction внутри принятого v002 pixel-art мира. Portrait, четыре дорожки, сами плашки, rhythm line, visual warning, intentional pause и верхняя кнопка `ПУЛЬТ` сохраняются. Здесь не проектируется новый арт, новый navigation framework или универсальная музыкальная библиотека. Художественное принятие остаётся за Max; Product Builder владеет runtime semantics.

## 1. Цельный flow

```text
Setup
├─ SelectedLevelCard
├─ Open LevelPicker (9 rows)
├─ Existing setup controls
└─ PrepareAndStart

PackagePreparation (same setup surface)
├─ exact level identity
├─ named phases/resources
└─ retry / choose another level on failure

ActiveGame (v002 unchanged)
├─ TrackIdentity: title + style
├─ ControlLauncher: ПУЛЬТ
└─ FourLanePlayfield + RhythmGuide

IntentionalPause
├─ Sticky Continue
├─ Tabs: Игра | Плашки | Звук | QA
├─ CurrentLevelSwitcher
├─ Device/per-level scopes
├─ applied / pending / conflict / unavailable
└─ aligned preview transport

Summary
├─ Ещё раз
├─ Другой уровень
└─ package-cache fact
```

Смена уровня из setup, summary или пульта ведёт в новый прогон. Если пакет уже готов, переход не показывает фиктивную холодную загрузку. Если нужны новые ресурсы, показывается preparation именно выбранного пакета.

## 2. Девять идентичностей уровня

UI никогда не хранит выбор по одному названию мелодии. Builder может сопоставить внутренние IDs, но сохраняет один-к-одному следующие стабильные UI/store identities.

| Stable identity | Основная строка | Обязательная строка стиля | Маркер |
|---|---|---|---|
| `astra-shchedryk-industrial-v1` | `Щедрик` | `Индастриал-метал · Astra` | `НОВЫЙ` |
| `astra-jingle-western-surf-v1` | `Jingle Bells` | `Вестерн → сёрф-рок · Astra` | `НОВЫЙ` |
| `astra-mozart-power-v1` | `Моцарт · Турецкий марш` | `Пауэр-метал · Astra` | `НОВЫЙ` |
| `astra-mozart-orchestra-march-v1` | `Моцарт · Турецкий марш` | `Янычарский оркестр · Шествие · Astra` | `НОВЫЙ` |
| `astra-jingle-swing-last-train-v1` | `Jingle Bells` | `Свинг · Последний поезд · Astra` | `НОВЫЙ` |
| `astra-dog-polka-escape-v1` | `Собачий вальс` | `Полька · Побег из цирка · Astra` | `НОВЫЙ` |
| `r4d-music-wellerman-rev2-01` | `Wellerman` | `v002 · контроль` | `КОНТРОЛЬ` |
| `r4d-music-rondo-alla-turca-rev2-01` | `Rondo alla turca` | `Классика · v002 контроль` | `КОНТРОЛЬ` |
| `r4d-music-mountain-king-rev2-slice-01` | `В пещере горного короля` | `Оркестровый v002 контроль` | `КОНТРОЛЬ` |

Два Mozart различаются в обеих видимых строках, два Jingle — в строке стиля. Старый `Rondo alla turca` никогда не сокращается до `Моцарт`; так он не смешивается с двумя Astra-уровнями.

Первое открытие без сохранения выбирает `Щедрик · Индастриал-метал`. При следующем открытии восстанавливается последний выбранный stable identity. `Щедрик` не перетирает реальный saved selection.

## 3. LevelPicker

`Выбрать уровень` открывает modal sheet поверх setup/pause, но не игровой bottom control. На 390 px список показывает 7–8 строк, на 320 px — 6; остальное доступно вертикальным scroll. Header и текущая строка не прокручиваются.

Каждая строка: 52–60 px, radio/selected frame, title, style, `НОВЫЙ/КОНТРОЛЬ`, optional `ГОТОВО` cache badge. Весь row — один target. Не использовать два select с одинаковым `Mozart` или `Jingle Bells`.

При выборе:

- в setup: закрыть picker, обновить SelectedLevelCard; Start остаётся явным отдельным действием;
- на паузе: показать `Новый прогон: {title} · {style}` и действия `Подготовить новый уровень` / `Остаться здесь`;
- на summary: перейти к setup выбранного уровня; если пакет готов, Start copy `Начать` без подготовки-заглушки.

## 4. Start, preparation и failure

Primary copy до первого запуска: `Подготовить и начать «Щедрик»`. Для длинных названий на 320 px кнопка использует две строки, min-height 54 px.

Preparation остаётся на setup surface; игра не открывается до готовности всех обязательных ресурсов. Exact status:

- `Готовим «Щедрик» · Индастриал-метал`;
- phase rows: `Партия игрока`, `Сопровождение`, `Карта темпа`, `Арт v002`;
- count только если он реальный: `31 / 44`; иначе spinner + exact phase, без fake percent;
- footer: `Игра откроется, когда пакет будет готов.`

Cached state: `✓ Пакет готов · повтор без загрузки`. BPM/layout change не запускает package preparation. Level change готовит только missing resources нового stable identity.

Failure:

> `Не удалось подготовить «Jingle Bells» · Вестерн → сёрф-рок.`
>
> `Партия игрока: недоступен обязательный ресурс.`

Actions: `Повторить` и `Выбрать другой уровень`. Другие сохранённые настройки и готовые пакеты не очищаются. Ошибка не перекрывает весь экран красным и не открывает gameplay с пустыми плашками.

## 5. Active game и Continue

Active HUD показывает title в первой строке и style/tempo во второй. Ellipsis разрешён только после различающей части; например `Моцарт · Турецкий марш` + `Пауэр-метал · 100% исходного темпа` остаются различимы.

`ПУЛЬТ` сохраняет rev3 contract: target 54×58 px, 48×48 px на узком экране, input fence до lane hit-test. Никаких нижних игровых кнопок.

`Продолжить`:

- продолжает ту же попытку с applied state и той же музыкальной позиции;
- останавливает preview;
- не применяет layout draft;
- не превращается в игровую ноту;
- при смене уровня заменяется явным `Подготовить новый уровень`, потому что это новый прогон.

## 6. Scope и A→B→A

`УСТРОЙСТВО`: линия касания, visual warning/скорость, master, визуальные эффекты. Эти значения не меняются при song switch.

`ЭТОТ УРОВЕНЬ · {short identity}`: tempo scale/BPM, applied/draft layout, layout preset, mix solo/backing, supported package parameters и preview selection.

Visible restored feedback:

> `✓ Восстановлены настройки «Щедрик»`
>
> `Темп 108% · Мой: попеременно · соло/сопровождение 58/72`

Не писать `сброшено`. После A→B→A:

- A возвращает свои per-level values и applied/draft identities;
- B остаётся сохранённым отдельно;
- line/visual warning/master/effects остаются общими;
- два Mozart и два Jingle не используют общий save key;
- reload восстанавливает последний level и его state.

Autosave feedback: `✓ Сохранено автоматически · сейчас`. Save button не добавляется.

## 7. Existing Game controls

В табе `Игра` сохраняются существующие controls и semantics:

- tempo: для Astra `100% исходного темпа`; secondary local anchor `≈ 118 BPM в текущем такте`, если вычислен; карта темпа не заменяется одним BPM;
- visual speed: `3.1 s · появление → линия`, независимо от tempo;
- hit line: `71% · {actual px}`, одно значение для guide/geometry/hit-test;
- master/solo/backing mix;
- только фактически поддержанные release/space/effect controls;
- visual feedback reduction никогда не скрывает tile/hold/miss states.

Tempo preset chips для Astra: `80% / 100% / 110% / 125%`. Для legacy v002 остаются реальные BPM chips пакета. UI не показывает одновременно percentage и BPM как две независимые tempo ручки.

## 8. Layout tab — real rules

Порядок controls в scroll content:

1. `Частота действий`: target actions/beat + projected range.
2. `Размер музыкальной группы`: max notes + max span in beats.
3. `Чередование рук`: free/prefer/strict + max same-hand series.
4. `Повтор в той же колонке`: min ms + local-beat equivalent.
5. `Перенос внутри руки`: min ms + local-beat equivalent.
6. `Доступные колонки`: fixed ownership `L 1–2 / R 3–4`.
7. `Внутри руки`: stay/switch preference.
8. `Двойные события`: off/on + max target share.
9. `Специальные hold`: off/on + max target share.

Long ordinary notes remain ordinary when hold is off. Every hard limit is labelled `ОГРАНИЧЕНИЕ`; preferences are labelled `ПРЕДПОЧТЕНИЕ`. Projected values use `ПРОГНОЗ`, never `ФАКТ`.

Layout state model:

| State | Copy | Continue | Rebuild |
|---|---|---|---|
| applied | `✓ ПРИМЕНЕНО` | current attempt | hidden |
| pending-valid | `● ЧЕРНОВИК · НЕ ПРИМЕНЁН` | last-valid | `Перестроить и начать заново` |
| pending-conflict | `КОНФЛИКТ · НЕ ПРИМЕНЁН` | last-valid | disabled |
| building | `ПЕРЕСТРОЕНИЕ · {phase}` | disabled until atomic result | disabled |
| failed | `Не удалось перестроить · рабочая раскладка сохранена` | last-valid | `Повторить` |
| unavailable | `НЕДОСТУПНО ДЛЯ ЭТОГО НАБОРА` | applied | replaced by reason/action |

Applied facts card title is exact: `ФАКТ ПОСТРОЕННОЙ РАСКЛАДКИ`. It shows total actions, mean actions/s, maximum burst + bar/time, L/R counts, max same-hand series, same-lane repeats/transfers, double events, holds/max occupied interval, layout identity, algorithm version and seed. These are description, not human-playability certification.

Pending valid uses `ПРОГНОЗ ПО ЧЕРНОВИКУ` with a range; facts remain the last-valid card until rebuild succeeds.

## 9. Concrete conflict and unavailable

Conflict shown in state sheet:

> `Конфликт: строгое чередование невозможно.`
>
> `Включены только дорожки 1–2; обе принадлежат левой руке. Ничего не изменено автоматически.`

Suggestion `Включить 3–4` is a button, not an automatic mutation. Draft stays. Below it:

> `Продолжает действовать: Щедрик · Доступный старт v1`

with last-valid facts. `Continue` uses it.

Unavailable example for legacy preset:

> `Недоступно: v002 контроль хранит точную сохранённую раскладку и не перестраивается новым алгоритмом.`

Action `Создать изменяемый набор` copies musical inputs/rules into a new draft only if Builder can do so without regenerating/overwriting v002. Otherwise show only reason and allow other presets. Grey alone is never the explanation.

Tempo/layout incompatibility names both values and exact segment, for example: `При 125% перенос ≥420 ms не помещается в локальный интервал 384 ms · такт 24`. Do not silently change tempo or limit.

## 10. Aligned preview

Tab `Звук` contains one `Быстрая проба` card. Game stays intentional-paused. Four modes share one exact range:

- `Оригинал` — source/reference fragment;
- `Соло` — explicitly labelled `эталонное автоисполнение`, not player input;
- `Сопровождение`;
- `Вместе`.

Header: `Фраза: тема и тяжёлое возвращение · 0:18.200–0:30.200`. Four alignment rows share the same left and right anchors. Silence before a stem entry remains silence; each row must not trim independently to its first audible sample.

Controls are 2×2 on 320 px, each ≥44 px. Playing copy: `■ Вместе`. Status: `Preview: вместе · 0:06.4 / 0:12.0`. Switching fades/stops the old mode before starting the new one at the same range start. `Continue` stops preview before game transport resumes.

Loading names level/mode/resource: `Щедрик · соло · подготовка 12 / 18`. Other cached modes and Continue remain usable. Failure affects that mode only and preserves intentional pause.

## 11. Fast replay and transition

Summary primary: `Ещё раз`. It restarts the same level with the same applied layout and values; cached resources are reused. Secondary: `Другой уровень`. Supporting fact: `Пакет готов · повтор без загрузки`.

Pult can also expose `Начать этот уровень заново` below current-level identity. It is not sticky and requires compact confirmation if current attempt has progress: `Начать заново с 0:00?`.

No global Home, campaign map, progression locks, stars or “level complete” economy are introduced.

## 12. Sizes, overflow and accessibility

| Element | 390×844 | 320×700 |
|---|---:|---:|
| page/shell gutter | 8 px | 6 px |
| top launcher | 54×58 | 48×48 |
| sticky Continue | ≥100×44 | ≥96×42; extend target to 44 via header hit-area |
| picker row | ≥58 px | ≥54 px |
| ordinary control row | ≥44 px | ≥42 px; precision input remains |
| preview mode | ≥44 px | ≥44 px |
| primary Start/Retry/Rebuild | ≥52 px | ≥52 px |

Shell and picker own vertical scroll; no page horizontal scroll. Header/Continue and tabs remain sticky. On <360 px two-column setting rows stack; facts may stay 2×N. Long song/style copy wraps to two lines in picker, but active HUD ellipsizes only after visible distinguishing style.

Visible focus: 2 px brass ring + 2 px dark gap. State uses icon + copy, never color alone. `aria-live=polite` for preparation/autosave/restored/preview; current-action conflict/failure may be assertive. Modal picker and pult fence all pointer/keyboard events from lanes. Reduced motion removes panel motion but not loading facts/state visibility.

## 13. Builder acceptance

1. Exactly nine distinct rows and save identities; first-run default is Shchedryk, saved return wins later.
2. Two Mozart, two Jingle and legacy Rondo remain distinguishable at 320 px.
3. Start names the selected level; preparation names exact package/phase and gameplay opens only when ready.
4. Active game remains portrait four-lane v002 with top PULT and no lower game buttons.
5. Pult freezes the attempt; Continue preserves position/applied state and never consumes a lane input.
6. A→B→A and reload restore per-level values while device values remain unchanged.
7. Applied/pending/conflict/building/failed/unavailable remain distinct; last-valid facts survive conflict/failure.
8. All nine layout rule groups are real controls; projected and achieved numbers are labelled differently.
9. v002 control layout is not regenerated or overwritten.
10. Preview Original/Solo/Backing/Together uses one aligned range and never advances gameplay.
11. Same-level replay reuses ready resources; different-level transition prepares only missing resources.
12. 320×700 has no horizontal scroll, hidden primary action or ambiguous truncated identity.

## Known limitations

- Mock values are concrete communication data, not output of a finished rev5 layout/audio pipeline.
- The handoff does not specify audio implementation, algorithm ranges or source licensing decisions.
- It references existing v002 art; no generated rev5 artwork is claimed.
- Visual taste, musical quality, physical two-thumb comfort and desire to replay remain Max’s judgment.
