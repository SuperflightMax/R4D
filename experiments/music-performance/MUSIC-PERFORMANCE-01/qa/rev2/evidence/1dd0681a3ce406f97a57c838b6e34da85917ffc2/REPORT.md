# Independent Technical QA — rev2 candidate 1dd0681

## Verdict

**PASS_WITH_LIMITATIONS** for exact runtime candidate `1dd0681a3ce406f97a57c838b6e34da85917ffc2` against canonical rev2 `7e7b9d3b8938c6b55084053cefe2e44fe543ade8` and harness baseline `5e8d058da6426932bb089a3afdd3832d9f1176fd`. No substantive local candidate defect was found. Builder self-tests were additional evidence only, not the basis of this verdict.

This is not physical-phone, human two-thumb, musical-taste or public-v002 acceptance.

## Exact identity and assets

- Runtime tree `ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27` across 416 files.
- Catalog exposes exactly the three rev2 packages. Manifest/data/runtime byte lengths and SHA-256 values were recomputed; authored/runtime motif JSON remains byte-identical.
- The actual product runtime plan was loaded twice and compared deterministically. Only the declared beat/lane projections changed; action IDs, deterministic note IDs, MIDI, offsets, durations, velocities and articulations are lossless and source beat/lane provenance remains present.
- Rev2 package allowlists contain no WAV/OGG/source/render/QA-reference payload. No oscillator/generated fallback is enabled. UI master, atlas and 12 sprites match their generated-art provenance hashes.

- `r4d-music-mountain-king-rev2-slice-01`: 24 actions / 76 notes, hands 12/12, alternating 19 vs four same-hand transitions; repeats `mk-action-01→mk-action-02, mk-action-13→mk-action-14`, transfers `mk-action-02→mk-action-03, mk-action-12→mk-action-13`, double `mk-action-05+mk-action-06`, holds `mk-action-08, mk-action-16, mk-action-24`.
- `r4d-music-rondo-alla-turca-rev2-01`: 53 actions / 128 notes, hands 27/26, alternating 48 vs four same-hand transitions; repeats `rondo-action-001→rondo-action-002, rondo-action-013→rondo-action-014`, transfers `rondo-action-002→rondo-action-003, rondo-action-012→rondo-action-013`, double `rondo-action-009+rondo-action-010`, holds `rondo-action-016, rondo-action-032, rondo-action-048`.
- `r4d-music-wellerman-rev2-01`: 23 actions / 51 notes, hands 12/11, alternating 18 vs four same-hand transitions; repeats `wellerman-action-001→wellerman-action-002, wellerman-action-013→wellerman-action-014`, transfers `wellerman-action-002→wellerman-action-003, wellerman-action-012→wellerman-action-013`, double `wellerman-action-008+wellerman-action-009`, holds `wellerman-action-016, wellerman-action-017`.

## v001 comparison and load shape

- `r4d-music-mountain-king-rev1`: overall 3.431×, densest-1s 2.000×, fastest same-hand gap 4.333×.
- `r4d-music-rondo-alla-turca-rev1`: overall 2.683×, densest-1s 3.000×, fastest same-hand gap 3.889×.
- `r4d-music-wellerman-rev1`: overall 2.310×, densest-1s 1.333×, fastest same-hand gap 3.125×.

The approximately 2×/3× values are correction directions, not universal pass thresholds. Mountain and Wellerman remain below the 3× densest-one-second direction, while every piece has a bounded double-containing burst and same-hand gap relief above 3×. Human naturalness remains a product/Max judgment.

## Trusted browser input and real captured audio

- 18 headed trusted-pointer runs cover every required BPM point, both timbres, both release profiles and spatial on/off. All 18 produced an accepted note hit and voice schedule.
- All 42 matrix/product mix and soloDry WebM files decoded to nonzero PCM. Maximum decoded peak was 0.602; behavior samples at or above 0.999: 0.
- Pointer → first scheduled voice was 0.000–2.902 ms on the shared AudioContext clock. Analyser-observed browser signal was 8.707–20.317 ms. This ends before OS/DAC/headphones.
- Tap-relative motif offsets matched within 2.902e-03 s. Short pointerup generated no release request; explicit holds released on their own pointerup/cancel.
- Fresh page: AudioContext was `not-created` before trusted Start and `running` afterward. After playfield input: 0 fetch, 0 decode, 0 runtime resource request. Console/page errors: 0.

