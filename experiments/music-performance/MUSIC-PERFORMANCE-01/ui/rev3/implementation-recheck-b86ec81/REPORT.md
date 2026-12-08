# Rev3 UI implementation recheck — `b86ec81`

## Verdict

`UI_IMPLEMENTATION_PASS`

The two UI blockers recorded in `2d03a7b3b493ab067476baa1e4edc170ed51b91b` are resolved in Product candidate `b86ec81716bea9d7f46e003980ec440f57aae97c` (runtime subtree `b91559cbd69dd3e37e2acb86f4e4835549e0cce7`) against rev3 canon `65f313726394d621d62d92b0ef4d05d478757695` and UI handoff `fac94ab0d4a2e7558ff408f4d7ef1b45f419532b`.

This is a bounded implementation verdict. It does not accept visual taste on Max's behalf, does not validate physical-phone behavior, and does not reopen the wider rev3 surface.

## Rechecked blockers

### 1. 320×700 pending/conflict content

PASS.

- Conflict reproduction: strict hand alternation plus only L1/L2 available.
- State copy is visible as `КОНФЛИКТ · НЕ ПРИМЕНЁН`.
- Conflict identity, cause and the full last-valid v002 identity wrap inside the panel.
- `.control-scroll`: `clientWidth=291`, `scrollWidth=291`.
- `.layout-conflict`: `clientWidth=273`, `scrollWidth=273`.
- `.layout-facts`: `clientWidth=275`, `scrollWidth=275`.
- Document/body horizontal extent remains 320 px.

Valid pending reproduction: restore working values, select `Спокойный · меньше действий`.

- State copy is visible as `● НЕ ПРИМЕНЕНО · требуется перестроение`.
- Draft identity `rev3-source-conserving-layout-v1:f782067e`, the continuing full v002 identity and achieved-count warning are readable in the facts card.
- `.control-scroll`: `291/291` px client/scroll width.
- `.layout-facts`: `275/275` px.
- `.snapshot-panel`: `275/275` px.
- Document/body horizontal extent remains 320 px.

### 2. Manual-step field and two contacts

PASS.

- The mini-field renders current session plaques, including a true hold plaque/tail, instead of only four numeric hit targets.
- At logical time `19.111 s`, a simultaneous two-touch input selected:
  - lane 4 / `mk-action-16` / hold / R marker;
  - lane 1 / `mk-action-17` / motif / L marker.
- Both plaques became `active`; two lane-local contact markers and two held-contact rows were visible.
- After `+1 frame`, logical time advanced to `19.128 s`; both contacts and both active plaques persisted. Plaque positions advanced from `93.5312→93.9844 px` and `59.75→60.2031 px`.
- While both contacts were held, resizing from 320×700 to 390×844 preserved both active plaques, both R/L markers and both held rows; control width remained `372/372` px.
- Explicit release controls removed both markers/held rows, changed both plaques to `released`, and appended both `INPUT up` records.

## Required guards

- 320×700 active game: four columns remain readable; upper launcher is 48×48 px; body/document width is 320/320 px.
- 390×844 active game: four columns remain readable; body/document width is 390/390 px.
- No fixed lower game buttons were found at either viewport.
- 390×844 control panel/manual-step width is `372/372` px.
- Playwright console: 0 errors, 0 warnings.
- Fresh controlled reload plus start → pause → QA → manual-step → `+1 frame`: 0 `error` events and 0 unhandled rejections.

## Method and limits

- Real entry point: locally served `runtime/index.html` from the exact candidate checkout.
- Browser: headed Chromium driven by Playwright CLI.
- Viewports: 320×700 and 390×844 CSS px.
- Multi-touch: one simultaneous Chromium CDP touch-start with two touch points; release exercised through the visible per-contact `Отпустить` controls.
- This is desktop browser viewport emulation, not a physical phone claim.
- No runtime files were edited. No publishing was performed.
- Music quality, latency on a device, wired-headphone behavior and artistic preference remain outside this bounded UI recheck.

See [EVIDENCE.md](./EVIDENCE.md) and [RESULTS.json](./RESULTS.json).
