# MUSIC-PERFORMANCE-01 rev3 — mobile control-panel handoff

Канон прочитан полностью: `65f313726394d621d62d92b0ef4d05d478757695`, `orders/music-performance/MUSIC-PERFORMANCE-01.md`, blob `996b9a344a7a6b26b969ccf8ef87bded37191340`, редакция 3 от 7 декабря 2026.

Это один конкретный UI-handoff внутри принятого pixel-art мира v002. Он не меняет четыре дорожки, плашки, feedback-язык или игровой принцип; не создаёт дизайн-систему и не означает художественного принятия Max. Product Builder остаётся единственным writer `runtime/`.

## 1. Выбранная структура

Активная игра получает только `ControlLauncher` в правой части верхнего HUD. Нажатие сначала синхронно переводит session/transport в intentional pause, затем открывает полноэкранный `PauseControlShell`. Никаких нижних фиксированных игровых кнопок не появляется.

```text
ActiveGame
├─ GameHUD
│  ├─ TrackIdentity
│  └─ ControlLauncher
├─ FourLanePlayfield (v002, unchanged)
└─ RhythmGuide (v002 geometry, value may change live)

PauseControlShell (input fence over the game)
├─ StickyHeader
│  ├─ PauseKind + LogicalPosition
│  ├─ Title
│  └─ Continue
├─ TabList: Game | Layout | Sound | QA
└─ ScrollViewport
   ├─ ScopeBadge: DEVICE or THIS SONG
   ├─ Applied/Pending/Conflict/Loading status
   ├─ Section controls
   ├─ Inline facts / reason / feedback
   └─ Non-sticky section actions
```

`Continue` — единственное постоянное действие внутри пульта и находится сверху. `Rebuild`, reset, snapshot, preview и QA-step располагаются по месту в scroll content. Это исключает визуальную подмену игровых кнопок нижней панелью.

## 2. Размеры и overflow

| Element | 390×844 | 320×700 | Behavior |
|---|---:|---:|---|
| `ControlLauncher` | 54×58 px | 48×48 px | top-right HUD; ≥8 px от края/safe-area |
| Pause shell inset | 8 px | 6 px | shell остаётся над затемнённым v002 world |
| Sticky header | 66 px | 56–59 px | title ellipsis, `Continue` не сжимается |
| `Continue` target | ≥96×44 px | ≥88×42 px | top-right; доступен при pending/conflict, использует applied state |
| Tabs | 4× equal width, 44 px high | то же | без horizontal scroll; labels `Игра`, `Плашки`, `Звук`, `QA` |
| Ordinary row target | ≥44 px | ≥42 px | slider rail получает полный row hit area |
| Compact chip | ≥32 px high | ≥30 px high | только вторичное действие, не primary navigation |
| Content gutter | 10 px | 7 px | controls stack below 360 px; no horizontal scroll |
| Section gap | 8 px | 6 px | conflict/feedback остаются рядом с source control |

Shell использует `height: calc(100dvh - 2*inset - safe-area)` и собственный vertical scroll. Header и tabs sticky; actions внизу страницы не sticky. При клавиатуре/textarea viewport сжимается, текущий field прокручивается над клавиатурой. На ширине <360 px двухколоночные setting rows становятся одной колонкой; только компактные facts могут оставаться 2×N.

Фокус после открытия: заголовок shell, затем `Continue`, tabs, content. При закрытии фокус возвращается на `ControlLauncher`. `Escape` на desktop эквивалентен `Continue`, только если нет несохранённого import-confirm dialog; он не эквивалентен rebuild.

## 3. Active-game launcher

Exact visible copy: `ПУЛЬТ`. Accessible name: `Открыть пульт и поставить игру на паузу`.

- Не использовать старый знак `Ⅱ`: он читается как pause, но не объясняет доступ к control panel.
- Иконка — три коротких brass/teal/violet slider stems в существующем observatory языке; это CSS/markup treatment, не новый art pipeline.
- `pointerdown` на launcher останавливает propagation до lane hit-test. Сначала session pause, затем UI open; launcher никогда не вызывает игровое событие.
- Launcher скрыт на summary и setup screen; видим только в активной попытке.
- Во время перехода `pause-requested` launcher показывает локальный spinner и блокирует повторное нажатие максимум до подтверждения pause. Игра не продолжает logical time в этот промежуток.

## 4. Intentional pause против system interruption

`intentional-pause`:

