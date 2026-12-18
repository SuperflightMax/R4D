# MUSIC-PERFORMANCE-01 rev6 — Builder specification

Canonical inputs were read in full:

- rev6 card: `c6f9bc0f006efb2260196a164cd6c7cb75fee6c2`, `orders/music-performance/MUSIC-PERFORMANCE-01.md`, blob `0b2c74d5e1245ebe3d1dcb03cad4d53421693b94`;
- Product brief: `2ee3dccc61075a0c1639ccd25ced227d60094974`, `work/requests/MUSIC_PERFORMANCE_01_V009_DIFFICULTY_PRODUCT_REVIEW.md`, blob `5d2016283720f20639bc106070a2948065e8bcf0`.

This handoff is a bounded extension of the accepted v002/v009 visual world. Portrait, four lanes, tappable plaques, rhythm line, visual-speed semantics, top `ПУЛЬТ`, intentional pause and existing detailed controls remain. Runtime semantics belong to Product Builder. Musical pleasure, physical-phone playability and artistic acceptance remain Max’s judgment.

## 1. Chosen layout

One `DifficultyBlock` contains three stacked horizontal ten-detent sliders:

1. `Частота плашек`;
2. `Работа пальцев`;
3. `Темп музыки`.

Each row contains a title, one large integer `1–10`, a 44 px-high track hit area, ten visible detents and one short factual metrics line. The header contains `Сложность`, `Двигать вместе` and linked/unlinked state. Tempo contains an explicit `100%` origin marker on the detent supplied by the package calibration.

The component is identical in data and control order in both placements:

```text
Setup scroll
├─ level identity / existing setup controls
├─ DifficultyBlock
├─ Ручная донастройка
└─ Start

Pult / Игра / first scroll block
├─ applied/draft scope row
├─ DifficultyBlock
├─ apply consequence and actions
└─ existing detailed controls below
```

No bottom gameplay buttons are introduced. The active game keeps only the existing top `ПУЛЬТ` launcher.

## 2. Geometry and tokens

All values are CSS pixels at device CSS resolution.

| Token | 390×844 | 320×700 | Rule |
|---|---:|---:|---|
| outer setup gutter | 14 | 10 | page owns vertical scroll; no horizontal scroll |
| Pult shell inset | 7 | 6 | existing full-height pause overlay |
| card padding | 12 | 10 | one card, not three separate panels |
| card radius | 14 | 12 | 1 px blue-grey border |
| header minimum height | 44 | 44 | includes link toggle |
| axis row | 112–120 | 82–88 compact | three rows are simultaneously visible |
| slider hit band | 44 | 44 | tap and drag map to nearest integer detent |
| visual track | 5 | 4 | never the only hit target |
| large value | 40×38, 28 px type | 32×32, 24 px type | integer only; no decimals |
| linked toggle | ≥112×44 | ≥88×44 | full label is target |
| ordinary action | ≥44 | ≥44 | label may wrap to two lines |
| Start / restart | ≥54 | ≥52 | full width inside scroll |
| gap between cards/actions | 7–12 | 7–10 | use existing Pult rhythm |
| body copy | 11–12 px | 11 px | metadata minimum 10 px |
| focus ring | 2 px brass + 2 px gap | same | visible over every state |

Palette reuses the current world: deep navy surfaces, blue-grey borders, mint for applied/linked, brass for draft/100%/rebuild, muted amber for recoverable conflict. Do not introduce full-screen red alarm. State always has text and shape in addition to color.

At 320 px, the track’s usable width should remain at least 252 px. Ten positions therefore sit about 28 px apart. The full 44 px row is the touch hit band: pointer down snaps to the nearest detent, drag updates on every crossed detent, and pointer up commits the draft. Do not require touching the 4 px rail or the thumb itself.

## 3. Data contract

Store independently per stable song ID:

