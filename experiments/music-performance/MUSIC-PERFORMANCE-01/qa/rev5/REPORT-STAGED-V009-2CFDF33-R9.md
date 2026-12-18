# MUSIC-PERFORMANCE-01 rev5 — independent staged v009 r9 QA

Date: 2026-12-18  
Role: `technical-qa-r4d-music-performance-01`  
Verdict: **STAGED_V009_R9_PASS_WITH_LIMITATIONS**

## Exact candidate

- Product commit: `2cfdf335889b07c7814dffc3e98f1f91025d9929`
- Git tree: `014619ce3353929250df914a137492b34c146a5f`
- Runtime subtree: `51db4716924e9acd316dc2eea348d7037d729a85`
- Staging leaf tested: `composite-v009-2cfdf33-r9` only
- Public manifest SHA-256: `738720e573d03712c8acf08be3d0800660eb67a1cc371baba56b45ca99dd2684`
- Deterministic tar SHA-256: `c5a2ec264bd22d9b26b1a4d9142545fc4bcb2462ff34af24ae71276974df5a63`
- Public tree SHA-256: `64a3ef01aca22c2eefb10d939de74ad26de5221c557fe3e99afd50665f68149a`
- Build identity SHA-256: `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`
- Audio handoff commit: `73d7a322b0453e677caae08586ccd33995e912b0`
- Rights confirmation: `Sentinel_1eca83e9bd7c8191a633985dab7412d1`

This is a new r9 result. The r7 FAIL and its functional observations were not used as evidence. The deterministic r10 duplicate was not tested. The staged bytes were not edited or published.

## Verdict

**PASS** for this exact local staged candidate. The r7 public/private-boundary defects are absent, the exact inventory and identity pass, and a fresh full browser/audio matrix passes on r9.

The suffix `WITH_LIMITATIONS` records only unperformed physical/acoustic and public-HTTPS checks. It is not a hidden technical failure.

## Static identity and boundary

- 861/861 files and 89,982,311 bytes match the manifest by SHA-256 and size.
- MIME inventory matches exactly: 780 MP3, 40 JSON, 23 JavaScript, 13 PNG, 3 HTML and 2 CSS.
- Manifest, deterministic tar, public tree and build identity match the supplied SHA-256 values.
- Audio allowlist has 543 exact entries, including 534 MP3 and six public package manifests. All bytes, sizes and MIME declarations match.
- Catalog, validation and NOTICES hashes match. Rights sentinel is exact. Validation reports all 534 assets decodable and keeps listening acceptance `NOT_CLAIMED`.
- Nine package IDs are unique; Shchedryk is the first/default package.
- No raw/source WAV/FLAC/OGG/ZIP, stem, bank, source lock, QA/test/output/node/dev payload, symlink, secret, localhost, loopback or `file:` URL was found.
- Public text contains none of the forbidden r7 material: `__private-astra__`, `privateAstraOverlay`, private candidate/overlay/risk labels, `K:`, `/srv/`, stale QA commit/verdict, `ANDROID_NOSTORE_CANDIDATE`, or `unchanged v002 control`.
- The schema-level boolean `privateLocalOverlay: false` remains as negative provenance in public manifests and validation code. It is not the removed `privateAstraOverlay` query/route, cannot select private delivery in the transformed public runtime, and is false for every staged package.

Declared public transforms were reproduced independently from exact Git bytes and matched the staged bytes exactly:

| File | Verified transform count |
|---|---:|
| `src/app.js` | 3 |
| `src/audio/web-audio-engine.js` | 1 |
| `src/core/astra-catalog-delivery.js` | 1 |
| `src/core/astra-package.js` | 1 |
| `index.html` public catalog meta | 1 |

All other reachable runtime bytes are exact Git bytes or CRLF-only normalization. No undeclared runtime mutation was found.

The build identity is non-self-referential and factually bounded:

- product commit/tree/runtime subtree are the exact r9 values;
- Audio handoff and all four Audio hashes are exact;
- `resources_without_build_identity` equals the independently computed 860-file tree with `build-identity.json` excluded;
- independent QA is `pending for this exact candidate` in staged bytes;
- listening acceptance is `not claimed`;
- physical phone/headphones are `not tested`;
- publication is `not performed`.

## Fresh browser/audio matrix

The exact r9 `public/` directory was served read-only with `Cache-Control: no-store`. Each run used a fresh headed Chromium context, the ordinary public entry point and low-level trusted touch input. No DOM-dispatched gameplay input or carried r7 browser state was used.

