# MUSIC-PERFORMANCE-01 rev3 — UI implementation review

**Вердикт: `NEEDS_PRODUCT_FIX`.**

Проверен фактический Product candidate `089fbda617b62453b50b8a1ba4561bafc30b6800`, runtime subtree `e65f8ff1b9b764eefe24f0892903e8a7e4d1a333`, против canonical rev3 `65f313726394d621d62d92b0ef4d05d478757695` и UI handoff `fac94ab0d4a2e7558ff408f4d7ef1b45f419532b`.

Review выполнялся через реальный `runtime/index.html`, локальный HTTP entry point и headed Chromium/Playwright при viewport 390×844 и 320×700. Это browser viewport evidence на desktop host, **не физический телефон и не mobile human-playability verdict**. Public v001/v002 не изменялись, публикация не выполнялась.

## Существенные расхождения

### UI-01 · 320×700: layout conflict/pending обрезает identity и last-valid

**Severity: product-blocking для заданного narrow target.**

Вкладка `Плашки` создаёт скрытый horizontal overflow, когда показывает полный layout identity. В conflict state `.control-scroll` имеет `clientWidth=291`, `scrollWidth=459`; в валидном pending state — `291/418`. CSS одновременно задаёт `overflow-x:hidden`, поэтому правую часть exact conflict, last-valid identity и предупреждения нельзя ни прочитать, ни горизонтально прокрутить.

Визуально это видно в:

- `evidence/320-layout-conflict.png`;
- `evidence/320-layout-pending-valid.png`.

Reproduction:

1. Открыть candidate на 320×700, начать Mountain King.
2. Нажать верхний `ПУЛЬТ` → `Плашки`.
3. Conflict: выставить `Чередование рук = строго`, оставить только L1/L2.
4. Получить `КОНФЛИКТ · НЕ ПРИМЕНЁН`; `Перестроить…` правильно disabled, но длинные conflict/last-valid строки обрезаны справа.
5. Pending-valid: `Вернуть рабочие`, выбрать `Спокойный`; badge и enabled rebuild появляются, но last-valid identity снова расширяет content за narrow viewport.

Exact implementation evidence:

- `runtime/styles.css:732-734` — у `.layout-conflict`/`.layout-facts` нет `overflow-wrap:anywhere`, `word-break` или containment для длинных identities;
- `runtime/src/app.js:916`, `922`, `925` — полный `currentLayoutIdentity` вставляется в pending/conflict/last-valid;
- `runtime/styles.css` задаёт `.control-scroll { overflow-x: hidden; }`, поэтому overflow превращается в недоступное clipping.

Required Product fix: long machine identities/conflict tokens должны переноситься внутри 320 px (`min-width:0` на grid children + `overflow-wrap:anywhere`/эквивалент), а `.control-scroll.scrollWidth` должен совпадать с `clientWidth` во всех applied/pending/conflict states.

### UI-02 · Manual step не показывает фактические плашки и контактные маркеры в mini-field

**Severity: product-blocking для обязательного manual QA presentation.**

Manual step controls, logical time, next-event, held-contact rows и компактный log работают. Два независимых контакта lane 2/lane 4 сохраняются после `+1 кадр`; clean 320 session показала их как `qa:2`/`qa:3` без console errors.

Но обязательный визуальный state отсутствует: `qa-mini-field` содержит только четыре цифровые hit zones `1/2/3/4` поверх статичного фонового master. После двух contact down и шага DOM остаётся ровно четырьмя `BUTTON` с текстом `1`, `2`, `3`, `4`; нет текущих short/hold plaques, их позиции/state или lane-local contact markers. Held contacts видны только строками ниже.

Визуально: `evidence/320-manual-step-two-contacts.png` и `evidence/390-manual-step-two-contacts.png`.

Reproduction:

1. На паузе открыть `QA` → `Включить manual step`.
2. Удержать два контакта в lanes 2 и 4 (в review применён Chromium CDP multi-touch, два одновременных touch points).
3. Нажать `+1 кадр`.
4. Held rows/log остаются и logical time меняется, но mini-field показывает только цифры дорожек; визуально сопоставить input с настоящими плашками/контактами невозможно.