- открывает полный control shell;
- показывает `ПАУЗА · {logicalTime} s` и `Продолжить`;
- разрешает settings, preview, rebuild, snapshot и вход в diagnostic pause;
- preview использует отдельный transport, session logical time остаётся неизменным.

`system-interrupted`:

- сохраняет существующий v002 interrupted sigil/veil;
- copy: `Игра приостановлена системой` / `Вернитесь, чтобы продолжить`;
- не открывает settings автоматически;
- после возвращения предлагает `Продолжить` и отдельно `Открыть пульт`.

При открытии пульта во время hold: UI показывает event note `Hold #… прерван паузой · без промаха`; никакого success bloom. Два активных pointer contacts очищаются как session interruption, не как empty tap или miss.

## 5. Applied, pending rebuild и last-valid

Единый state contract:

| State | Badge/copy | Continue | Rebuild |
|---|---|---|---|
| `applied` | `✓ ПРИМЕНЕНО` | продолжает с текущими значениями | скрыт |
| `pending-valid` | `● НЕ ПРИМЕНЕНО` + `Требуется перестроение` | возвращает к последней рабочей раскладке | enabled: `Перестроить и начать заново` |
| `pending-conflict` | `КОНФЛИКТ · НЕ ПРИМЕНЁН` | возвращает к last-valid | disabled с конкретной причиной |
| `rebuild-loading` | `ПЕРЕСТРОЕНИЕ…` + progress/phase | disabled до атомарного результата | disabled |
| `rebuild-failed` | `Не удалось перестроить` | last-valid остаётся доступной | `Повторить` после причины |

Layout controls пишут только в `draftLayoutSettings`. `appliedLayoutSettings`, layout identity и факты меняются одним атомарным commit после успешного build. Не заменять last-valid частичным результатом.

Concrete conflict из state sheet:

> **Конфликт: строгая смена рук невозможна.** Включены только дорожки 1–2, обе принадлежат левой руке. Ничего не изменено автоматически.

Suggested action отображается как предложение `Включить 3–4`, но не запускается без tap. `Перестроить и начать заново` disabled. Ни alternation, ни lane selection UI не изменяются молча.

Под конфликтом всегда видна карточка `Продолжает действовать: {last-valid preset}` и её achieved facts. `Continue` при pending/conflict не discards draft; он закрывает shell, оставляет draft на следующий вход и продолжает applied layout.

## 6. Layout controls и achieved facts

### Controls

1. `Частота действий`: target actions per beat, numeric + slider; рядом прогноз диапазона, но не achieved fact до build.
2. `Размер группы`: max notes and max span in beats — два независимых inputs.
3. `Чередование рук`: `свободно / предпочитать / строго`; отдельный `Макс. серия одной рукой`.
4. `Повтор в колонке`: minimum ms + computed beats at current BPM.
5. `Перенос внутри руки`: minimum ms + computed beats at current BPM.
6. `Доступные колонки`: four checkboxes with fixed ownership `L:1–2`, `R:3–4`.
7. `Оставаться / переходить`: three-position preference inside each hand.
8. `Двойные события`: off/on + max target share; hidden share field when off.
9. `Специальные hold`: off/on + max target share; explicit note `длинные обычные ноты остаются обычными`.

Ranges are Builder/algorithm contracts, not physiological claims. Every numeric control has input, unit, min/max and reset-to-applied affordance. Disabled states expose a visible reason below the control; grey alone is insufficient.

### Achieved facts after successful build

Always identify `ФАКТ ПОСТРОЕННОЙ РАСКЛАДКИ`, not convenience certification:

- total actions;
- mean actions/s at current BPM;
- maximum short burst actions/s and the exact bar/time segment;
- left/right action counts;
- maximum actual same-hand series;
- same-lane repeats and within-hand transfers;
- double-event count/share;
- hold count/share and maximum occupied-hand interval;
- layout identity, algorithm version and seed if present.

If build is impossible, do not show projected numbers as facts. Show `Факты не рассчитаны: черновик конфликтует`; keep last-valid fact card separately.

## 7. Presets, custom, reset, autosave

Preset row exact labels:

- `v002 контроль` — immutable exact v002 chart; subtitle `точная сохранённая раскладка`;
- `Спокойный` — one supplied meaningful start set;
- current named custom, example `Мой: руки 1×1`.

