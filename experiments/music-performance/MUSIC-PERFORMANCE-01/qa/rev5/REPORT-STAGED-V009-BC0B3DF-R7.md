# MUSIC-PERFORMANCE-01 rev5 — independent staged v009 QA

Date: 2026-12-18  
Role: `technical-qa-r4d-music-performance-01`  
Verdict: **STAGED_V009_FAIL**

## Exact candidate

- Product commit: `bc0b3df37a294bfde933ec4d5909b55985b3c09a`
- Git tree: `52d74483816c44ddeb94545229d9177ef0c29884`
- Runtime subtree: `edb0bf6d683f5a682c02d1998de53526da1ca3ca`
- Staging leaf: `composite-v009-bc0b3df-r7` only
- Public manifest SHA-256: `ed682db728a5852a3b8eb12521acba4b0995430d1713088517c98082cc8e622b`
- Deterministic tar SHA-256: `2188bfeac43d0ff7a1fe436d96dc08af587d173e31b03f419e6aadf94548442e`
- Public tree SHA-256: `0faab805449e1386fd0bfd2f078f78a54aba6b976c1e96e6a62103f48c145392`
- Build identity SHA-256: `c618ab4f5fc71644c109d668718d6579b911f3dd35efeadc26f19e8d40ec02ca`
- Audio handoff commit: `73d7a322b0453e677caae08586ccd33995e912b0`
- Rights confirmation: `Sentinel_1eca83e9bd7c8191a633985dab7412d1`

The staged bytes were not edited or published.

## Release blocker

The exact 861-file public payload fails the required public/private boundary. The independent byte scanner found these private/internal references in allowlisted public files:

| Public file | Line | Exposed material |
|---|---:|---|
| `build-identity.json` | 6136 | `/srv/superflight-review/releases/music-performance-01-v003` |
| `src/app.js` | 301 | `PRIVATE LOCAL CANDIDATE ... с K:` |
| `src/app.js` | 817 | `private local candidate` label |
| `src/audio/web-audio-engine.js` | 220 | `./__private-astra__/` route |
| `src/core/astra-catalog-delivery.js` | 10 | `privateAstraOverlay` query gate |
| `src/core/astra-catalog-delivery.js` | 12 | `./__private-astra__/catalog.json` route |

No private WAV/FLAC/ZIP/stems/banks/source locks or secrets were found, and the private routes were not exercised by the ordinary public entry. That does not satisfy the explicit requirement that the public candidate contain no private paths/references.

The build identity is also misleading for this exact candidate: it retains independent QA commit `ba514c7029f0a9af9a552d7d23de0be7e4934916` and verdict `ANDROID_NOSTORE_CANDIDATE_PASS_WITH_LIMITATIONS` from an older candidate, and says `game_sound = current selected by Max; unchanged v002 control` although the staged default is the new public Shchedryk package. These fields cannot identify this independent v009 gate.

Minimal Product/packaging request: create a new immutable staged candidate whose public build strips all private/server path material and carries candidate-appropriate identity/provenance, then request a fresh independent staged gate. This QA did not patch the product or staging bytes.

## Static and rights observations

All checks below passed independently before the boundary failure was applied:

- 861/861 files and 89,990,369 bytes match the manifest by SHA-256 and size.
- MIME inventory matches: 780 MP3, 40 JSON, 23 JavaScript, 13 PNG, 3 HTML, 2 CSS.
- Deterministic tar, public tree, manifest and build-identity hashes match the supplied exact values.
- Audio allowlist contains 543 entries, including exactly 534 Astra MP3 and six public runtime manifests; every allowlisted byte and MIME matches.
- Audio catalog, validation and NOTICES hashes match; all 534 assets are declared browser-decodable, and `listeningPass` remains `NOT_CLAIMED`.
- Rights sentinel matches the bounded public permission for the six exact Astra masters/runtime derivatives.
- No symlink, raw/source audio, QA/test/output/node/dev payload, private audio byte, secret, localhost or `file:` reference was found. The failure is the private/server references enumerated above.
- Public runtime bytes are exact candidate bytes modulo CRLF normalization and the one declared public catalog meta insertion in `index.html`; no other runtime byte mismatch was found.

## Browser/audio observations

The functional public entry was served read-only with `Cache-Control: no-store` and exercised in fresh headed Chromium contexts with low-level trusted touch input. This functional slice passed, but it does not override the static release blocker.

