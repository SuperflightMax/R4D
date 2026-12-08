# MUSIC-PERFORMANCE-01 rev3 — independent local composite v003 QA

## Identity and bounded verdict

- Runtime candidate: `44e98524a6e1fb685378338b520bcc2792df0fa3`
- Runtime Git subtree: `9c6e6d64709c0c0d7530361f67f855a0c47b81a4`
- Audio commit: `a77090630eabaac52ff322906911543e8b0ed8f1`
- Audio package: `r4d-music-mountain-king-rev3-comparison-01`
- Audio source manifest SHA-256: `fb380daa452c00fefeb2f0512baf31654bf8efa0e98c267920f56c3ef4fcdb78`
- Local public tree SHA-256: `293f75f02d8aa7405df058a2ad6208675fb7d0968e784f6d4a1e9490cf1f520f`
- Deterministic tar SHA-256: `c8adb3ce6dd02070b211fb910b9a2d7fe1bad2ba7eb7c3d2d2bca9f3657068cb`
- Verdict: **COMPOSITE_LOCAL_PASS_WITH_LIMITATIONS**

No substantive local composite defect was reproduced. This is a read-only verification of the exact local directory served as the webroot; it is not a public HTTPS postcheck and does not authorize publication. Candidate bytes were not changed.

## Manifest, tree and source identity — PASS

- Actual public payload: exactly `303` files / `35,411,563` bytes.
- Recomputed tree SHA-256 and deterministic tar SHA-256 match the assigned identities above.
- Every public file matched the manifest SHA-256, byte count and MIME; missing, added, changed and MIME-mismatch lists are empty.
- Exact identity fields match runtime candidate/subtree, audio commit/package and audio source manifest.
- No public path contains QA, test/tests, source, render, output or dev payload; no WAV or OGG is present.
- Textual HTML/JS/CSS/JSON contains no `localhost`, loopback/private IP, `file://`, drive-letter, `E:/` or `K:/` reference.
- Five comparison implementation files are byte-exact against the source package.
- All nine reference MP3s, 36 reachable current-v002 sample MP3s and three listener JSON files match the source package bytes and hashes.
- Build identity explicitly says `game_sound = unchanged v002 control`, `musical_selection = PENDING_MAX` and `runtime_listen_contract = ./listen/`.

## HTTP, navigation and responsive surfaces — PASS

The exact directory was served at `http://127.0.0.1:8879/`. Chromium fetched every one of the `303` manifest resources with `cache: no-store`, recomputed its SHA-256 and checked response size/MIME:

- `303/303` returned HTTP 200 with exact bytes, hash and MIME.
- HTTP responses ≥400: `0`; unexpected request failures: `0`; page errors: `0`; console errors: `0`.
- Root link retains exact relative `href="./listen/"`; a trusted click opened `/listen/`.
- Listener retains exact relative `href="../"`; a trusted click returned to `/`.
- Link placement is intentional: one visible link during setup, none over active gameplay, one visible inside the paused game control panel.
- Root and listener wrapper have `scrollWidth == clientWidth` at both `390×844` and `320×700`.
- The embedded comparison page also has no horizontal overflow at either width (`375/375` and `305/305` client/scroll widths after the wrapper scrollbar).
- Independent screenshot inspection found the callout, game control, listener heading, back navigation and cards readable at both sizes.

The raw network trace contains 18 `net::ERR_ABORTED` entries only for the nine HTML audio probes. Each control was deliberately played for approximately 0.1–0.15 seconds and then paused/reset, producing the expected cancellation of its media request. All nine `play()` promises resolved, `currentTime` advanced, and independent full fetch/decode returned 200 and non-zero PCM; these are classified as expected probe cancellations, not missing resources.

## Game entry point — PASS

All existing works loaded through the user entry point with the expected action/tile counts:

- Mountain King: `24/24`.
- Rondo alla turca: `53/53`.
- Wellerman: `23/23`.

On Mountain King:

