# MUSIC-PERFORMANCE-01 rev3 — independent candidate recheck

## Identity and verdict

- Canonical card: `65f313726394d621d62d92b0ef4d05d478757695`
- Exact Product candidate: `b86ec81716bea9d7f46e003980ec440f57aae97c`
- Candidate runtime Git tree: `b91559cbd69dd3e37e2acb86f4e4835549e0cce7`
- Independent runtime package-tree SHA-256: `7c6a90965f893e6f13fabd53bc5387829076ccd64a96cca72b02813c9e69eae1`
- Prior independent QA: `d2185f0cce4091b8359ba61fc0310e88c7327a93`
- Exact Music comparison commit: `a77090630eabaac52ff322906911543e8b0ed8f1`
- Verdict: **PASS_WITH_LIMITATIONS**

The sole substantive Product blocker recorded at `d2185f0c…` is closed on the corrected candidate. All three requested fixes passed an independent headed-browser recheck, and the affected core/audio guards remained green. This verdict is bounded to the exact candidate runtime bytes above. It is not a public Review postcheck, physical-phone/headphone acceptance, human two-thumb playability claim, or musical-taste decision.

While QA was running, the branch advanced to UI-only review commit `42c2d63a004db105ff5bd1acb6768b4815954f94`. `b86ec817…` is its ancestor, and both commits resolve to the same runtime tree `b91559cb…`; the only intervening paths are under `ui/rev3/implementation-recheck-b86ec81/`. The runtime manifest was independently reverified after that advance with no missing, added or changed file.

## Focused correction results

### Zero-lane conflict — PASS

Mountain King, Rondo and Wellerman were each started through the real entry point, switched to a custom draft, and then had all four lanes disabled.

- Each song displayed `КОНФЛИКТ · НЕ ПРИМЕНЁН` and the explicit reason that at least one lane must remain enabled.
- `Перестроить и начать заново` was disabled.
- The applied identity remained the exact per-song v002 identity; no automatic layout mutation occurred.
- The pending custom identities remained inspectable (`f0a4ab58`, `9d3da57e`, `9c26b5ea`).
- Uncaught `pageerror` delta was zero for every song; total page errors and console errors were both zero.
- Applied source/action counts remained Mountain `76/24`, Rondo `128/53`, Wellerman `51/23`.

### Narrow pending/conflict UI — PASS

Pending and conflict states were measured at both `390×844` and `320×700` for every song.

- Document width equaled viewport width in all 12 measurements.
- Control shell and scroll container widths stayed within their client widths.
- Layout facts and snapshot identity nodes had `scrollWidth == clientWidth`; `overflow-wrap: anywhere` was active.
- Independent screenshots show the full long v002/custom identities wrapping inside the visible cards at both widths. No horizontal clipping or hidden overflow was observed.

### Manual-step plaques and two contacts — PASS

At Mountain logical beat 8, the QA mini-field rendered actual current plaques `mk-action-04` through `mk-action-08`, including pending lane-local plaques `mk-action-05` in lane 0 and `mk-action-06` in lane 2.

Two independent trusted CDP touch contacts pressed those lane-local plaque buttons. Both contacts and their action identities survived:

- initial state: beat `8.000`, active contacts `2`;
- `+1 frame`: beat `8.026666…`, contacts `2`, plaque geometry advanced;
- `Δt 250 ms`: beat `8.426666…`, contacts `2`;
- `next event`: beat `10.000`, contacts `2`.

The contacts then released independently (`pointerup` followed by `pointercancel`), producing active-contact counts `2 → 1 → 0`. The `320×700` mini-field, shell and document had no horizontal overflow. This is trusted headed-browser touch automation, not a human two-thumb naturalness result.

## Repeated core and audio guards

