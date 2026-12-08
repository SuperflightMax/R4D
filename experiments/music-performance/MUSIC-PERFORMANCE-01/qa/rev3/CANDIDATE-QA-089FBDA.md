# MUSIC-PERFORMANCE-01 rev3 — independent Technical QA

Date: 2026-12-08
Role: `technical-qa-r4d-music-performance-01`
Canonical card: `65f313726394d621d62d92b0ef4d05d478757695`
Product candidate: `089fbda617b62453b50b8a1ba4561bafc30b6800`
Product parent / Music comparison commit: `a77090630eabaac52ff322906911543e8b0ed8f1`
Runtime Git tree: `e65f8ff1b9b764eefe24f0892903e8a7e4d1a333`
Independent runtime byte-manifest SHA-256: `a5135b7ac835ab90eb4bcec6428342bfe790cff396c6c809c6b2bc9d173dd0bf` (420 files)

## Verdicts

### Product candidate: PARTIAL

The real entry point, audio path, pause/continue, settings, snapshots, deterministic/source-conserving layouts, manual-step mechanics and responsive viewports are substantially demonstrated. One required layout-conflict path produces an unhandled page error and prevents a full technical PASS:

1. Start any of the three pieces.
2. Open **ПУЛЬТ → Плашки**, select/edit the custom layout and uncheck lanes until the last enabled lane is removed.
3. Expected: an explicit managed conflict, no state mutation, and the last-valid layout remains applied.
4. Observed on Mountain King, Rondo and Wellerman: the last-valid v002 identity remains applied, but the last input emits the uncaught page error `Error: Должна быть включена хотя бы одна дорожка 1–4`. The UI's existing conflict text is not a clean handling of this final invalid input.

This is isolated to the invalid zero-lane draft path. It did not corrupt the applied layout or audio session. Product must surface that validation failure through the existing conflict/last-valid UI without an uncaught browser error, then independent QA must rerun that focused path on a new exact candidate.

### Music comparison package: TECHNICAL_PASS_WITH_LIMITATIONS

Package `r4d-music-mountain-king-rev3-comparison-01` is technically coherent and usable for a bounded Max comparison. No musical preference or acceptance is inferred.

- The K-package contains 103 files / 116,169,071 bytes: 102 manifest-declared artifacts plus `package-manifest.json`; every declared SHA-256 and byte count matched and no extra file was present.
- The package manifest SHA-256 is `fb380daa452c00fefeb2f0512baf31654bf8efa0e98c267920f56c3ef4fcdb78`.
- Exact v002 control data match the runtime: motifs `062000cd…a000`, accompaniment `3a0cd03d…6e09`, instrument map `9b228a1a…2594`, candidate `1dd0681a…` and manifest `5387a024…bed9`.
- All nine full/accompaniment/solo WAV+MP3 pairs matched the manifest. WAVs are 44.1 kHz stereo, 32.8 s. All three full references report `-16.499 LUFS`, with zero clipped samples; full peaks are -3.674 / -2.381 / -2.407 dBFS.
- Headed Chromium independently fetched, SHA-256 hashed and decoded all nine MP3s to non-zero PCM; the comparison page had no page/console/network errors.
- A scheduled 321 sources at both 84 and 108 BPM. Representative schedule intervals contracted by the expected `108/84` ratio. Accompaniment and responsive solo PCM were non-zero; pause froze `AudioContext.currentTime`; responsive taps caused zero fetch/decode.
- B produced non-zero worklet accompaniment and responsive solo PCM. After the worklet's in-flight quantum settled, position remained `65280 → 65280` across a 700 ms wall wait, resumed to `94208`, and continued to `131072` after live 84→108 BPM change; zero post-input fetch/decode.
- The pinned rights/source lock contains 37 existing PD/CC0 source records; local bytes and SHA-256 all matched.

The B path remains a bounded WSOLA-style feasibility branch, not a mastering-quality promise. The package's isolated real-sample probe reports 0.0 cents at 84/96/108 BPM; this QA independently verified the pinned evidence bytes and live browser worklet behavior, not perceptual quality at the tempo extremes.

## Product observations

### Contract and identity

- `npm test`: 39/39 passed.
- `npm run check`: passed.
- `npm run integration-check`: passed for all three rev2 packages and UI atlas.
- Runtime Git tree equals the delegated `e65f8ff1…`; worktree was clean before QA.
- Immutable v002 identities were observed for Mountain (24 actions / 76 source attacks), Rondo (53 / 128), and Wellerman (23 / 51); hidden-solo count was zero.

### Real browser audio and trusted input

