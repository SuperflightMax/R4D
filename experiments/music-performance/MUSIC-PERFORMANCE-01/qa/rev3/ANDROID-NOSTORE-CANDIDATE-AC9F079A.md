# MUSIC-PERFORMANCE-01 rev3 — no-store candidate QA

Verdict: **ANDROID_NOSTORE_CANDIDATE_PASS_WITH_LIMITATIONS**

Candidate: `ac9f079a3feabc39a09d5b5bdb02b54d55a32aab`  
Runtime tree: `6aab085a3ac31b04beeb60297d5c8d07e8af232f`  
Branch: `codex/r4d-music-performance-01`

This is a fresh independent local candidate gate. The immutable public v007 failure was not reused as a PASS, no public URL was tested, and QA did not modify runtime, music, design, release, or server state.

## Exact identity and static gates

`HEAD`, the requested candidate SHA, and the runtime subtree matched exactly before testing. Relative to `014b175ad6be90e13676d351ecb5b6085067d959`, the candidate changes exactly four runtime files (`index.html`, `src/app.js`, `styles.css`, and `test/rev3-product.test.js`; 67 insertions, 40 deletions).

- `npm test`: 46/46 PASS.
- `npm run check`: PASS.
- `npm run integration-check`: PASS. The three packages remained 24/53/23 actions with the existing rev2 manifests, timbres, manual-tempo contracts, and 12 UI sprites.

## Independent headed browser observations

Both runs used fresh Chromium contexts with Android user agent, touch enabled, raw CDP touch events, and a read-only local server that returned `Cache-Control: no-store`. No DOM click, `scrollIntoView`, `scrollTop`, locator auto-scroll, or programmatic scrolling was used for the user flow.

| Observation | 360×640 | 320×568 |
| --- | ---: | ---: |
| Machine assertions | 36/36 | 36/36 |
| Natural swipes to Start | 1 | 2 |
| Start target | 320×58 CSS px | 280×58 CSS px |
| Source PNG 200 + `no-store` + `image/png` | 13/13 | 13/13 |
| Installed sources | 12 `data:image/png` + 1 master `blob:` | same |
| `ui_resources_ready` before `transport_start` | 13, seq 12 < 270 | 13, seq 12 < 270 |
| Atlas requests | 0 | 0 |
| Post-input requests, any scheme | 0 | 0 |
| Post-input HTTP requests | 0 | 0 |
| Post-input fetch/decode diagnostics | 0 | 0 |
| Browser mix PCM peak | 0.397537 | 0.466849 |
| Solo-dry peak | 0.217318 | 0.217115 |
| Decoded non-zero samples | 158,531 | 153,243 |
| Same-browser-clock pointerdown→source-start | 41.4 ms | 41.3 ms |
| Console/page/request/HTTP errors | 0 | 0 |

The rendered screenshots and computed styles showed the master observatory background plus the pending, down/contact, empty, hold-active, and hold-contact sprite states. The source properties stayed installed and decodable through End attempt → setup → Start; restart added zero requests.

The representative sequence covered motif hit, contact, miss, empty tap, explicit hold/release, stop/restart, and captured non-zero Web Audio PCM. After the performance baseline the complete sequence produced zero request events of any scheme and zero `fetch_start`/`decode_start` diagnostics.

The raw Pult tap contained no touch move and left the session intentionally paused. Beat, logical time, and tile geometry were byte-for-byte unchanged during the observation interval. A separate trusted Continue tap resumed forward progress without reset, catch-up, or touch-through.

All three works independently reached running state and rendered exactly 24/53/23 actions and tiles. Game settings retained the existing violin/harmonica and articulated/natural choices. There were no A/B choices in the game; the existing comparison link remains an inert navigation to the historical listener.

## Bounded `blob:` observation

Each cold run emitted exactly one Chromium `image` request event and internal 200 response for the master `blob:` URL while Start preparation installed and decoded it. This happened before transport, was not HTTP, and showed no external network transfer. The post-install decode/style audit itself emitted zero events; all post-input request counts remained zero; the same object URL remained valid across stop/restart without another event.

Per the CTO clarification, this bounded pre-transport internal event is evidence to report, not a candidate failure. It must not be described as an HTTP/network fetch or as work on touch→sound.

## Commands and evidence

Key commands:

```text
git rev-parse HEAD
git rev-parse HEAD:experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
git diff --stat 014b175...ac9f079 -- experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
npm test
npm run check
npm run integration-check
python qa/rev3/tools/no_store_server.py --root runtime --host 127.0.0.1 --port 8891
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
```

Evidence root: `qa/rev3/evidence/android-nostore-candidate-ac9f079a/`

- `summary.json` is the bounded machine-readable result.
- `360x640/result.json` and `320x568/result.json` contain traces, source/response contracts, assertions, errors, package counts, pause state, and PCM facts.
- Each viewport also contains the captured WebM mix and screenshots for initial, naturally reached Start, running, paused control, continued, and restarted states.

## Limitations

This is headed desktop Chromium Android/touch emulation, not a physical Android phone. Browser PCM proves a non-zero browser audio path but not acoustic audibility through wired headphones or physical DAC latency. The roughly 41 ms correlation is only the browser performance clock from trusted pointerdown to scheduled source start. Musical taste and human two-thumb naturalness remain Max's scope.

No publication was attempted. A future immutable public version still requires its own cold/cache-busted public postcheck.
