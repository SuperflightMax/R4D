# Rev5 UI handoff verification

Verified 18 December 2026 against canon `d482da3d2231d2e5290461fda63c54274d04535f`.

## Render

- Source: `state-sheet.html` + `state-sheet.css`.
- Browser: headed Chromium through Playwright CLI.
- Render viewport: `1240×1000`; full-page output: `1240×4617`.
- PNG: `state-sheet.png`, 1,778,454 bytes.
- SHA-256: `e4b7ff944805d71ac7692effcd716c64c3f82e1bfa06a03bf533f441d2d91d01`.
- Console: 0 errors, 0 warnings.

## Mobile frames

Eight frames were measured in-browser:

- four `390×844` phones: each `clientWidth/scrollWidth = 390/390`, `clientHeight/scrollHeight = 844/844`;
- four `320×700` phones: each `320/320`, `700/700`;
- no phone-level horizontal or vertical overflow;
- internal picker/panel areas own their intended vertical scroll.

## Existing v002 assets

All referenced assets resolved from the repository; nothing was copied from private music/source storage.

- `runtime/assets/ui/rev2/sprites/short-normal.png`: decoded `177×139`;
- `runtime/assets/ui/rev2/sprites/hold-normal.png`: decoded `178×373`;
- `design/rev2/masters/observatory-screen-master.png`: loaded as the CSS background.

The state sheet is static design evidence. It does not claim runtime/audio/layout implementation or artistic acceptance.
