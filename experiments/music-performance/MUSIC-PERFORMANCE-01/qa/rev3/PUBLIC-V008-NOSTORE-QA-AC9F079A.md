# MUSIC-PERFORMANCE-01 v008 — independent public no-store postcheck

Verdict: **PUBLIC_V008_NOSTORE_PASS_WITH_LIMITATIONS**

- Public URL: `https://superflight.space/review/r4d/music-performance-01/v008/`
- Runtime candidate: `ac9f079a3feabc39a09d5b5bdb02b54d55a32aab`
- Runtime tree: `6aab085a3ac31b04beeb60297d5c8d07e8af232f`
- Candidate QA: `ba514c7029f0a9af9a552d7d23de0be7e4934916`

This is a new public-byte and browser postcheck. It does not inherit the local candidate verdict or a previous browser context. QA did not modify runtime, music, design, release, server, or catalog state and did not publish anything.

## HTTPS identity and 305-file manifest — PASS

- `build-identity.json`: HTTPS 200, `Cache-Control: no-store`, 113,695 bytes, SHA-256 `ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4`.
- Embedded candidate, runtime subtree and independent QA commit match the exact assigned values.
- The identity manifest lists 304 resources; adding `build-identity.json` gives the exact 305-file public payload.
- Independent cache-busted sweep: 305/305 pass HTTP status, byte size, SHA-256 and MIME; total 35,543,417 bytes.
- Recomputed public payload tree: `b3481df87a399feada65b583c4ba97006943b6c969a3549a6f4ca1b3f189070f` — exact.
- Required-resource 404s: 0. Text-resource localhost, loopback, private-IP, `file://`, `E:` or `K:` references: 0.
- Relative `./listen/` resolves inside v008 and returns 200.

## Two fresh raw-touch entries — PASS

The final observations came from two separate newly launched headed Chromium processes/contexts. Each used an Android user agent, `isMobile=true`, `hasTouch=true`, device scale factor 2, a unique cache-buster and the ordinary public entry. User actions were raw trusted touch; no DOM click, locator click, auto-scroll, `scrollIntoView`, `scrollTop` or programmatic scrolling was used.

| Observation | 360×640 | 320×568 |
| --- | ---: | ---: |
| Machine assertions | 37/37 | 37/37 |
| Natural swipes to Start | 1 | 2 |
| Start target | 320×58 CSS px | 280×58 CSS px |
| UI source PNG 200 + `no-store` + `image/png` | 13/13 | 13/13 |
| Installed sources | 12 data PNG + 1 master blob | same |
| `ui_resources_ready(13)` before transport | PASS | PASS |
| Atlas requests | 0 | 0 |
| Post-input requests, any scheme | 0 | 0 |
| Post-input HTTP responses | 0 | 0 |
| Post-input `fetch_start` / `decode_start` | 0 | 0 |
| Browser mix PCM peak | 0.470989 | 0.393318 |
| Solo-dry peak | 0.217550 | 0.199207 |
| Decoded non-zero samples | 153,248 | 153,246 |
| Same-browser-clock pointerdown→source-start | 42.2 ms | 31.7 ms |
| Console/page/request/HTTP errors | 0 | 0 |

The rendered screenshots and computed styles show the master observatory background plus pending, down/contact, empty, hold-active and hold-contact visual states. The representative bounded sequence covered motif hit, contact, miss, empty tap, explicit hold/release, then End attempt → setup → restart.

After the performance-ready/source-install baseline, that complete gameplay/control/restart interval emitted zero request events of any scheme. It also emitted zero HTTP responses and zero audio fetch/decode diagnostics. The separate later navigation used to load other works is intentionally outside this gameplay-input interval.

Each cold run observed exactly one internal Chromium `blob:` image request/200 response while the master image was installed and decoded before transport. It was not HTTP, caused no external network transfer, and did not recur during style audit, gameplay, stop or restart. This is the explicitly permitted bounded pre-transport blob event.

## Controls, works and browser audio — PASS

- Trusted Start opened performance.
- A clean trusted Пульт tap left the session paused. Beat, logical time and tile geometry were unchanged across the pause observation.
- A separate Continue tap resumed forward movement without touch-through, reset or catch-up.
- Stop/restart preserved the installed UI sources and generated zero new requests.
- Mountain King, Rondo and Wellerman each reached running state in both fresh contexts with exact action/tile counts 24/24, 53/53 and 23/23.
- Trusted plaque input produced non-zero solo-dry and decoded browser PCM.
- Game settings contain the current control music, violin/harmonica and articulated/natural choices. There are zero A/B game options; the comparison link remains separate navigation.

Captured mix SHA-256:

- 360×640: `65180921f6b3f1849fbf29e68c2c68d2673c50e5f75bf47f49e6f1f684c8a0f1`
- 320×568: `78cf636824972c61aaaddd001209956e99b6d3b7221d4b3d71db64ec2bf93777`

## Catalog and immutable history — PASS

- `/review/` and `/review/r4d/` return 200 and link to v008 as current.
- v007, v006 and v005 remain labeled historical Public QA failures in the R4D catalog.
- v001, v002, v004, v005, v006 and v007 roots and `build-identity.json` return 200; their identity SHA-256 values remain exact and unchanged.

## Commands and evidence

The exact payload sweep ran by itself in a fresh headed context with:

```text
SCENARIO_FILE=android_candidate_touch_gate_playwright.js
ANDROID_QA_PUBLIC_MODE=1
ANDROID_QA_ASSET_ONLY=1
ANDROID_QA_VERIFY_PUBLIC_ASSETS=1
ANDROID_QA_EXPECTED_PUBLIC_FILES=305
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
```

The two user-flow processes used `ANDROID_QA_SKIP_PUBLIC_PREFLIGHT=1`, `ANDROID_QA_PRELOAD_MODE=1`, `ANDROID_QA_DATA_UI_MODE=1` and `ANDROID_QA_RUN_PACKAGES=1` so each user entry began from its own cold context rather than a preflight-warmed context.

Evidence root: `qa/rev3/evidence/public-v008-nostore-ac9f079a/`

- `asset-sweep/result.json` contains the 305-resource identity/MIME/hash/size/tree sweep, forbidden-reference scan, listener, catalogs and immutable history.
- `360x640/result.json` and `320x568/result.json` contain trusted touch traces, preload/transport order, UI source contracts, post-input request/diagnostic traces, pause invariants, package counts and PCM facts.
- Each viewport includes screenshots and the captured browser mix.
- `public-summary.json` is the bounded machine-readable verdict.

## Limitations

This is headed desktop Chromium Android/touch emulation, not a physical Android phone. Browser PCM and browser-clock correlation do not prove acoustic audibility through wired headphones or physical DAC latency. Human two-thumb naturalness and musical taste remain Max's scope.
