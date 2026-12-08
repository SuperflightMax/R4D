# MUSIC-PERFORMANCE-01 — independent Android preload candidate QA

Verdict: **ANDROID_PRELOAD_CANDIDATE_PASS_WITH_LIMITATIONS**

This is a fresh local candidate verdict for the immutable Product commit below. It does not change or retroactively pass public v005, whose independent cold public postcheck remains failed.

## Exact identity and diff

- Candidate: `014b175ad6be90e13676d351ecb5b6085067d959`
- Runtime tree: `e8a8566b2cf9696a9568099e4f868ee7787d394b`
- Candidate parent: `56ef31c8ad6216a8edb8c0f7c02cb63977b8b8e7`
- Functional base candidate: `09ddae6dd6a5a5a57dc4dd012a2042df194f8d97`
- Product delta from `09ddae6d` is limited to `runtime/index.html`, `runtime/src/app.js`, and `runtime/test/rev3-product.test.js`: 57 insertions / 1 deletion.
- Runtime was read-only. No publication or server action was performed.

The exact audio subtree remains `646b7a9a8b9cbb05a78bc126d93652e7f2f3a6d5`, and `src/core/settings.js` remains blob `0a19a4980c1d4465a93a04ee04a5a29f51811963`, both byte-identical to `09ddae6d`.

## Independent static commands

From `experiments/music-performance/MUSIC-PERFORMANCE-01/runtime/`:

```text
npm test
npm run check
npm run integration-check
```

Results: 46/46 tests passed; syntax check passed; all three rev2 package and UI integration checks passed.

## Cold UI preload contract — PASS

Two separate headed Chromium contexts used Android user agent, `isMobile=true`, `hasTouch=true`, device scale factor 2 and a normal localhost game entry. Each context began with an empty browser cache. Game gestures used raw trusted Chromium touch input; no DOM click, locator click, locator auto-scroll, `scrollIntoView`, `scrollTop`, mouse wheel or programmatic scrolling was used for Start, Пульт, Continue, plaque, empty tap or hold/release.

The independently read UI manifest resolves to one master plus 12 sprites. In both cold runs, the exact 13-path set was requested successfully before performance:

- `observatory-screen-master.png`;
- `short-normal`, `short-down`, `hold-normal`, `hold-active`, `hold-release`;
- `success-consumed`, `short-miss`, `empty-tap`;
- `contact-left`, `contact-right`, `contact-two-finger`, `interrupted-sigil`.

For each viewport:

- expected paths = requested paths = successful HTTP 200 paths = 13/13;
- diagnostic `ui_resources_ready` reports `count:13` before `transport_start`;
- `observatory-state-atlas.png` was never requested;
- total requests after the recorded performance baseline through all representative input = 0;
- audio `fetch_start` / `decode_start` after input = 0.

This directly closes the three cold requests reproduced in public v005 (`short-down`, `contact-left`, `short-miss`) for the local candidate.

## User path and representative input — PASS

| Viewport | Swipes to Start | Start target | Pause freeze | Continue | Total post-input requests |
| --- | ---: | --- | --- | --- | ---: |
| 360×640 | 1 | 320×58 px, fully visible/hittable | beat/logical/tile deltas exactly 0 | same session, no reset/catch-up | 0 |
| 320×568 | 2 | 280×58 px, fully visible/hittable | beat/logical/tile deltas exactly 0 | same session, no reset/catch-up | 0 |

A clean Пульт tap contained no `touchmove`; the overlay remained visible and session status remained `paused`. A later separate Continue tap resumed the same session.

Both runs then independently exercised:

- trusted motif hit `mk-action-01`, with four buffer-source starts;
- visible contact effect during pointerdown;
- empty playfield tap resolved as `empty`;
- natural missed action recorded as `action_missed`;
- trusted `mk-action-08` hold with visible contact, followed by independent pointer release and `voice_release_request`.

All interaction assertions passed in both contexts, and the complete interval from performance-ready baseline through motif/contact/miss/empty/hold/release produced zero network requests.

## Actual browser audio and product regression — PASS

Trusted plaque pointerdown produced non-zero solo-dry and decoded mix PCM:

| Viewport | Same-clock scheduling delta | solo-dry peak | decoded mix peak | non-zero samples |
| --- | ---: | ---: | ---: | ---: |
| 360×640 | 8.5 ms | 0.217550 | 0.462365 | 147,945 |
| 320×568 | 18.6 ms | 0.216480 | 0.457421 | 147,839 |

The scheduling values are browser-clock observations, not physical DAC latency.

The 360×640 run also selected and started all three works through raw trusted Start taps: Mountain King 24/24, Rondo 53/53, Wellerman 23/23. The browser still exposes the same three works, two timbres, two release profiles and current game sound. No A/B choice exists in any game select; `./listen/` remains comparison-only.

Across both final runs: console errors 0, page errors 0, failed requests 0, HTTP ≥400 responses 0.

## Evidence

Evidence root: `qa/rev3/evidence/android-preload-candidate-014b175a/`

Each viewport directory contains the full `result.json`, initial/Start-reached/after-Start/paused/after-Continue screenshots, and actual browser mix WebM:

- 360×640 WebM SHA-256 `543267707dd6e3928d146ac3d32fd7a244923ca63eadfeb7f7235034ee11510b`;
- 320×568 WebM SHA-256 `e79a0202366ae3a83f38ff9779c4d77b38a309b1c695f7979dd6feaab5b35509`.

`static-checks.json` records the exact candidate, unchanged music/settings identities and independent command outcomes.

## Limitations and next gate

- This is desktop Chromium Android/touch emulation, not a physical Android phone, wired headphones, acoustic output or DAC-latency measurement.
- Public v005 remains immutable and failed; this local PASS does not change it.
- A new immutable publication requires a separate cache-busted cold public postcheck before any public verdict.
- Technical QA does not replace Max's musical evaluation.

