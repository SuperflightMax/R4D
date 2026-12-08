# MUSIC-PERFORMANCE-01 rev3 — independent local composite v004 QA

## Identity and bounded verdict

- Composite: `composite-v004-44e9852-r1`
- Runtime candidate: `44e98524a6e1fb685378338b520bcc2792df0fa3`
- Runtime Git subtree: `9c6e6d64709c0c0d7530361f67f855a0c47b81a4`
- Audio commit: `a77090630eabaac52ff322906911543e8b0ed8f1`
- Public tree SHA-256: `f36321d146cc7774662fd749b8f403df0409d9bccacdbb9f2031b96acf25cbf6`
- Deterministic tar SHA-256: `d8d207949e659c5be495196e5a8c88877ef136e53ce6e65fab487e47c3c8e8dd`
- Payload manifest SHA-256: `9682408fef75aa95789e38d25efef28fa4995b8fa92e0afef05c65a86786a239`
- Build identity SHA-256: `6379b958ce601b099aa0f0837c479c9e62bf0bcbaf47840b77a5e924504443f7`
- Verdict: **COMPOSITE_V004_LOCAL_PASS_WITH_LIMITATIONS**

No substantive defect was reproduced in the exact local composite. This is a read-only local release-gate check; it does not publish or authorize publication.

## Manifest, tree and bounded delta — PASS

- Recomputed payload is exactly `303` files / `35,416,004` bytes; tree, tar, payload manifest and build identity hashes match the assigned values.
- All `303/303` files match manifest SHA-256, byte count and MIME. Missing, extra, changed-against-manifest and MIME mismatch lists are empty.
- No forbidden QA/test/source/render/output/dev path and no WAV/OGG is present. Textual public files contain no localhost, loopback/private-IP, `file://`, `E:/`, `K:/` or drive-letter reference.
- Runtime candidate/subtree and audio commit/source-manifest identity remain exact. Five comparison implementation files, all 9 reference MP3s, 36 current-v002 sample MP3s and 3 listener JSON files match their source bytes.
- Against the locally passed v003 composite, exactly three public files changed: `listen/index.html` plus its necessary `listen/package-manifest.json` and `build-identity.json` metadata. The other 300 files are byte-identical.
- Original `listen/comparison/index.html` remains byte-identical at SHA-256 `b2caf340580f348a922e7c5d21328dfc0941a588e89c6a2dfc7d947708aba7d3`.

## Listener remediation, navigation and responsive layout — PASS

The exact directory was served read-only at `http://127.0.0.1:8879/`.

- Root retains relative `href="./listen/"`; trusted click opens `/listen/`.
- `/listen/` renders the current/A/B comparison controls directly in the main frame: iframe count `0`, `<base href="./comparison/">`, visible back link `href="../../"`.
- Trusted back navigation resolves to `/`; there is no iframe or framing-policy dependency.
- Root and direct listener have no horizontal overflow at `390×844` or `320×700`. Independent screenshot inspection found the back control, three comparison cards, nine audio controls and feasibility lab readable at both widths.
- Chromium fetched and re-hashed all `303/303` resources through HTTP with exact bytes/hash/MIME. HTTP responses ≥400: `0`; page errors: `0`; console errors: `0`; unexpected request failures: `0`.
- The nine expected `net::ERR_ABORTED` events are deliberate cancellation of short HTML-audio play probes after `currentTime` advanced, not missing resources.

## Game smoke — PASS

All existing works loaded from the user entry point with exact action/tile counts:

- Mountain King `24/24`;
- Rondo alla turca `53/53`;
- Wellerman `23/23`.

On Mountain King:

- opening the control panel paused the session; beat/logical time stayed exactly fixed across 400 ms wall time, then Continue resumed;
- BPM 72 autosaved to the v3 per-song record;
- manual step stayed in `stepping`, rendered two current plaques and exposed logical/music/next-event state after frame, Δt and next-event actions;
- a trusted pointer click on `note-head` caused four `AudioBufferSource.start` events and `solo_signal_onset`; the only post-tap requests were the already-manifested `short-down.png` and `contact-left.png` sprites;
- independently decoded 44.1 kHz stereo captures were non-zero: game mix peak `0.257619`, soloDry peak `0.312379`.

The listener-only packaging change did not alter the game smoke behavior.

## Reference and interactive audio — PASS

- All 9 current/A/B full/accompaniment/solo references returned HTTP 200 and decoded to non-zero 44.1 kHz stereo PCM; peaks range `0.399731–0.765130`.
- All 9 trusted `play()` probes resolved and advanced `currentTime` before deliberate pause/reset.
- A start + trusted responsive tap produced `mk-action-01` with four notes, zero requests after tap, and non-zero capture peak `0.327341`. Pause froze AudioContext time exactly `2.002721088… → 2.002721088…`; Resume returned to `running`.
- B created and advanced the AudioWorklet, produced the same responsive motif, zero requests after tap, and non-zero capture peak `0.439217`. Pause froze worklet position exactly `88,704 → 88,704`; Resume advanced to `106,496`.
- All four saved game/listener WebM captures independently decoded; observed peaks stayed below 1.0.

These are technical browser-audio observations, not a choice between current/A/B and not a musical-taste verdict.

## Evidence and commands

Evidence root: `qa/rev3/evidence/composite-v004-f36321d1/`

- `manifest-tree-verification.json` — full payload/source verification;
- `v003-v004-public-delta.json` — exact three-file delta and original-comparison identity;
- `composite-browser-qa.json` — 303-resource sweep, navigation, direct-listener, game and audio traces;
- four WebM captures — game mix/soloDry and listener A/B mix;
- root, listener and game-control screenshots at required widths.

Primary commands:

```powershell
python qa/rev3/tools/verify_composite_v004.py --root <composite>/public --manifest <composite>/public-payload-manifest.json --tar <composite>/public-payload.tar --source-root <music-package> --out qa/rev3/evidence/composite-v004-f36321d1/manifest-tree-verification.json
python -m http.server 8879 --bind 127.0.0.1 --directory <composite>/public

$env:SCENARIO_FILE='composite_v003_browser_qa_playwright.js'
$env:COMPOSITE_QA_VARIANT='v004'
$env:COMPOSITE_TREE_SHA256='f36321d146cc7774662fd749b8f403df0409d9bccacdbb9f2031b96acf25cbf6'
$env:COMPOSITE_BUILD_IDENTITY_SHA256='6379b958ce601b099aa0f0837c479c9e62bf0bcbaf47840b77a5e924504443f7'
$env:COMPOSITE_BUILD_IDENTITY_BYTES='111814'
$env:COMPOSITE_LISTENER_MODE='direct'
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
```

## Limitations

- This is local HTTP, not public HTTPS/CDN/cache/server verification; public v004 does not exist in this check.
- Browser PCM was captured inside headed desktop Chromium. It is not physical-phone, wired-headphone/DAC, acoustic-listener or mobile-OS background proof.
- `390×844` and `320×700` are desktop browser viewports, not physical-device evidence.
- Musical preference, enjoyment and the current/A/B choice remain exclusively with Max.