```ts
type QuickDifficulty = {
  frequency: 1|2|3|4|5|6|7|8|9|10;
  fingerWork: 1|2|3|4|5|6|7|8|9|10;
  musicTempo: 1|2|3|4|5|6|7|8|9|10;
  linked: boolean;
  lastManualAxis: "frequency" | "fingerWork" | "musicTempo" | null;
  manualProfile: {
    frequency: boolean;
    fingerWork: boolean;
    musicTempo: boolean;
  };
  calibrationIdentity: string;
  layoutIdentity: string;
}
```

Keep two records while Pult is open:

- `applied`: the state currently driving the paused attempt;
- `draft`: editable values and link state.

`lastManualAxis` changes only from an actual user adjustment of a quick slider or its equivalent accessible input. Programmatic linked synchronization, restore, reload and package preparation must not change it.

Draft never overwrites applied save data until the explicit apply action succeeds. The link flag can be saved with applied values without forcing layout rebuild; divergent relink values stay draft until applied.

## 4. Axis meanings and metrics

### Частота плашек

Changes the number of distinct musical moments assigned to the player. It does not change tempo, hand coordination profile, hit window or plaque readability.

Metrics copy format:

`{moments} моментов · {presses} нажатий`

Count distinct time moments separately from physical presses. Example: 40 moments containing five two-note pairs is `40 моментов · 45 нажатий`, not 45 moments.

### Работа пальцев

Keeps the same selected moments and timing while changing lane/hand coordination: transfers, same-hand series, repetitions and true two-note pairs. It does not add moments or change tempo.

Compact metrics copy:

`{pairs} пар · серия рукой ≤{maxSeries}`

Detailed facts may remain in the existing `Плашки` controls below.

### Темп музыки

Scales the authored tempo map while preserving musical pattern, lane assignment, pitches and authored swing. It is not visual speed and does not move the hit line.

Metrics copy:

`{percent}% исходного · ≈{localBpm} BPM`

Local BPM is secondary and only shown when calculated. The package provides the exact detent that equals source `100%`; mark it above the rail and keep it one-tap selectable. Do not hardcode step 6 across all nine levels.

Metrics shown in the state sheet are concrete communication examples, not claimed output from a finished calibration pipeline.

## 5. Linked interaction

First entry for a song without saved difficulty uses linked mode. It must not replace a previously saved manual set.

While linked, dragging any axis live-updates all three on every crossed detent. A drag of Frequency to 7 presents `7 / 7 / 7` before pointer up. The moving axis remains the actual `lastManualAxis`; the two programmatically synchronized axes do not become last.

Unlink preserves all current values. Example:

```text
linked 7 / 7 / 7
→ toggle off
unlinked 7 / 7 / 7
→ player moves Tempo to 4
draft 7 / 7 / 4; lastManualAxis = musicTempo
```

For divergent values, the off-state header must show a relink preview before activation:

```text
Если включить связь
Вместе: 4 / 4 / 4
Последним вручную: Темп музыки · 4
```

Activating link synchronizes to that value and produces draft `4 / 4 / 4`. It does not apply, rebuild or resume gameplay. If `lastManualAxis` is unavailable in migrated data, use the last axis with an explicit persisted user timestamp; never silently choose the largest value.

## 6. Manual tuning

If detailed controls differ from the exact quick-step calibration, show `Ручная донастройка` without rounding the actual values to a step.

The block still displays the nearest semantic quick position, but it must not claim that this integer is the complete applied profile. Add accessible description:

`Есть ручная донастройка. Движение быстрой шкалы заменит ручной профиль этой оси.`

Moving one unlinked quick slider replaces detailed/manual values only for that axis in the draft. Moving a linked slider replaces all three manual axis profiles in the draft. Opening Pult, reload and Continue alone never round or replace them.

## 7. Setup behavior

Pre-Start changes are immediate setup selections. `Start` atomically applies the selected values and prepares only genuinely missing difficulty/layout resources. BPM-only selection must not reload the musical package.

At 320×700:

