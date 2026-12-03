# Independent Technical QA — rev2 exact candidate

## Verdict

**PASS WITH LIMITATIONS for local browser Standard Review** on exact candidate `43a419271cd04862dd27ab01fe892317fb2be350` against rev2 `7e7b9d3b8938c6b55084053cefe2e44fe543ade8` and harness `5e8d058da6426932bb089a3afdd3832d9f1176fd`.

**Full release gate remains PARTIAL**: no physical phone/wired/DAC run, no real system-background transition in this environment, and public v002 does not exist. No substantive local candidate defect was found. This is not a musical-taste or human two-thumb playability PASS.

Read-only route check found no `adb`, no present portable/phone device and no present `AudioEndpoint`; the physical limitation is recorded in `physical-route-check.txt`.

## Identity, sources and allowlists

- Runtime tree: `a9e0d9798404a31cea07deaa1aa9a1e08f07695e91b8bd09b5bb0c7049af9a60` across 415 files.
- Catalog exposes exactly the three rev2 packages; every manifest/data/runtime allowlist byte length and SHA-256 was independently recomputed.
- All authored motif JSON files are byte-identical to their runtime copies; IDs, lanes, hands, types, notes, offsets, durations, velocities and articulations were independently validated. No regrouping occurred during integration.
- The three rev2 package allowlists contain no WAV, OGG, source, render or QA-reference files. No oscillator/generated-tone source is enabled.
- Independent pitch/onset comparison between accompaniment events and authored solo attacks found zero exact duplicates on every accompaniment track. This is stronger than relying on a `containsSolo:false` declaration.
- Generated-art provenance exists in `design/rev2/GENERATION-EVIDENCE.md`; master `7921871007fe02642ed684719edb6f77aca64f5dabe94a5f88994a9c918ed4e7`, atlas `e13485d8f580046d1b01ecadec81780f421efff1e850b035aac78c3898ce3d90`, and all 12 runtime sprites match the UI manifest hashes/dimensions.

- `r4d-music-mountain-king-rev2-slice-01`: 24/76 actions/notes, holds `mk-action-08, mk-action-16, mk-action-24`, hands 12/12, manifest `5387a0245256729cd6de0ee5d0caebacc6947976f799616209a355496ca4bed9`, authored/runtime `062000cdb909e48134bc3fa8b7647f992e2be047e93142fc264cc1cfe7a0a000`.
- `r4d-music-rondo-alla-turca-rev2-01`: 53/128 actions/notes, holds `rondo-action-016, rondo-action-032, rondo-action-048`, hands 27/26, manifest `434a423471f148149487f5e49ddd1d2f4bc2244832c9c71c4a608daa5eafd750`, authored/runtime `a17c276366a6643413e6c5d9abd6e52c9cfdb542f473333e3bc287081068fc6c`.
- `r4d-music-wellerman-rev2-01`: 23/51 actions/notes, holds `wellerman-action-016, wellerman-action-017`, hands 12/11, manifest `361014724cac29531098f622ab4fbcf6099ae2a2efd29f42a75662c8f47aadc8`, authored/runtime `893eab11f9e4cbae81bd6d494a2233d6c0137e1268829a422b6db7828a5b6415`.

The development runtime still carries three unreachable v001 asset directories; the catalog cannot select them. This is not a local functional defect, but v002 must publish from a narrow release allowlist, not by copying the full development runtime.

## v001 baseline and authored difficulty

- `r4d-music-mountain-king-rev1`: overall relief 3.431×; densest-1s relief 4.000×; fastest same-hand gap multiplier 8.667×.
- `r4d-music-rondo-alla-turca-rev1`: overall relief 2.683×; densest-1s relief 4.500×; fastest same-hand gap multiplier 8.333×.
- `r4d-music-wellerman-rev1`: overall relief 2.310×; densest-1s relief 2.000×; fastest same-hand gap multiplier 6.250×.

These are correction-direction metrics only. They do not prove human playability; notably Wellerman's densest-1s relief is 2.0× rather than the approximate 3× hard-place direction, while its fastest same-hand gap relief is 6.25×. That remains a human playability observation, not an automatic fail.

## Real browser audio and timing

- 18 trusted-pointer runs cover all three works, every required BPM point, both timbres, both release profiles and spatial on/off.
- Every one of 36 mix/soloDry WebM captures decoded to nonzero PCM. Pointer → first scheduled voice was 0.000 ms on the shared AudioContext clock; first observed solo signal was 8.71–31.93 ms (median 20.32 ms) later in the analyser path. This is browser-render evidence, not DAC latency.
- Internal motif offsets matched tap-relative expected offsets with maximum error 3.234e-15 s. The deliberately early tap remained -4.469 beats early; the late tap remained 0.891 beats late. Both produced the same authored relative offsets; there was no catch-up.
- Quick 20 ms and held 300 ms short inputs generated zero pointerup voice-release requests; their musical durations were not controlled by finger release.
- There were zero fetches and zero decodes after input across all 18 matrix runs; console and page errors were zero.