- `npm test`: **42/42 passed**.
- `npm run check`: **passed**.
- `npm run integration-check`: **passed** for all three package counts and the runtime integration contract.
- Independent module evidence: all three layouts were deterministic, source-conserving and materially different under changed rules; realtime and manual-step playback of the same recording produced the same normalized logical result.
- Exact v002 per-song identities remained the applied last-valid layouts.
- A trusted headed-browser pointer hit `mk-action-01` and produced non-zero soloDry browser-graph PCM. The final trace placed pointerdown to detected solo-signal onset at `8.707 ms` in the shared browser clock. This is a browser-render correlation, not physical DAC/output latency.
- Captured WebM/Opus was independently decoded through Chromium `AudioContext.decodeAudioData`:
  - mix: 44.1 kHz stereo, `2.09998 s`, peak `0.259696`, RMS `0.031979`, `95,911` non-zero samples;
  - soloDry: 44.1 kHz stereo, `2.09998 s`, peak `0.316724`, RMS `0.038996`, `96,819` non-zero samples.
- After the first gameplay input: **0 fetches, 0 decodes**.
- Intentional pause held both logical time and beat fixed across a `700 ms` wall wait and started no voices during that wait. Continue scheduled only the three still-pending notes in the already-triggered four-note motif; the first note's attack count remained exactly one, so there was no first-note replay or wall-time backlog.
- A trusted hold contact was interrupted by opening the pause control, emitted a release request with reason `interrupted-by-pause`, incremented the interrupted-hold count and left zero active pointers.
- Total headed-browser `pageerror`: `0`; console error: `0`.

## Music comparison carry-forward

The Music package was not re-selected or taste-reviewed. Its prior **TECHNICAL_PASS_WITH_LIMITATIONS** carries forward only because identity was re-established:

- `a7709063…` is an ancestor of the corrected candidate;
- `git diff a7709063… b86ec817… -- music/rev3/` is empty;
- the independent byte verifier again passed `103` package files, all `9` full/accompaniment/solo audio rows and `37` rights/source-lock records;
- the exact v002 control hashes and package manifest still match.

The established WSOLA/extreme-tempo perceptual limitation remains unchanged. No claim is made about which comparison sounds best.

## Evidence

Evidence root: `qa/rev3/evidence/b86ec81716bea9d7f46e003980ec440f57aae97c/`

- `browser-recheck.json` — trusted input, pause/hold, conflict, responsive and manual-step traces
- `capture-pcm-analysis.json` plus the two captured WebM files — independently decoded actual browser PCM
- `candidate-contract-evidence.json` — deterministic/source-conserving layouts and realtime/manual-step logical equivalence
- `runtime-manifest.json` and `runtime-verify.json` — exact runtime byte identity
- `music-comparison-byte-carry.json` — unchanged Music package byte/rights/control verification
- pending/conflict identity screenshots at `320×700` and `390×844`
- `manual-two-contacts-320x700.png` — real plaques and two surviving lane-local contacts

## Commands executed

```text
git rev-parse HEAD
git rev-parse b86ec817...:experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
git diff --name-only a7709063... b86ec817... -- experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev3
npm test
npm run check
npm run integration-check
python -m http.server 8877 --bind 127.0.0.1
node qa/rev3/tools/run_product_candidate_browser_qa.mjs   # product_recheck_b86_playwright.js
node qa/rev3/tools/run_product_candidate_browser_qa.mjs   # decode_recheck_b86_captures_playwright.js
QA_CANDIDATE=b86ec817... node qa/rev3/tools/candidate_contract_evidence.mjs
python qa/tools/verify_tree.py ...
python qa/rev3/tools/verify_music_rev3_package.py ...
```

## Remaining limitations / gates

- Audio evidence is real PCM captured inside headed desktop Chromium's Web Audio graph. No physical Android/iPhone, wired headphones, independent acoustic capture/listener, system DAC latency measurement, or genuine mobile OS background/foreground run was available. None is represented as completed.
- Trusted CDP touch verifies independent pointer routing and release/cancel state, not human comfort or musical naturalness.
- No v003 Review leaf exists in this assignment. Public HTTPS identity/cache/MIME behavior was not tested and publication was not attempted.