- All nine works were listed exactly once; default was Shchedryk.
- All six Astra packages were independently selected, loaded and run to their full authored tail.
- Start was naturally reachable and trusted-touch tappable: 390×844 required no scroll; 320×700 required one raw user-like swipe.
- A trusted touch on a moving plaque produced a matching voice start and nonzero browser PCM for all six packages.
- Same-clock pointer-to-browser-PCM observations were 120–141.333 ms. This is browser-render timing, not hardware output latency.
- Shchedryk exercised two authored holds with separate `pointerup` and `pointercancel`; Jingle Swing exercised its authored hold. Release traces and PCM captures passed without a stuck voice.
- Hands-off, empty tap and miss produced zero player-role solo PCM. Miss captures retained nonzero accompaniment PCM and continuing transport.
- Pause froze logical and beat positions. Continue resumed without reset or catch-up. Full completion and Restart reused prepared resources and preserved selected BPM.
- Slow/default/fast preparation retained pitch-preserving stretch evidence and `playbackRate=1` for authored playback.
- Original/Solo/Backing/Together previews used a separate paused transport and aligned source offset. Backing preview had zero solo-dry PCM; every preview required zero new requests/fetch/decode.
- Package persistence passed Shchedryk 130 → Western 146 → Shchedryk 130 → Western 146 → reload Western 146.
- After gameplay baseline, request events were zero and fetch/decode/stretch events were zero in every package run and controls run.
- Console errors, page errors, request failures and HTTP errors were zero.
- Public labels state `public Review derivative` and `слуховая приёмка не заявлена`.

Per-package observations:

| Package | Viewport | Pointer → browser PCM | Solo-dry peak | Miss backing peak | Holds | Full tail | Restart BPM | 24 assertions |
|---|---:|---:|---:|---:|---:|---|---:|---|
| Shchedryk industrial | 320×700 | 120 ms | 0.070368 | 0.257278 | 2 | complete | 130 | PASS |
| Jingle western | 390×844 | 120 ms | 0.154647 | 0.344285 | 0 | complete | 146 | PASS |
| Mozart power | 390×844 | 141.333 ms | 0.300833 | 0.293036 | 0 | complete | 186 | PASS |
| Mozart orchestra | 390×844 | 141.333 ms | 0.099022 | 0.137690 | 0 | complete | 151 | PASS |
| Jingle swing | 390×844 | 138.667 ms | 0.155166 | 0.273454 | 1 | complete | 202 | PASS |
| Dog waltz/polka | 390×844 | 130.667 ms | 0.245793 | 0.234208 | 0 | complete | 133 | PASS |

The controls run added 11/11 passing assertions. Across seven fresh result sets, all 155 assertions are true.

## Commands executed

From `experiments/music-performance/MUSIC-PERFORMANCE-01` unless noted:

```text
python qa/rev5/tools/verify_staged_v009_r9.py --stage K:\Agents\R4D\Music-Performance-01\Review\v009\composite-v009-2cfdf33-r9 ...
python qa/rev3/tools/no_store_server.py --root K:\Agents\R4D\Music-Performance-01\Review\v009\composite-v009-2cfdf33-r9\public --port 8898
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
```

The browser runner used exact r9 candidate/tree environment values, `QA_DELIVERY_MODE=public`, the existing MPQA probe, six fresh package contexts and one fresh controls context.

From `runtime/`:

```text
npm test                  # 65/65 PASS, including the new public-boundary regression
npm run check             # PASS
npm run integration-check # PASS
```

## Evidence map

- `qa/rev5/evidence/staged-v009-2cfdf33-r9/static.json` — exact identity, inventory, transforms, rights and public-boundary assertions.
- `qa/rev5/evidence/staged-v009-2cfdf33-r9/<package>/<viewport>/result.json` — six independent full-tail browser/audio runs.
- `qa/rev5/evidence/staged-v009-2cfdf33-r9/controls-390x844/result.json` — persistence, pause/BPM/Continue, four previews and post-input network gate.
- PNGs beside the JSON results — setup/performance/summary and controls portrait evidence.

## Limitations

- Headed desktop Chromium touch emulation is not a physical Android phone or human two-thumb comfort test.
- Browser graph PCM is upstream of the OS mixer, DAC, wired headphones and acoustic output. Physical audibility and end-to-end latency were not tested.
- Musical taste and listening acceptance remain Max's decision.
- This was a local immutable staging gate. No public HTTPS URL was tested, and no Review publication was performed.

Overall exact-candidate verdict: **STAGED_V009_R9_PASS_WITH_LIMITATIONS**.