- First gesture created/resumed the AudioContext and prepared the selected package in 1,948 ms on the observed desktop run.
- Hands-off capture: accompaniment analyser peak `0.264565`; decoded capture peak `0.333263`, 102,850 non-zero samples. Solo-dry analyser peak `0`; decoded capture had 0 samples above `1e-7`.
- A trusted pointerdown hit `mk-action-02`. Solo-dry analyser peak was `0.206801`; decoded capture peak `0.320328`, 99,504 non-zero samples.
- Same-clock pointerdown→browser analyser onset was 14.512 ms. This is browser-graph timing with a 2 ms analyser poll, not DAC/headphone latency.
- Fetches and decodes after the trusted note input: 0 / 0.

### Pause, hold, preview and reset

- During a three-note motif, a 700 ms intentional pause held beat `3.076136…` and logical time `1.922585…` exactly. No voice started during the wall wait. Continue rescheduled only notes 2 and 3 under `resume:mk-action-02`; note 1 was not re-attacked.
- Trusted touch on `mk-action-08` resolved as an explicit hold. Opening the control pause produced release reason `interrupted-by-pause`, `interruptedHoldCount=1`, and active pointer count 0.
- Accompaniment preview was a separate transport (`scheduled_sources=26`): game beat/logical time stayed unchanged, preview accompaniment PCM peak was `0.260745`, solo-dry stayed 0, and the saved preview capture decoded to non-zero PCM.
- Manual step held two contacts across `+1 frame` and `+250 ms` (`2 → 2`), then independent release/cancel produced `1 → 0`. Reset returned beat 0 with no active pointer.
- Independent module-level replay of one input recording produced the same normalized logical result in realtime and step modes. `next-event` advanced beat `0 → 2`; the headed UI separately exercised frame and Δt controls. This is deterministic diagnostic evidence, not human playability evidence.

### Settings, snapshots and layouts

- Global warning/hit-line settings and per-song BPM persisted through A→B→A and reload. Mountain restored 100 BPM; the separate Rondo value was stored independently by the same store contract.
- A valid settings snapshot had a 64-hex identity. Tampering with BPM without updating identity was rejected and Apply remained disabled. Importing the Mountain snapshot while Rondo was active was rejected as a different package.
- BPM changed `96 → 100` while paused without changing the preserved beat. Warning time `3.1 → 2.6 s` and hit line `71 → 68%` changed independently of BPM.
- All three custom layouts were independently generated twice with stable identity and source conservation. Different rule values produced different identities/actions. Source counts remained 76 / 128 / 51.
- In the real UI, custom layout `rev3-source-conserving-layout-v1:f0a4ab58` was pending until explicit rebuild, was saved as `QA custom set`, then applied. Returning to exact v002 was also pending until rebuild and restored the exact v002 identity.
- The zero-lane error described in the Product verdict is the only observed browser error in the final product matrix. Console errors were zero.

### Responsive layout

- 390×844 and 320×700 setup entry points loaded without horizontal overflow.
- These are desktop Chromium viewports, not a physical mobile device or a human two-thumb playability result.

## Evidence

All new evidence is under `qa/rev3/evidence/089fbda617b62453b50b8a1ba4561bafc30b6800/`:

- `runtime-manifest.json`
- `runtime-verify.json`
- `product-browser-qa.json`
- `product-capture-pcm-analysis.json`
- `product-preview-snapshot-followup.json`
- `product-custom-layout-followup.json`
- `candidate-contract-evidence.json`
- `music-comparison-verification.json`
- `music-comparison-browser-qa.json`
- five captured WebM audio tracks and three screenshots

## Commands executed

```text
git rev-parse HEAD
git rev-parse HEAD^
git rev-parse HEAD:experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
git status --porcelain=v1
python qa/tools/hash_tree.py --root runtime --candidate-commit 089fbda... --package-id ... --out qa/rev3/evidence/.../runtime-manifest.json
npm test
npm run check
npm run integration-check
python -m http.server 8877 --bind 127.0.0.1          # local runtime
python -m http.server 8878 --bind 127.0.0.1          # read-only K comparison package
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
node qa/rev3/tools/candidate_contract_evidence.mjs
python qa/rev3/tools/verify_music_rev3_package.py ...
```

The headed runner executed these scenarios through the real entry points:

```text
product_candidate_browser_qa_playwright.js
decode_product_captures_playwright.js
product_preview_snapshot_followup_playwright.js
product_custom_layout_followup_playwright.js
music_comparison_browser_qa_playwright.js
```

## Explicit limitations / gates not claimed

- No physical phone, wired headphones, OS mixer, DAC or independent acoustic listener was available. Browser PCM is not that path.
- No human two-thumb naturalness or musical-taste conclusion is made.
- No Review URL, server or publication was tested or changed.
- Product remains `PARTIAL` until the zero-lane page error is corrected in a new exact candidate and independently rechecked.