- Opening the control panel produced an intentional pause. Beat/logical time remained exactly `-4.670040816… / -2.918775510… s` across the independent 400 ms wall wait; Continue resumed the performance.
- Changing BPM to 72 produced `✓ Сохранено автоматически · сейчас` and persisted a v3 per-song settings record in localStorage while the applied layout remained the exact v002 identity.
- Manual step entered `stepping`, rendered three current plaques, advanced one frame, `Δt 250 ms` and next event, and remained in `stepping` with visible logical/music/next-event values.
- A trusted plaque input produced non-zero actual browser PCM. Independently decoded captures are 44.1 kHz stereo, 1.19998 s:
  - game mix peak `0.257259`, RMS `0.037851`, `103,497` non-zero samples;
  - game soloDry peak `0.313354`, RMS `0.046196`, `103,510` non-zero samples.

The two post-tap network requests were only the already-manifested visual contact sprites (`short-down.png`, `contact-left.png`); no gameplay audio fetch/decode was initiated by the tap.

## Listener references — PASS

The current/A/B listener exposes exactly nine HTML audio controls: full, accompaniment-only and solo-only for each of current v002, A and B.

- All nine returned 200 and independently decoded as 44.1 kHz stereo, non-zero PCM.
- Decoded peaks range from `0.399731` to `0.765130`.
- A trusted play probe succeeded for every control; all nine advanced `currentTime` before the deliberate pause/reset.
- The listener states that the comparison is technical A/B, the current game remains v002, and taste/selection remain with Max.

## Interactive A/B lab — PASS

### A · event

- Start scheduled sampled accompaniment and enabled responsive input.
- Trusted tap produced `mk-action-01` with four responsive notes and solo analyser peak `0.207970`.
- Captured A mix decoded to non-zero 44.1 kHz stereo PCM: peak `0.342996`, RMS `0.061093`, `100,933` non-zero samples.
- Pause suspended `AudioContext`; `currentTime` remained exactly `2.281360544… → 2.281360544…` across 400 ms. Resume returned the context to `running`.
- Requests after responsive tap: `0`.

### B · prepared + responsive

- Start created the granular `AudioWorklet` and advanced its source position.
- Trusted tap produced the same four-note responsive motif and solo analyser peak `0.207970`.
- Captured B mix decoded to non-zero 44.1 kHz stereo PCM: peak `0.453801`, RMS `0.081339`, `105,612` non-zero samples.
- After the in-flight worklet quantum settled, pause froze position `71,040 → 71,040`; resume advanced it to `90,112`.
- Requests after responsive tap: `0`.

These checks establish technical local playback and control behavior. They do not select A or B and do not assert comparative musical quality.

## Evidence and commands

Evidence root: `qa/rev3/evidence/composite-v003-293f75f0/`

- `manifest-tree-verification.json` — complete manifest/tree/source comparison
- `composite-browser-qa.json` — 303-resource HTTP sweep, navigation, responsive, game and listener traces
- four WebM captures — game mix/soloDry and listener A/B mix
- root, listener and game-control screenshots at the assigned widths

Primary commands:

```text
git rev-parse HEAD
git rev-parse 44e98524...:experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
python qa/rev3/tools/verify_composite_v003.py ...
python -m http.server 8879 --bind 127.0.0.1
npx --package @playwright/cli playwright-cli --session compositev003 open http://127.0.0.1:8879/ --headed
npx --package @playwright/cli playwright-cli --session compositev003 snapshot
SCENARIO_FILE=composite_v003_browser_qa_playwright.js node qa/rev3/tools/run_product_candidate_browser_qa.mjs
```

## Limitations

- Browser audio evidence is actual PCM captured inside headed desktop Chromium. It is not a physical phone, wired-headphone/DAC, acoustic listener or real mobile OS background/foreground result.
- `390×844` and `320×700` are desktop browser viewports, not physical-device proof.
- No public v003 URL was opened or tested; HTTPS/CDN/cache/public-server behavior remains outside this local gate.
- Musical preference, enjoyment and the current/A/B choice remain exclusively with Max.
