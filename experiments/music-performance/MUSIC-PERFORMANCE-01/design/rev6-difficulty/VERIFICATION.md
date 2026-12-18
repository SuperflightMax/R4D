# Verification record

Verification is intentionally limited to the UI handoff artifacts. Runtime, public v009 and release were not edited.

## Completed artifact checks — 19 December 2026

- Rendered `state-sheet.html` in Chromium from a local HTTP origin at a 1440×1000 browser viewport.
- Eight specimens found: four `.phone-320` frames and four `.phone-390` frames.
- Every `.phone-320` measured exactly 320×700; every `.phone-390` measured exactly 390×844.
- Every phone frame reported `scrollWidth === clientWidth` and computed `overflow-x: hidden`.
- Required rendered states were found: `Двигать вместе`, `Ручная донастройка`, `Перестроить и начать заново`, `КОНФЛИКТ`, `ПОДГОТОВКА`, `Восстановлено`.
- Static requests returned HTTP 200 for `state-sheet.html`, `state-sheet.css` and the existing v002 observatory master background.
- Browser console: 0 errors, 0 warnings.
- Full-page PNG rendered and visually inspected: hierarchy, detents, large integers, `100%` marker, applied/draft/conflict distinction and primary actions remain visible in both target phone widths.

Git scope and remote identity are recorded after the bounded pathspec commit.

## Environment limit

The rendered phones are browser-sized visual evidence, not a physical Android device. Natural swipe arbitration, thumb comfort and real touch accuracy require later physical-phone implementation QA.