- Nine package IDs were exposed exactly once; Shchedryk was the default. All six new Astra packages were selected, prepared and completed to their full authored tail.
- Natural portrait entry worked at 320×700 and 390×844. At 320×700, one raw user-like swipe made Start fully reachable; Start was activated by trusted touch.
- For each of the six new packages, a trusted `pointerdown` on a moving plaque produced a matching voice start and nonzero browser PCM. Same-clock pointer-to-browser-PCM observations were 120–160 ms. These are browser-render observations, not hardware/DAC latency.
- Shchedryk exercised two explicit holds, including independent `pointerup` and `pointercancel` release paths; Jingle Swing exercised its authored hold. Direct voice release was distinguished from the retained wet/transport capture in trace/PCM evidence.
- Hands-off, empty tap and miss produced zero player-role solo PCM; the accompaniment remained nonzero and the transport continued. No hidden missed solo was observed.
- After the gameplay baseline, request events were zero and fetch/decode/stretch events were zero for every package. Tap, hold/release, empty and miss paths reused prepared buffers.
- Pause froze logical/beat position. Continue resumed without reset/catch-up. Slow/default/fast preparation retained `playbackRate=1` and pitch-preserving stretch evidence.
- Original/Solo/Backing/Together previews ran on a separate paused transport with aligned source offsets, nonzero PCM where applicable, no solo in the Backing preview, and no new request/fetch/decode.
- Package-scoped persistence passed Shchedryk 130 → Western 146 → Shchedryk 130 → Western 146 → reload Western 146. Restart preserved the selected BPM after full completion.
- Console errors, page errors, failed requests and HTTP errors were zero in all browser runs.
- The visible public label says `public Review derivative` and explicitly states that listening acceptance is not claimed.

Per-package evidence:

| Package | Viewport | Trusted tap → PCM | Solo-dry peak | Full tail | Restart BPM | All 24 assertions |
|---|---:|---:|---:|---|---:|---|
| Shchedryk industrial | 320×700 | 130.667 ms | 0.079151 | complete | 130 | PASS |
| Jingle western | 390×844 | 128 ms | 0.154647 | complete | 146 | PASS |
| Mozart power | 390×844 | 160 ms | 0.151225 | complete | 186 | PASS |
| Mozart orchestra | 390×844 | 120 ms | 0.099022 | complete | 151 | PASS |
| Jingle swing | 390×844 | 141.333 ms | 0.145249 | complete | 202 | PASS |
| Dog waltz/polka | 390×844 | 120 ms | 0.245793 | complete | 133 | PASS |

## Commands executed

From `experiments/music-performance/MUSIC-PERFORMANCE-01` unless noted:

```text
python qa/rev5/tools/verify_staged_v009.py --stage K:\Agents\R4D\Music-Performance-01\Review\v009\composite-v009-bc0b3df-r7 ...
python qa/rev3/tools/no_store_server.py --root K:\Agents\R4D\Music-Performance-01\Review\v009\composite-v009-bc0b3df-r7\public --port 8897
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
```

The browser runner used `QA_DELIVERY_MODE=public`, exact candidate/tree environment values, the existing MPQA probe and the two committed rev5 scenarios. Six fresh package runs wrote one result JSON and three screenshots each; the controls run wrote one result JSON and one screenshot.

From `runtime/`:

```text
npm test                  # 64/64 PASS
npm run check             # PASS
npm run integration-check # PASS
```

## Evidence map

- `qa/rev5/evidence/staged-v009-bc0b3df-r7/static.json` — exact inventory, rights, candidate/runtime comparison and failure locations.
- `qa/rev5/evidence/staged-v009-bc0b3df-r7/<package>/<viewport>/result.json` — six full browser/audio runs.
- `qa/rev5/evidence/staged-v009-bc0b3df-r7/controls-390x844/result.json` — A→B→A/reload, previews, pause/BPM/Continue and post-input network gate.
- PNGs beside those JSON files — setup/performance/summary and control-state portrait evidence.

## Limitations

- Headed desktop Chromium touch emulation is not a physical phone or a human two-thumb comfort test.
- Browser graph PCM is upstream of the OS mixer, DAC, wired headphones and acoustic output; physical audibility and hardware latency were not tested.
- No musical-taste or listening acceptance is claimed for Max.
- No public HTTPS deployment exists in this gate; no Review URL was tested or published.

Overall exact-candidate verdict: **STAGED_V009_FAIL**. Functional browser/audio behavior passed the exercised matrix, but the immutable public payload is not releasable while private/internal references and stale candidate provenance remain in public bytes.
