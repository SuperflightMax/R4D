# MUSIC-PERFORMANCE-01 rev5 — independent public v009 HTTPS QA

Date: 2026-12-18

Role: `technical-qa-r4d-music-performance-01`

Verdict: **PUBLIC_V009_HTTPS_PASS_WITH_LIMITATIONS**

## Exact public identity

- URL: `https://superflight.space/review/r4d/music-performance-01/v009/`
- Product commit: `2cfdf335889b07c7814dffc3e98f1f91025d9929`
- Runtime subtree: `51db4716924e9acd316dc2eea348d7037d729a85`
- Candidate QA: `9d3a3cff0f5503f292a5e1fcc7244cbd294d0de4`
- Release commit: `e7031b4be04863f5eb7b895e9e786aadc813891a`
- Server manifest: `e5d215ac00357c3c0444e1108c4e8bc78c7530f2ef88be932bec49056509fd87`
- Release tree: `acaf5f8e8ab6304feb5e62091c85fa1ea1cafeead2f865074ab98ab9605e1ccd`
- Published snippet: `c97d0ea63294510b750581200fcb393dd5da9393f32417c5b7bc6017b65ba3d6`

The exact release receipt at the release commit contains those identities and records immutable publication. This QA did not mutate the server, product, catalog or release and did not reuse the release-owner postcheck as evidence.

## Verdict

**PASS** for the independently observed public HTTPS leaf. The public bytes checked against the committed payload manifest are exact, catalogs point to current v009 and retained v008 history, six new packages prepare from the public origin, and the focused trusted-touch/browser-audio slice passes.

`WITH_LIMITATIONS` records the physical/acoustic boundary and the deliberately focused nature of this postcheck. The complete six-package full-tail matrix was already a separate local candidate gate and was not repeated here.

## External HTTPS bytes and catalogs

A fresh cache-buster was used for every request. The independent checker fetched 69 public v009 resources:

- all 68 public text resources from the exact 861-file payload manifest;
- the representative Shchedryk backing MP3.

All 69 returned HTTP 200 from `https://superflight.space`, with exact size, SHA-256 and MIME. This includes:

- `build-identity.json`;
- `NOTICES.json`;
- `PUBLIC-ASSET-ALLOWLIST.json`;
- public Astra catalog and validation;
- all six public runtime manifests;
- all public HTML, JavaScript, JSON and CSS;
- `assets/audio/r4d-music-shchedryk-industrial-rev5-01/backing.mp3`: 2,038,177 bytes, `audio/mpeg`, SHA-256 `2b5dafaf84b76959b8856029b935bb5f9cd1ca96ef559bb561ddebc902520b46`.

No fetched public text contained localhost/loopback, `file:`, Windows/private/server paths, `__private-astra__`, `privateAstraOverlay`, private candidate/overlay/risk labels or stale QA/v002 identity text.

Catalog observations:

- `/review/` exact SHA-256: `8d72ce96e16a9e222d7ed33d6bc3b2896ca942bac71e8c5a9cc16d5b81b12a3f`; current link is v009 and its history link targets the R4D history section.
- `/review/r4d/` exact SHA-256: `26ed4abe1d9d360b376ed9bd9db735c72ab1a5e2c5c4c80a5a5f5d635f3d98db`; v009 is current and v008 remains in history after it.
- Direct v008 `build-identity.json` remains HTTP 200 with unchanged SHA-256 `ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4`.

All observed catalog and asset responses included `Cache-Control: no-store` and HSTS. No redirect escaped the expected HTTPS origin.

## Fresh public browser observations

Six new headed Chromium contexts were created directly against the public URL. The Shchedryk context used 320×700 and a focused gameplay/audio flow. Five other Astra packages used independent 390×844 preparation spot-checks. No local r9 browser state or Lead context was reused.

- Each context exposed nine works with Shchedryk as default.
- All six new packages were selected and independently prepared from their public manifest/assets; `transport_start.song_id` matched the selected package.
- Start was naturally reachable and activated by a low-level trusted touch. At 320×700 it required one ordinary raw swipe; at 390×844 it was visible without scrolling.
- All HTTP(S) browser requests stayed on `https://superflight.space/review/r4d/music-performance-01/v009/`. One internal pre-performance `blob:` image request was observed; it was not network traffic. No localhost/private request occurred.
- Console errors, page errors, failed requests and HTTP errors were zero in all six contexts.

Focused Shchedryk interaction at 320×700:

- trusted moving-plaque `pointerdown` resolved the correct note and started the matching authored phrase;
- browser graph solo-dry PCM peak was `0.075489`;
- same-clock pointer-to-browser-PCM observation was 120 ms;
- the authored hold started and remained unreleased for the 450 ms held interval;
- a trusted `pointercancel` then produced the matching `voice_release_request` at the cancel audio time;
- the next intentional miss produced `action_missed`, zero solo-dry PCM, accompaniment peak `0.432243`, continuing backing and no player voice start;
- from the first gameplay-input baseline through tap, hold, cancel and miss: request events `0`; fetch/decode/stretch events `0`.

Browser assertion summary:

| Public context | Viewport | Scope | Assertions | Result |
|---|---:|---|---:|---|
| Shchedryk industrial | 320×700 | trusted tap, hold/cancel, miss, PCM/network | 9 | PASS |
| Jingle western | 390×844 | public preparation spot-load | 5 | PASS |
| Mozart power | 390×844 | public preparation spot-load | 5 | PASS |
| Mozart orchestra | 390×844 | public preparation spot-load | 5 | PASS |
| Jingle swing | 390×844 | public preparation spot-load | 5 | PASS |
| Dog waltz/polka | 390×844 | public preparation spot-load | 5 | PASS |

All 34 browser assertions are true.

## Commands executed

```text
python qa/rev5/tools/verify_public_v009_https.py --base-url https://superflight.space/review/r4d/music-performance-01/v009/ ...
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
```

The browser runner used the exact Product/runtime identities, unique cache-busters, fresh mobile/touch contexts, the existing MPQA probe and `qa/rev5/tools/public_v009_https_browser_gate_playwright.js`.

## Evidence map

- `qa/rev5/public-v009/evidence/https-static.json` — 69 external resource observations, hashes/MIME, catalog links, v008 identity and public-text scan.
- `qa/rev5/public-v009/evidence/browser/<package>/<viewport>/result.json` — six fresh public browser contexts.
- PNGs beside the Shchedryk and Western results — 320×700 and 390×844 setup/performance evidence.

## Limitations

- Desktop Chromium touch emulation is not a physical phone or human two-thumb test.
- Browser graph PCM is upstream of the OS mixer, DAC, wired headphones and acoustic output. Audibility at the ear and hardware latency were not tested.
- The six-package full-tail matrix was not repeated in this focused public postcheck; public preparation was independently observed for every new package, while the tap/hold/miss audio slice used Shchedryk.
- Musical taste and listening acceptance remain Max's decision.

Overall public verdict: **PUBLIC_V009_HTTPS_PASS_WITH_LIMITATIONS**.