- mountain: 72 BPM → 247.75 Hz, 96 BPM → 247.75 Hz, 132 BPM → 247.75 Hz; max capture-to-capture delta 0.00 cents (estimator resolution included).
- rondo: 84 BPM → 495.51 Hz, 108 BPM → 490.00 Hz, 132 BPM → 490.00 Hz; max capture-to-capture delta 19.34 cents (estimator resolution included).
- wellerman: 72 BPM → 329.10 Hz, 96 BPM → 329.10 Hz, 120 BPM → 329.10 Hz; max capture-to-capture delta 0.00 cents (estimator resolution included).

The Rondo 19.34-cent spread is one autocorrelation-lag bin at 48 kHz; all three runs requested the same authored MIDI 71 and use the same sample/playback-rate path, so no systematic BPM pitch shift was observed.

## Hands-off, misses, holds, pointers and stopping

- Hands-off on all three pieces produced nonzero accompaniment peaks (Mountain 0.281, Rondo 0.316, Wellerman 0.293) with exactly zero soloDry signal and zero solo voice starts. Misses were recorded while transport samples remained monotonic.
- One trusted empty tap per piece produced `result=empty`, no solo voice and no transport interruption. No punishment/error voice was observed.
- Mountain trusted `pointercancel` produced the explicit hold's release request with reason `pointercancel`.
- Rondo accepted two independent pointer IDs on hold + motif. Releasing the motif pointer produced no hold release; the hold released only on its own later pointerup.
- Wellerman hold stayed active after the pointer left the playfield: zero release requests before pointerup, one after pointerup.
- Direct and wet paths were measured separately. At threshold 1e-4, the direct bus remained above threshold 330.9 ms and the early-reflection wet bus 301.9 ms after cancel. The wet path did not outlast dry at this threshold; it was not conflated with direct release.
- Digit1–Digit4 each produced exactly one accepted keyboard hit despite a second keydown while held (repeat suppressed).
- Manual stop/song change cancelled four active/future motif voices; synthetic background-handler exercise stopped 375 scheduled sources and restarted cleanly. A real hidden-document transition could not be induced and remains pending.
- Completed no-touch Mountain summary was honest: played `0 из 24`, missed `24`, no played holds, 132 BPM/violin/natural/spatial-off settings.

## Headroom, determinism and visual smoke

- 24 behavioral WebM files decoded successfully; the only silent files were the three intentional hands-off soloDry tracks. Maximum decoded PCM peak was 0.496; samples at or above 0.999: **0**.
- A deliberate four-action Rondo overlap produced four accepted actions; analyser peaks were mix 0.328, soloDry 0.365, wet 0.084. This supports headroom in the tested burst, not an exhaustive clipping proof.
- Each piece produced one structural layout hash across six BPM/timbre/release/spatial runs. Settings changed timing/audio, not authored IDs, lanes, hands or grouping.
- 390×844 and 320×700 Chromium portrait smokes show four lanes, generated art and no horizontal overflow. Screenshots were visually inspected; this is desktop viewport emulation, not a physical-phone layout/playability run.

## Commands and evidence

Executed:

```text
git rev-parse HEAD; git rev-parse origin/codex/r4d-music-performance-01; git status --short
python qa/tools/hash_tree.py --root runtime --candidate-commit 43a419... --package-id music-performance-rev2-runtime-43a419 --out .../runtime-manifest.json
npm test
npm run check
npm run integration-check
python qa/rev2/tools/candidate_static_check.py ...
python qa/rev2/tools/compare_easy_pattern.py ...
playwright-cli ... browser_matrix_playwright.js
playwright-cli ... browser_behavior_playwright.js
playwright-cli ... browser_pointer_followup_playwright.js
playwright-cli ... decode_captures_playwright.js
playwright-cli ... analyze_audio_playwright.js
playwright-cli ... hold_release_envelope_playwright.js
playwright-cli ... visual_smoke_playwright.js
```

Primary machine-readable evidence is in this exact-candidate directory: `static-check.json`, `v001-comparison.json`, `browser-matrix.json`, `browser-behavior.json`, `browser-pointer-followup.json`, `browser-audio-analysis.json`, `hold-release-envelope.json`, `visual-smoke.json`, and the captured WebM/PNG files.

## Pending release gates

1. Physical phone + wired headphones + independent listener/capture: audibility, human two-thumb playability, noticeable lag and true mobile background/return.
2. Public v002 after publication: exact candidate/package identity, public hashes/MIME/size, no dev/legacy payload, cache-busted load and mobile browser smoke.
3. Max's own musical pleasure/taste decision. Technical QA does not substitute for it.