- initial document scroll remains at zero;
- the DifficultyBlock can extend below the initial viewport;
- one natural vertical swipe on free setup/card space reaches the full Start button;
- Start is not fixed, does not overlay a slider and remains at least 52 px high;
- horizontal document overflow is forbidden;
- range drag must use `touch-action: pan-y` only with a deliberate horizontal threshold, or a pointer strategy that preserves vertical page scroll until horizontal intent is established.

Recommended gesture arbitration: before 8 px total movement, keep the pointer undecided; if vertical displacement exceeds horizontal displacement, release capture to page scroll; otherwise begin slider drag. A simple tap selects the nearest detent.

## 8. Pult behavior and action copy

Pult remains an intentional-pause overlay. Opening it freezes gameplay, accompaniment, plaque movement and music transport. The DifficultyBlock is the first scroll content in tab `Игра`; existing detailed controls follow below.

### Applied

Status: `✓ ПРИМЕНЕНО`.

`Продолжить` resumes the same attempt and same position with applied values.

### Tempo-only draft

If only `musicTempo` differs from applied:

- status: `● ЧЕРНОВИК · ТОЛЬКО ТЕМП`;
- consequence: `Позиция {time} и раскладка сохранятся.`;
- primary action: `Продолжить с темпом {step}`;
- Cancel: `Отменить черновик`.

The primary action atomically applies tempo and resumes at the same musical position. It must not catch up missed transport time, reset plaques or change their lane/pitch assignment.

### Frequency/finger-work draft

If Frequency or Finger Work differs from applied:

- status: `● ЧЕРНОВИК · НУЖНА ПЕРЕСТРОЙКА`;
- primary: `Перестроить и начать заново`;
- secondary: `Продолжить с {applied values}`;
- Cancel: `Отменить черновик`.

Only the primary action applies the whole draft and starts the attempt from 0:00 after a successful atomic rebuild. Header Continue must resume applied state, not silently apply the draft. The state sheet makes this distinction visible.

Toggling `Двигать вместе` without changing values requires no restart. Relinking divergent values may alter frequency/finger-work draft, so the resulting values follow the same rebuild rule.

### Cancel

Cancel restores applied values, applied link state and manual-profile flags, then leaves the player paused at the same position. It does not erase the saved per-song record.

## 9. Conflict and last-valid

Validate the full three-axis combination, never one slider in isolation. An incompatible combination remains a draft and shows:

1. requested values;
2. factual reason naming the involved axes/resource;
3. nearest valid suggestion;
4. unchanged last-valid applied values.

Concrete state-sheet example:

```text
Черновик 9 / 10 / 4
Пары не помещаются в выбранный рисунок.
Работа пальцев 10 требует 9 пар; при частоте 9 в этой фразе доступны 7.
Ближайший рабочий: 9 / 8 / 4
Продолжает действовать: 7 / 7 / 4
```

`Применить предложение 9 / 8 / 4` is an explicit button. Showing the suggestion must not mutate draft or applied. Conflict uses muted amber border/copy, not a red full-screen alarm. Rebuild remains disabled with a text reason; Continue remains available on last-valid.

The actual nearest-valid computation and factual reason come from the layout validator. Do not hardcode the example as universal content.

## 10. Preparing, disabled and error

Preparing names song, values and real phase:

`Готовим сложность 8 / 8 / 4 · Щедрик · фраза 6 из 9`.

Do not show fake percentage. A real phase count or indeterminate progress is acceptable. Explicitly say `Пакет музыки уже готов` when only a layout profile is being built.

Disabled step copy names its scope:

`Недоступно: профиль ступени Работа пальцев 10 ещё не подготовлен для «Щедрик».`

Failure copy:

`Не удалось подготовить 8 / 8 / 4. Фраза 6: не найдено допустимое распределение пар. Применённые 7 / 7 / 4 сохранены.`

Actions: `Повторить` and `Вернуться к 7 / 7 / 4`. Do not clear other songs, manual tuning or cached music resources.

## 11. Save, A→B→A and reload

