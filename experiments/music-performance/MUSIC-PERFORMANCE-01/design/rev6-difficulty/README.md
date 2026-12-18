# MUSIC-PERFORMANCE-01 rev6 — difficulty UI direction

Bounded UI handoff for the rev6 three-axis difficulty selector. It extends the existing portrait v002/v009 pixel world and does not change runtime, public v009 or release artifacts.

## Artifacts

- `state-sheet.png` — rendered visual evidence for 390×844 and 320×700.
- `state-sheet.html` / `state-sheet.css` — source of the state sheet.
- `BUILDER-SPEC.md` — exact hierarchy, state transitions, copy, sizes, touch and accessibility contract.
- `component-contract.json` — compact machine-readable state/copy inventory.
- `VERIFICATION.md` — artifact checks and known limitations.

## Direction

Use three stacked horizontal, ten-detent sliders in one `Сложность` card. Horizontal tracks preserve a reliable 44 px touch band and roughly 28–34 px between detents at the two target widths; a vertical three-column version would make labels, metrics and the `100%` marker compete with the tracks. The same component appears before Start and first in the intentional-pause Pult.

This is one implementation direction, not a design system or a claim of Max’s artistic acceptance.