- mountain 72 BPM: `mk-action-05+mk-action-06` accepted on pointer IDs `31, 32`; mix/soloDry/wet peaks 0.419/0.374/0.086.
- rondo 108 BPM: `rondo-action-009+rondo-action-010` accepted on pointer IDs `34, 35`; mix/soloDry/wet peaks 0.375/0.319/0.065.
- wellerman 120 BPM: `wellerman-action-008+wellerman-action-009` accepted on pointer IDs `37, 38`; mix/soloDry/wet peaks 0.423/0.362/0.079.

Mountain hold released by `pointercancel`; Rondo hold survived an independent mouse motif and released on its own touch pointerup; Wellerman hold remained captured after pointer leave and released on pointerup.

- mountain: 72 BPM → 247.75 Hz, 96 BPM → 247.75 Hz, 132 BPM → 247.75 Hz; max delta 0.00 cents.
- rondo: 84 BPM → 495.51 Hz, 108 BPM → 495.51 Hz, 132 BPM → 490.00 Hz; max delta 19.34 cents.
- wellerman: 72 BPM → 329.10 Hz, 96 BPM → 329.10 Hz, 120 BPM → 329.10 Hz; max delta 0.00 cents.

The small pitch spreads are within this capture/autocorrelation resolution; all compared runs requested the same MIDI/sample path and showed no systematic BPM-dependent transposition.

## Hands-off, miss, keyboard and stopping

- Hands-off accompaniment peaks were mountain 0.265, rondo 0.316, wellerman 0.337; every soloDry peak and solo voice-start count was zero.
- Misses remained silent and were not queued; one trusted empty tap per piece created no solo voice. A deliberately late tap retained its error and scheduled the motif from the actual tap without catch-up.
- Digit1–Digit4 each produced one hit despite a second keydown while held.
- Stop/song change cancelled active/future motif sources. The synthetic visibility-handler exercise stopped 375 sources and restarted cleanly; actual mobile background remains pending.
- No-touch summary honestly reported `0 из 24` played and `24` missed.

## Determinism, art and viewport

- Each piece produced one normalized structural layout hash across all six matrix variants: `{"r4d-music-mountain-king-rev2-slice-01": "cf2d9b04998ff55b54220d2119d62ecace7f2faf9ba3e65a1f6c1c4e52e9c779", "r4d-music-rondo-alla-turca-rev2-01": "ae63a3311fc8b6d93dbd2c350ee5cd9cbd030ffb00401e4c66fe1523cb911e3d", "r4d-music-wellerman-rev2-01": "d92ddd109468b3a9350bd9a5d73e66910811daed4cede5d40ff0ffcd65b31944"}`.
- Generated-art provenance and runtime hashes were verified.
- 390×844 and 320×700 headed Chromium screenshots show four readable lanes and no horizontal overflow. This is desktop viewport emulation, not a physical phone.

## Commands

```text
npm test
npm run check
npm run integration-check
python qa/tools/hash_tree.py ...
python qa/rev2/tools/candidate_static_check.py ...
node qa/rev2/tools/product_chart_independent_check.mjs ...
python qa/rev2/tools/compare_easy_pattern.py ...
playwright-cli run-code browser_matrix_playwright.js
playwright-cli run-code browser_behavior_playwright.js
playwright-cli run-code browser_product_chart_playwright.js
playwright-cli run-code hold_release_envelope_playwright.js
playwright-cli run-code decode_captures_playwright.js
playwright-cli run-code analyze_audio_playwright.js
playwright-cli run-code visual_smoke_playwright.js
```

## Remaining limitations

1. No physical phone, wired headphones, independent listener/capture or hardware-latency measurement was available.
2. No true mobile/system background transition was available; only the runtime handler was exercised.
3. Automated trusted input cannot establish human two-thumb naturalness or musical pleasure.
4. A generic carry-over pointer harness raced shifted tiles; its raw failed contacts are retained but excluded. The final target-aware trace accepted every asserted action/pair.
5. Public v002 does not exist and was not tested.
