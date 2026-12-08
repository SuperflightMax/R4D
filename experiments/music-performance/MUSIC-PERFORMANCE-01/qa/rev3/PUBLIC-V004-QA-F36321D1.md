# MUSIC-PERFORMANCE-01 rev3 — independent public v004 postcheck

## Exact identity and verdict

- Public URLs: `https://superflight.space/review/r4d/music-performance-01/v004/` and `…/v004/listen/`
- Runtime candidate: `44e98524a6e1fb685378338b520bcc2792df0fa3`
- Runtime subtree: `9c6e6d64709c0c0d7530361f67f855a0c47b81a4`
- Audio commit: `a77090630eabaac52ff322906911543e8b0ed8f1`
- Public tree: `f36321d146cc7774662fd749b8f403df0409d9bccacdbb9f2031b96acf25cbf6`
- Build identity SHA-256: `6379b958ce601b099aa0f0837c479c9e62bf0bcbaf47840b77a5e924504443f7`
- Verdict: **PUBLIC_V004_PASS_WITH_LIMITATIONS**

The cache-busted HTTPS deployment matches the exact v004 payload and the recovered direct listener works through the real user entry point. No substantive public defect was reproduced.

## Public payload — PASS

- `build-identity.json` returned HTTP 200, 111,814 bytes, exact assigned SHA-256 and the assigned runtime/audio identities.
- Headed Chromium fetched every identity-listed resource with `cache: no-store`: `303/303`, exactly `35,416,004` bytes, with matching SHA-256, size and MIME.
- Missing/mismatched resources: `0`; private/local textual references: `0`.
- All 15 negative probes for README, source/render/test/QA/output/dev metadata, WAV/OGG, payload manifest/tar and `.git` returned the required 404.

## Navigation, listener recovery and viewports — PASS

- Root relative link remains `./listen/`; trusted click opened the exact v004 listener.
- Listener back link remains `../../`; trusted click returned to the v004 game root.
- Public `/listen/` renders controls directly in the main frame: iframe count `0`, `<base href="./comparison/">`, visible back link, no fallback to `/listen/comparison/`.
- The actual listener response carries `X-Frame-Options: DENY`; direct rendering therefore removes the v003 framing failure instead of depending on an exception to that policy.
- Root and listener have no horizontal overflow at `390×844` and `320×700`. Independent screenshot inspection found the setup, back control, current/A/B cards, nine audio controls and feasibility lab readable.

## Game smoke and actual browser PCM — PASS

All works loaded through the public user entry point with exact action/tile counts:

- Mountain King `24/24`;
- Rondo alla turca `53/53`;
- Wellerman `23/23`.

On Mountain King:

- opening controls paused the session; beat/logical time stayed exactly fixed across 400 ms, then Continue resumed;
- BPM 72 autosaved to the expected per-song v3 record;
- manual frame/Δt/next-event remained in `stepping` with three current plaques and visible logical/music/next-event state;
- one trusted pointerdown on `note-head` scheduled four `AudioBufferSource` voices at the same Web Audio clock value and produced a measured solo onset;
- independently decoded public game captures are non-zero 44.1 kHz stereo PCM: mix peak `0.267820`, soloDry peak `0.328204`;
- post-tap requests were only the two already-manifested contact sprites, not audio fetch/decode.

## Listener audio — PASS

- All 9 current/A/B full/accompaniment/solo references returned HTTP 200, independently decoded to non-zero 44.1 kHz stereo PCM, and advanced `currentTime` after trusted play. Peaks span `0.399731–0.765130`.
- A: trusted responsive tap produced `mk-action-01` with four notes and zero requests after tap. Captured mix peak `0.319575`. Pause froze AudioContext time exactly `4.362448979… → 4.362448979…`; Resume returned it to `running`.
- B: AudioWorklet was active and advancing; trusted tap produced the same four-note motif and zero requests after tap. Captured mix peak `0.412514`. Pause froze worklet position `88,192 → 88,192`; Resume advanced it to `106,496`.
- All four saved WebM captures independently decoded to non-zero PCM; observed peaks remained below 1.0.

These are technical browser-audio observations. They do not select current/A/B and do not evaluate musical taste for Max.

## Console/network classification — PASS

- Page errors: `0`.
- The raw trace contains 15 generic Chromium 404 console messages and 15 aborted requests caused exclusively by the 15 deliberate forbidden-path probes. Each corresponding response is the expected 404.
- The remaining 22 request aborts are deliberate short HTML-audio play probes stopped after playback advanced.
- After classifying those explicit probes: unclassified console errors `0`, request failures `0`, response errors `0`.

## Catalog/history — PASS

- `/review/` and `/review/r4d/` returned 200 and identify v004 as current; the R4D catalog retains v002 history.
- v001 root/identity remain reachable and byte-exact at build identity SHA-256 `b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e`.
- v002 root/identity remain reachable and byte-exact at `12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02`.

## Evidence and commands

Evidence root: `qa/rev3/evidence/public-v004-f36321d1/`

- `public-v004-browser-qa.json` — full public identity/resource/UI/audio trace;
- `public-v004-network-classification.json` — explicit separation of negative probes from normal flow;
- four browser WebM captures and five screenshots;
- `public-root-cli-snapshot.yml` — initial cache-busted headed snapshot.

Primary commands:

```powershell
npx.cmd --yes --package @playwright/cli playwright-cli --session publicv004 open "https://superflight.space/review/r4d/music-performance-01/v004/?_qa_cb=public-v004-f36321d1-20261208-cli" --headed
npx.cmd --yes --package @playwright/cli playwright-cli --session publicv004 snapshot

$env:SCENARIO_FILE='public_v003_browser_qa_playwright.js'
$env:PUBLIC_QA_VERSION='v004'
$env:PUBLIC_ROOT_URL='https://superflight.space/review/r4d/music-performance-01/v004/'
$env:PUBLIC_TREE_SHA256='f36321d146cc7774662fd749b8f403df0409d9bccacdbb9f2031b96acf25cbf6'
$env:PUBLIC_BUILD_IDENTITY_SHA256='6379b958ce601b099aa0f0837c479c9e62bf0bcbaf47840b77a5e924504443f7'
$env:PUBLIC_BUILD_IDENTITY_BYTES='111814'
$env:PUBLIC_LISTENER_MODE='direct'
$env:QA_RESULT_FILE='<evidence>/public-v004-browser-qa.json'
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
```

## Limitations

- This is headed desktop Chromium with mobile-sized viewports, not a physical phone or mobile OS background/foreground result.
- Captured browser PCM is not wired-headphone, DAC-latency or acoustic-listener evidence.
- Musical enjoyment and the current/A/B decision remain exclusively with Max.
