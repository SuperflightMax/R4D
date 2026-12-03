# Generation evidence and prompts

## Provenance

- Mode: built-in image generation, new raster master followed by a reference-conditioned transparent raster sheet.
- Date: 2026-12-03 (Europe/Kiev).
- Human/UI role: `ui-designer-r4d-music-performance-01`.
- Canon read: `7e7b9d3b8938c6b55084053cefe2e44fe543ade8`, `orders/music-performance/MUSIC-PERFORMANCE-01.md`, blob `88e01b026a74d9998a4a9c33b9c19e0c82ddd4c9`.
- Product correction read: `4f402a3d2163c6a4e01910a06cc009063cb11754`, blob `a8648baed586be907c6a403b90dac58dbf32f2d8`.
- Generator model/version is not exposed by the tool; it is intentionally not guessed here.
- No CSS, SVG, Python raster, browser canvas or procedural placeholder is presented as generated art.

Original generator outputs are preserved by Codex at:

- `C:\Users\user\.codex\generated_images\01a237bd-c369-7e23-b182-5ab6d8cbd8dc\exec-a88ed045-67da-4a17-a8a6-d0408f5733d8.png`
- `C:\Users\user\.codex\generated_images\01a237bd-c369-7e23-b182-5ab6d8cbd8dc\exec-1d951eaf-8d87-4f87-af12-1d51ce2783cf.png`

The project copies are byte-for-byte copies, not redrawn derivatives. File hashes are recorded after copy below.

## Prompt — screen master

```text
Create one polished portrait mobile rhythm-game screen concept as genuine hand-authored pixel art, 9:16 composition, no text, no logos, no numbers, no mock phone frame.

ART DIRECTION: "Midnight Resonance Observatory" — a magical mechanical observatory/conservatory where music powers constellations. Cohesive richly atmospheric pixel-art world, deep midnight navy and indigo, cool teal moonlight, restrained violet, warm brass and amber highlights. Crisp deliberate pixel clusters, limited palette, hard nearest-neighbor edges, 16/32-bit console-game craftsmanship, no blur, no smooth gradients, no vector-flat UI, no painterly brushwork.

GAME SCREEN STRUCTURE:
- top 15% is a quiet distant observatory skyline / moon / arch silhouettes with very low detail and a small empty safe area for code-rendered HUD;
- center and lower 75% contains exactly FOUR equal-width vertical playable lanes, unmistakably separated and aligned, framed as four slender brass-and-obsidian resonance channels inside the observatory;
- the lanes are the brightest/readable region but remain transparent enough to see the world behind them;
- a broad horizontal rhythm guide near the lower quarter: luminous engraved brass staff line, clearly an orientation landmark, NOT a narrow permission window;
- bottom safe area is architectural floor and hand-rest shadow only, absolutely no fixed gameplay buttons.

SHOW REAL GAME OBJECTS:
- several short note plaques falling in the lanes: compact jewel-and-brass resonance seals with a square-ish rounded silhouette, large enough for a thumb, high-contrast centers, not generic flat rectangles;
- one explicit HOLD note: a distinct crowned seal head connected upward to a segmented luminous constellation ribbon/tail, visibly different from short notes;
- include one short plaque precisely on the guide line in a successful DOWN moment: slightly compressed, brighter internal constellation glyph, a small asymmetric brass latch open under the finger point;
- show one active hold anchored at the guide: its head has moved below/away but the retained hold is still obvious through an illuminated tether and lane-edge anchor;
- show a pleasant successful reaction BELOW and BESIDE the touch point: tiny thematic star-map stitches and two or three brass music fragments drifting outward, never covering the next incoming note;
- show one missed plaque below the guide as a gently dimmed cracked seal shedding muted blue-grey stardust, no red, no alarm, no punishment flash.

TWO-THUMB READABILITY:
- lane 1 and 2 lean cool turquoise/sea-green accents for the left thumb; lane 3 and 4 lean violet/amber accents for the right thumb, but all belong to one palette;
- two simultaneous touch reactions must be visibly separate, small, lane-local, and not merge into a full-width burst;
- preserve strong silhouettes at 390x844 and 320x700; avoid tiny filigree inside playable plaques;
- keep the upper approach path for upcoming notes unobstructed;
- no hands or fingers drawn, no controller buttons, no musical keyboard, no score text.

The final image should feel like an actual beautiful game screenshot and implementation target, not a mood board, not a UI kit, not an infographic.
```

## Prompt — integration state atlas

```text
Using the referenced "Midnight Resonance Observatory" portrait game-screen image as the strict visual source, create ONE production-oriented transparent pixel-art sprite/state sheet for the same game. Preserve exactly its palette, brass-and-obsidian construction, constellation glyph language, crisp pixel scale, jewel geometry, lighting logic and level of detail. This is not a redesign and not an alternate theme.

CANVAS: transparent background, no scene, no mockup, no text, no labels, no numbers, no checkerboard. Arrange exactly 12 isolated sprite groups in a clean 4 columns × 3 rows grid. Give every group generous transparent padding and keep every object centered inside its implicit equal cell. No sprite may touch another cell. Hard nearest-neighbor pixel edges, no blur, no anti-aliased glow fog.

ROW 1: NORMAL SHORT TILE; DOWN SHORT TILE; NORMAL HOLD TILE; ACTIVE HOLD.
ROW 2: RELEASE; CONSUMED SUCCESS; MISS; EMPTY TAP.
ROW 3: LEFT TOUCH CONTACT; RIGHT TOUCH CONTACT; TWO-FINGER REACTION; BACKGROUND / INTERRUPTED OVERLAY KIT.

Short tiles share one base geometry; active/release communicate hold continuity after the moving note leaves the finger; success uses star-map stitches and brass fragments rather than generic shockwaves; all objects remain legible at 320×700; no hands, fingers, arrows, keyboard, lane backgrounds or unrelated panels.
```

The second prompt was submitted with the screen master as the sole image reference and `transparent_background: true`. Its full state-by-state wording is represented without semantic changes in `assets/observatory-state-atlas.json` and `BUILDER-HANDOFF.md`.

## Project copy hashes

- `masters/observatory-screen-master.png` — SHA-256 `7921871007fe02642ed684719edb6f77aca64f5dabe94a5f88994a9c918ed4e7`.
- `assets/observatory-state-atlas.png` — SHA-256 `e13485d8f580046d1b01ecadec81780f421efff1e850b035aac78c3898ce3d90`.