Autosave applied values by stable song ID; there is no Save button. Persist:

- three applied integers;
- link state;
- last manual axis provenance;
- calibration and layout identities;
- detailed/manual tuning and its per-axis flags.

A→B→A restores A’s own values. Reload restores the last selected song and its applied state. A draft never overwrites applied on background, reload or navigation. Visible restore feedback:

`✓ Восстановлено для «Щедрик»: 7 / 7 / 4 · связь выкл. · ручная донастройка`.

## 12. Accessibility

- Use three individually named range controls, not one composite canvas.
- `aria-valuemin="1"`, `aria-valuemax="10"`, integer `aria-valuenow`, and `aria-valuetext` with axis name plus factual metrics.
- Arrow keys change one detent; Home/End choose 1/10. In linked mode, announce the resulting triple once, not three competing live messages.
- Toggle accessible name: `Двигать три параметра сложности вместе`; description includes relink target while divergent.
- `aria-live="polite"` for applied/draft, restore and preparation. Conflict/error can use one assertive announcement when it first appears.
- Focus returns to the moved axis after apply failure and to Continue after successful tempo-only apply.
- Reduced motion removes rail glow/transition, not values, detents, states or progress facts.
- Metrics are supplementary: the large integer and axis title remain the primary readable values.
- Do not label 10/10/10 “comfortable”, “playable” or “expert-approved” before a physical-phone human test.

## 13. Required transitions

| From | Event | Result | Game transport |
|---|---|---|---|
| linked 7/7/7 | unlink | 7/7/7 unlinked | unchanged |
| unlinked 7/7/7 | user sets Tempo 4 | draft 7/7/4, last axis Tempo | paused/setup |
| unlinked 7/7/4 | toggle link | preview then draft 4/4/4 linked | still paused |
| applied 7/7/7 | Pult tempo→4 | tempo-only draft | paused at same position |
| tempo-only draft | Continue | applied 7/7/4 | resumes same position |
| applied 7/7/4 | frequency/fingers→8/8 | draft 8/8/4 | paused; last-valid remains |
| layout draft | rebuild succeeds | applied 8/8/4 | restarts at 0:00 |
| layout draft | Cancel | applied 7/7/4 restored | paused at same position |
| conflict 9/10/4 | show suggestion | no value changes | paused; last-valid remains |
| conflict | apply 9/8/4 suggestion | valid draft 9/8/4 | still paused until rebuild |
| any applied | A→B→A / reload | exact A state restored | new setup/intentional pause as applicable |

## 14. Builder acceptance

1. The same block and axis order appear before Start and first in Pult.
2. All three titles, integers and link control are visible together at 320×700 and 390×844.
3. Each slider has ten deterministic integer detents, a 44 px hit band and keyboard support.
4. The `100%` marker comes from package calibration and stays one-tap selectable.
5. Linked dragging updates all axes live; unlink preserves values; relink uses the last player-changed axis and previews its target.
6. Manual detailed values are not rounded on Pult open; quick movement replaces only the affected axis/axes in draft.
7. Tempo-only Continue resumes the same position; frequency/finger changes require explicit rebuild and restart.
8. Cancel returns exact applied values/link/manual flags and position.
9. Conflict never silently changes another axis and always preserves last-valid with a separate nearest-valid action.
10. A→B→A and reload restore per-song applied state; draft cannot overwrite it.
11. Start is reachable by natural touch scroll at 320×700 without fixed overlay or horizontal overflow.
12. Pult remains a fenced intentional pause; no lower gameplay buttons or lane hit targets are added.

## Known limitations

- The state sheet uses illustrative calibration and factual metric values; Product Builder must bind actual package-specific mappings and validator output.
- It does not define the layout-generation algorithm, audio pipeline or physical-phone performance limits.
- Browser-sized evidence cannot certify real Android gesture arbitration, two-thumb comfort or 10/10/10 human playability.
- Existing v002/v009 art is referenced; no new art generation or redesign is claimed.
