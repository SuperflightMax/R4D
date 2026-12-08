# DREAM-PIANO Android touch candidate `09ddae6d` — independent QA

Verdict: **ANDROID_TOUCH_CANDIDATE_PASS_WITH_LIMITATIONS**

This verdict is bounded to the immutable local candidate and headed desktop Chromium touch emulation. It is not a public URL postcheck, physical Android result, wired-headphone observation, or musical-taste acceptance.

## Exact identity and scope

- Candidate commit: `09ddae6dd6a5a5a57dc4dd012a2042df194f8d97`
- Candidate parent / superseded candidate: `7f167f1ea119d4762fa0d62721ca44c89c83fde6`
- Runtime Git tree: `819c3d91b60226bd3c53e7b02434514a3fa2979e`
- Branch: `codex/r4d-music-performance-01`
- Product delta from the superseded candidate is limited to `runtime/index.html`, `runtime/src/app.js`, and `runtime/test/rev3-product.test.js`.
- Runtime was read-only. Nothing was published.

## Independent commands

From `experiments/music-performance/MUSIC-PERFORMANCE-01/runtime/`:

```text
npm test
npm run check
npm run integration-check
```

Results: 45/45 Node tests passed; syntax check passed; rev2 package/UI integration check passed.

The headed browser gate used `qa/rev3/tools/run_product_candidate_browser_qa.mjs` with `qa/rev3/tools/android_candidate_touch_gate_playwright.js`, Chromium `isMobile=true`, `hasTouch=true`, Android user agent, device scale factor 2, and a read-only localhost server for the exact runtime directory.

Input restrictions were enforced in the scenario: raw Chromium `Input.dispatchTouchEvent` only for Start, Пульт, Continue and the sampled note; no DOM click, locator click, locator auto-scroll, `scrollIntoView`, `scrollTop` mutation, mouse wheel or programmatic document scrolling.

## Touch reachability and pause fix

| Viewport | Natural swipes to Start | Start target | Pause freeze | Continue | Browser errors |
| --- | ---: | --- | --- | --- | ---: |
| 360×640 | 1 | 320×58 px, fully visible/hittable | beat/logical/tile deltas exactly 0 over 500 ms | running, no reset/catch-up | 0 |
| 320×568 | 1 | 280×58 px, fully visible/hittable | beat/logical/tile deltas exactly 0 over 500 ms | running, no reset/catch-up | 0 |
| 320×700 | 1 | 280×58 px, fully visible/hittable | beat/logical/tile deltas exactly 0 over 500 ms | running, no reset/catch-up | 0 |
| 390×844 | 0 | 350×58 px, fully visible/hittable | beat/logical/tile deltas exactly 0 over 500 ms | running, no reset/catch-up | 0 |

Every Start gesture was a natural trusted touch path. A clean Пульт tap produced `touchstart → touchend` with no `touchmove`, then trusted `pointerdown → pointerup → click`; the overlay remained visible and the session remained `paused`. A later, separate raw-touch Continue gesture resumed the same session. Immediate resume was 0.237–0.255 beat after the frozen snapshot (the gesture/activation interval), below the harness's 0.5-beat no-catch-up bound; the following 420 ms advanced another 0.734–0.771 beat.

Visual inspection of the 320×568 evidence confirms the complete Start button, the retained pause overlay with a separate Continue target, and return to the running playfield.

## Note-on and actual browser PCM

Each viewport used a trusted raw touch on a naturally hittable pending plaque after Continue. The capture contains a trusted touch `pointerdown`, source scheduling on the same browser performance clock, and non-zero output from the actual browser audio graph:

| Viewport | pointerdown → first source scheduling | solo-dry peak | decoded mix peak | decoded non-zero samples |
| --- | ---: | ---: | ---: | ---: |
| 360×640 | 31.6 ms | 0.219099 | 0.359020 | 158,325 |
| 320×568 | 14.6 ms | 0.217550 | 0.440806 | 147,953 |
| 320×700 | 17.0 ms | 0.217550 | 0.444193 | 147,955 |
| 390×844 | 28.7 ms | 0.217232 | 0.432954 | 174,411 |

The saved WebM mix captures were decoded independently in-browser. The source-scheduling correlation is not claimed as physical DAC latency. The post-note trace contains zero `fetch_start` and zero `decode_start` events.

## Three works, current music and settings

The 390×844 regression selected each work and started it through a raw trusted Start tap:

- Mountain King: running, 24 actions / 24 plaques;
- Rondo alla turca: running, 53 actions / 53 plaques;
- Wellerman: running, 23 actions / 23 plaques.

The runtime audio subtree is byte-identical to the superseded parent: Git tree `646b7a9a8b9cbb05a78bc126d93652e7f2f3a6d5`. `src/core/settings.js` is also unchanged at blob `0a19a4980c1d4465a93a04ee04a5a29f51811963`. The browser still exposes the same three works, two timbres and two release profiles. No A/B choice is present in any game select; the existing comparison-only `./listen/` links remain inert with respect to the game sound.

Across all four runs: page errors 0, console errors 0, failed requests 0, HTTP ≥400 responses 0. All recorded touch and pointer events used by the assertions were trusted.

## Evidence

Evidence root: `qa/rev3/evidence/android-candidate-09ddae6d/`

Each viewport directory contains `result.json`, `initial.png`, `start-reached.png`, `after-start.png`, `paused-control.png`, `after-continue.png`, and a decoded non-zero browser mix WebM. Key capture hashes:

- 360×640 WebM: `100dd428a6e4a8473f002598d38ae56b94c9a7ca9ec9eaaa796add73a61b7df7`
- 320×568 WebM: `e75c9046118c68b0b497a8d99e66f9c8de0706fecdfd78f386366410508a3b93`
- 320×700 WebM: `70f12a8240c45913b8f4904cb226c1870c13a03effbc51e69aa05baf2a6e6ff9`
- 390×844 WebM: `e83ffd8bdec805ff62459ee287c29331be094dc2702960a41dffac23d8bcc19c`

`static-checks.json` records exact identity and independent command outcomes.

## Limitations and next gate

- This was desktop Chromium Android/touch emulation, not a physical Android phone.
- Physical speaker/DAC latency, wired-headphone audibility, mobile OS background/foreground behavior and human ergonomics remain unproven.
- Public deployment does not yet exist for this candidate; the cache-busted public URL postcheck remains a separate later gate.
- Technical QA does not choose A/B or replace Max's musical evaluation.