Exact implementation evidence:

- `runtime/index.html:226` — mini-field authored только четырьмя lane buttons;
- `runtime/src/app.js:1105-1128` — `renderManualStep()` обновляет время, held rows и log, но не рисует plaques/contacts в `qa-mini-field`;
- `runtime/styles.css:740` — используется статичный v002 master background, не session note/contact state.

Canonical rev3 §6 требует, чтобы в step-mode были видны плашки/контакты; handoff также задаёт mini playfield с четырьмя lanes, plaques, guide и held-contact badges. Required Product fix: рендерить в mini-field текущие session notes (включая short/hold и их положение/state), реальную guide position и отдельные markers обоих удерживаемых contacts.

## Проверенные PASS-факты

- Active game: `ПУЛЬТ` находится в верхнем HUD, имеет 54×58 px на 390 и 48×48 px на 320; нижних fixed gameplay buttons нет.
- v002 pixel-art world и четыре lane остаются читаемыми; launcher не маскируется под lane control.
- Intentional pause открывает modal control shell; pause label оставался `16.920 s` после реального ожидания/взаимодействия. Click внутри overlay не добавил game input trace.
- `Продолжить` закрывает пульт и возвращает к той же попытке; повторное открытие показало более позднюю сохранённую позицию.
- На обоих viewport `body.scrollWidth == viewport width`; applied game panel не имеет horizontal overflow.
- Applied state показывает BPM отдельно от visual warning seconds, реальную hit-line coordinate (`523 px` на проверенном 390-state, `435 px` на 320-state), Master и visual effects.
- Pending-valid state показывает `● НЕ ПРИМЕНЕНО · требуется перестроение`, enabled rebuild, предупреждение и last-valid.
- Conflict state конкретен, не меняет параметры молча, сохраняет last-valid и disables rebuild.
- Autosave copy присутствует. `Копировать снимок` выдал `✓ Скопировано · 1631 B · применённые значения`; invalid rev2 import выдал несовместимость и сохранил applied settings.
- Manual step содержит logical/musical time, `+1 кадр`, Δt, next event, reset/replay/snapshot и log. Два контакта сохранились через frame step.
- Clean 320 browser session: `0 errors, 0 warnings`. В ранней 390 exploratory попытке прямой DOM `dispatchEvent` вызвал ожидаемый `setPointerCapture` error тестового метода; этот метод отброшен. Повтор через Chromium CDP touch input прошёл без ошибок.

## Readability/coherence

Пульт в целом следует существующему v002-миру: indigo panels, brass/teal states, верхний Continue, четыре tabs и затемнённый игровой фон. Controls не превращаются в нижние игровые кнопки. Художественный вкус и удовольствие Max этим review не принимаются.

Главный readability blocker — узкий layout identity overflow. Главный QA comprehension blocker — отсутствие живых plaques/contact markers в mini-field.

## Evidence inventory

- `390-active.png` — active v002 game + upper launcher.
- `390-pause-applied.png` — intentional pause, applied game controls.
- `390-layout-conflict.png` — exact conflict + last-valid.
- `390-snapshot-invalid.png` — incompatible import feedback.
- `390-manual-step-two-contacts.png` — two held rows after step.
- `320-active.png` — narrow active game.
- `320-pause-applied.png` — narrow applied panel.
- `320-layout-conflict.png` — clipped conflict/last-valid evidence.
- `320-layout-pending-valid.png` — clipped pending-valid identity evidence.
- `320-manual-step-two-contacts.png` — clean two-touch step and missing mini-field state.

Full SHA-256 and dimensions are in `EVIDENCE.md`; machine-readable result is `RESULTS.json`.

## Boundary

No runtime/music/qa/coordination/release file was edited. No candidate fix was attempted. This review does not publish, does not replace Technical QA and does not claim a physical-phone test.

