# DREAM-PIANO-V004-ANDROID — public v004 natural-touch baseline

Status: **PUBLIC_V004_ANDROID_TOUCH_REACHABILITY_FAIL / WAITING_EXACT_PRODUCT_CANDIDATE**

This is a read-only reproduction of the immutable public v004 setup screen. It is not a candidate verdict and not a physical-phone run.

## Exact test surface

- URL: `https://superflight.space/review/r4d/music-performance-01/v004/` with cache bust `dream-piano-v004-android-baseline-20261208`
- Headed Chromium context: Android Chrome user agent, `isMobile=true`, `hasTouch=true`, 360×640 CSS px, device scale factor 2
- Input: raw trusted `touchStart`/`touchMove`/`touchEnd` sequences through the Chromium input channel
- Explicitly not used: Playwright locator click, locator auto-scroll, `scrollIntoView`, DOM click, mouse wheel, `window.scroll*`, or direct `scrollTop` mutation

## Reproduction — FAIL

At initial load:

- `#start-button` is enabled but entirely below the viewport: top `870.15625`, bottom `928.15625`, viewport height `640`.
- The document content is taller than the viewport: `scrollHeight=1085`, `clientHeight=640`.

Three ordinary one-finger upward swipes were sent at different horizontal positions:

1. right edge: `(340,570) → (340,120)`;
2. left edge: `(28,570) → (28,120)`;
3. center: `(180,570) → (180,120)`.

All 36 recorded touch events are trusted. No touch event called `preventDefault`. Nevertheless:

- document `scrollY` stayed `0 → 0` for every swipe;
- every ancestor `scrollTop` stayed unchanged;
- the button rectangle remained `870.15625…928.15625` after every swipe;
- `#start-button` never became visible or hittable, so no artificial off-screen tap was attempted.

Screenshots before and after each swipe are byte-identical: each is 168,894 bytes with SHA-256 `afc3936e50fe90c1aa8a7c2bb7836e4b802112332ca02578786c4d2f6e2356aa` and shows the same top portion of the setup screen.

## Blocking mechanism

The public CSS and computed layout identify the blocker:

```css
html,
body {
  min-height: 100%;
  overscroll-behavior: none;
}

body {
  min-height: 100dvh;
  overflow: hidden;
}

.setup-card {
  min-height: 100dvh;
  overflow-y: auto;
}
```

At 360×640 the computed `body` has `overflow-y:hidden` and height `1085`, which blocks viewport scrolling. `#setup-view` has `overflow-y:auto`, but it is not height-constrained: its `clientHeight` and `scrollHeight` are both `1085`, so it is not an internal scroll container. The small-height media rule only changes justification/gap and does not create a scrollable viewport.

The failure is CSS/layout scroll containment, not JavaScript cancellation: captured `preventDefault` calls are `0`.

## Evidence

Evidence root: `qa/rev3/evidence/dream-piano-v004-android-baseline/`

- `touch-reachability.json` — viewport, button rectangle, computed styles, ancestor scroll state and trusted touch trace;
- `initial-360x640.png`;
- `swipe-right-edge.png`;
- `swipe-left-edge.png`;
- `swipe-center.png`.

## Pending exact candidate gate

No Product candidate SHA has been handed to QA yet. After an exact immutable candidate is assigned, the bounded recheck must use the same natural-touch path and prove:

- Start is initially visible or becomes reachable by a real swipe;
- trusted touch tap starts the game;
- the control panel opens and closes and performance continues;
- existing tests/integration, all three works, current music and settings remain unchanged.

Public postcheck is a later separate gate after Lead publishes a new immutable URL. Public v004 and v002 remain unchanged.

## Limitation

This is desktop Chromium Android/touch emulation. It is not a physical Android phone, wired-headphone or acoustic observation.