Selecting a start set copies its values into draft. It does not rebuild until explicit action. v002 control is loaded by its stored layout identity, not regenerated through rev3 algorithm.

Autosave has no Save button. Feedback: `✓ Сохранено автоматически · сейчас`. Persist draft and applied separately, plus last selected song.

Reset affordances:

- control-level: `Вернуть применённое`;
- section-level: `Сбросить этот раздел` → inline confirmation naming scope;
- custom preset reset never changes global device settings;
- `v002 контроль` cannot be overwritten/renamed/deleted.

## 8. Global vs per-song

Every section begins with one scope badge.

`УСТРОЙСТВО`:

- hit-line height;
- visual warning time/speed;
- master volume;
- visual effects amount/on-off.

`ЭТО ПРОИЗВЕДЕНИЕ · {song}`:

- BPM;
- applied/draft layout, preset and achieved facts;
- solo instrument/timbre and supported musical parameters;
- solo/accompaniment balance;
- supported spatial/release settings attached to the package.

On A→B→A, global controls remain fixed and A restores its per-song values. Copy after switch: `Восстановлены настройки «Mountain King»`; do not use reset language.

## 9. Game controls

### BPM

Label `BPM`; numeric input + continuous slider + quick chips `72 / 96 / 120 / 132`. Applied live on pause. Supporting copy: `Музыкальный темп · высота звука не меняется`. After apply: `Будущие события перепланированы от 17.250 s`; past timing facts remain unchanged.

If BPM violates applied layout intervals: show warning `При 132 BPM перенос 420 ms больше доступного интервала в такте 9`. Do not silently rebuild; Continue remains allowed with an explicit warning if the runtime contract allows it, otherwise tell why it is disabled.

### Visual speed

Label `Визуальная скорость`; primary unit seconds from appearance to hit line, example `2.4 s`. Never show BPM-equivalent. Range proposal `1.2–4.5 s`, step `0.1 s`; scope device. Supporting copy: `Появление → линия · независимо от BPM`.

### Hit line

Label `Линия касания`; show percent and actual runtime CSS px together: `71% · 599 px` at 390×844; `71% · 497 px` at 320×700. Range proposal `58–78% viewport height`, step `1%`. Live preview moves the actual guide, plaque judgement geometry and hit-test parameter together. If safe-area changes the computed coordinate, display the post-safe-area real px, not nominal design px.

### Mix and effects

- Master, solo and accompaniment: 0–100, with mute at zero and no fake boost past engine capability.
- Two actual solo timbres/packages exposed by their real names.
- Only working package parameters shown. Example state-sheet copy `Пространство · Комната 18%`; do not call it a concert hall unless its implementation is one.
- Visual reactions: 0–100 or off/reduced/full presets; tiles and essential hold/miss state never disappear.

## 10. Preview while paused

Three 44 px targets: `Соло`, `Сопровождение`, `Вместе`. Selected/playing button uses stop glyph and copy `■ Вместе`. Status line: `Preview: вместе · 0:06 / 0:12`.

- Label above: `Быстрая проба`; supporting copy: `эталонная фраза · игра остаётся на паузе`.
- One preview at a time. Switching stops/fades previous preview, then starts requested stem set from preview start.
- Session clocks, notes, deadlines and accompaniment of the attempt stay frozen.
- `Continue` stops preview before restoring game transport; no overlap or queued preview voices.
- Loading state names resource and progress: `Cello legato · подготовка 12 / 18`. Other cached timbre and Continue remain available. Disabled preview shows reason.

## 11. Snapshot copy/import

Snapshot summary row displays schema, package, layout identity and seed; it copies **applied values by default**. If draft exists, offer explicit secondary action `Копировать черновик` and label it `не применён`.

Exact feedback:

- success: `✓ Скопировано · 2.3 kB · применённые значения`;
- clipboard failure: `Не удалось скопировать. Выделите текст вручную.`;
- compatible import: `Совместимо · изменения ещё не применены` and a diff before confirmation;
- incompatible import: `Несовместимо: нужен schema rev3 и текущий package mountain-v002. Действующие настройки сохранены.`

Import never mutates applied state during parse/validation. Valid import becomes draft; layout portion still requires rebuild. Invalid/unknown fields are named, not ignored silently.

## 12. Manual step QA

Entry lives in QA tab and changes `intentional-pause` to `diagnostic-pause`; it does not open a separate simplified game.

Hierarchy:

```text
DiagnosticPause
├─ MiniPlayfield: four lanes, plaques, guide, held-contact badges
├─ LogicalTime / MusicalPosition / NextEvent
├─ StepControls: +1 frame | Δt input | Step Δt | Next event
├─ HeldContacts: left and right, independent Release
├─ CompactEventLog
└─ Reset case | Replay recording | Snapshot | Ordinary run
```

Exact controls:

- `+1 кадр` with actual frame quantum, example `16.67 ms`;
- `Δt` numeric milliseconds and `Шаг Δt`;
- `След. событие`, with current target `noteOn @ 17.333`;
- left and right held-contact rows, each with pointer/key identity, lane, event and `Отпустить`;
- `Сбросить случай`, `Повторить запись`, `Снимок`, `Обычный прогон`.

Tapping any step button does not release held contacts. Two contacts are state toggles backed by real input/session ownership, not two synthetic taps on each step. A contact row remains visually active until explicit Release, reset or interruption.

Log is newest-last, monospaced, capped visually at 5 rows with vertical scroll. Each row contains logical time, category and identity, e.g. `17.333 AUDIO noteOn motif#42`. Categories: `INPUT`, `STEP`, `STATE`, `AUDIO`, `MISS`, `END`. Log/mini-field use the same session clocks and hit-test as normal run.

Footer limitation copy: `Step проверяет логический порядок, не задержку устройства и не качество звучания.` Step mode does not play an accelerated audio burst by default; listening remains Preview/ordinary run.

## 13. Disabled, conflict, loading and failure

| State | Visual | Required copy behavior |
|---|---|---|
| disabled by dependency | 43% opacity, normal label retained | adjacent reason starts `Недоступно:` |
| conflict | amber left rule + high-contrast panel | names exact values and preserves last-valid |
| error/import incompatible | muted coral panel, no global alarm | states that applied settings were preserved |
| loading | determinate progress if count exists; spinner otherwise | names exact resource/phase; no fake percent |
| success | compact teal confirmation | disappears after 3–5 s but remains in live region |
| applying live | row-local spinner, control temporarily locked | session remains paused; other sections usable |

No red full-screen flash, no shake and no loss-of-progress copy. Conflict is a configuration fact, not player punishment.

## 14. Accessibility and input fence

- `PauseControlShell` is a labelled modal region; all pointer/keyboard events stop before game handlers.
- Visible focus: 2 px `#FFD88B` outer ring + 2 px dark gap.
- Text contrast ≥4.5:1; state never relies on teal/amber alone—badge icon and copy are mandatory.
- Sliders expose label, min/max/step, current value and unit. Plus/minus or numeric input remains available for precision.
- Preview and step buttons have `aria-pressed`/busy states as appropriate; feedback uses polite live region, conflicts/errors assertive only when caused by current action.
- Reduced motion removes panel slide and spinners’ rotation but preserves progress/state.

## 15. Builder acceptance checklist

1. Launcher is reachable at both targets and never hits a lane.
2. Opening shell freezes logical/music/game progression before the first panel interaction.
3. `Continue` restores the same attempt and position without replaying old attacks or preview voices.
4. Live settings show applied immediately; layout changes show pending until atomic rebuild.
5. Concrete conflict retains draft and last-valid, changes no other control automatically.
6. v002 control uses stored v002 chart identity, not rev3 regeneration.
7. Achieved facts are produced only by a successful layout and labelled facts.
8. Global/per-song A→B→A persistence matches visible scope badges.
9. Preview leaves gameplay paused for solo/accompaniment/together.
10. Snapshot success, invalid import and loading/disabled reasons match the copy contract.
11. Step QA can hold two contacts across frame/Δt/next-event steps and logs each crossed event once.
12. 320×700 has no horizontal page scroll, hidden primary action or lower fixed gameplay button.

## Known limitations

- This handoff specifies UI states and copy; Product Builder owns runtime/session/audio semantics and actual algorithm ranges.
- The state sheet uses existing v002 master/sprites by reference and does not add new generated art.
- Values such as `0.35/beat`, `420 ms` and achieved facts are concrete mock data for state communication, not evidence from a completed rev3 algorithm.
- The 390×844 public evidence sometimes captured the world before the art fully appeared, while the 320×700 evidence contains the full v002 art. Builder/QA must verify loaded-state rendering independently; this UI document does not reclassify that runtime evidence.
- Musical quality and visual taste remain Max’s decision; this handoff asserts neither.

