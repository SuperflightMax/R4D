# MUSIC-PERFORMANCE-01 v007 — independent public packaging-complete postcheck

Verdict: **PUBLIC_V007_PRELOAD_FAIL**

Public v007 fixes the v006 incomplete-allowlist defect: the deployment is exact, the identity declares all 13 UI preload paths with `runtime_ui_preload_contract_complete:true`, every path returns the expected PNG bytes, and the normal trusted-touch Start reaches performance in both viewports. The assigned total post-input network contract nevertheless fails in 2/2 fresh contexts: state changes issue seven new HTTP requests because the immutable public assets are served with `Cache-Control: no-store`.

## Exact identity and public payload — PASS

- Game URL: `https://superflight.space/review/r4d/music-performance-01/v007/`
- Listener URL: `https://superflight.space/review/r4d/music-performance-01/v007/listen/`
- Product candidate: `014b175ad6be90e13676d351ecb5b6085067d959`
- Runtime tree: `e8a8566b2cf9696a9568099e4f868ee7787d394b`
- Candidate QA: `48508e1aa4ae85d9bd6fd89aec37e0d3050d8a3d`
- `build-identity.json`: HTTP 200, 113,696 bytes, SHA-256 `57eb9750a4e1bf5735282e25a675588d2f4d0e7fefd3cee4d0edea707cd14a2a` — exact.
- Independent no-store sweep: 305/305 resources pass HTTP status, byte size, SHA-256 and MIME; 35,541,872 bytes total.
- Recomputed public tree: `05aeee55612578f5af6361c6537f5b39c4966d0f92515fba9eb7daf826597e7f` — exact.
- Payload manifest SHA-256: `648cd868ec2e21c822d6a657a3627445c1ccb79c4bba8ddf60f404c8c5f8a9b8` — exact.

The supplied server release-manifest, full-release-tree and published-snippet hashes are server-side metadata not exposed as public leaf resources. This postcheck independently verified the public identity and every public payload byte.

## Packaging-completeness recovery — PASS

The exact identity contains 13 unique `runtime_ui_preload_contract` paths and `runtime_ui_preload_contract_complete:true`. The fresh resource sweep verifies all 13 as HTTP 200, `image/png`, exact size and SHA-256. In particular:

- `success-consumed.png`: SHA-256 `b46bf52d30e6635d7d5b26374829603eed20a12c281b28b0787b0075cc5bd0bf`;
- `contact-two-finger.png`: SHA-256 `c3804054e21707646849c72feb55ca1dbc1933d34725eb9ede908f50b22ee1aa`.

Both headed user runs independently observe:

- expected paths = requested before performance = successful before performance = 13/13;
- `ui_resources_ready` reports `count:13` before `transport_start`;
- no atlas request;
- trusted raw-touch Start opens performance.

This closes the exact v006 404/setup blocker.

## Trusted-touch, transport and audio observations — PASS where stated

Each run used a separate headed Chromium browser/context, Android user agent, `isMobile=true`, `hasTouch=true`, device scale factor 2 and a cold cache-busted HTTPS entry. Start, Пульт, Continue and gameplay contacts used raw trusted touch input without DOM click, locator click, auto-scroll, `scrollIntoView`, `scrollTop`, mouse wheel or programmatic scrolling.

| Viewport | Natural swipes | Start target | Pause freeze | solo-dry peak | decoded mix peak |
| --- | ---: | --- | --- | ---: | ---: |
| 360×640 | 1 | 320×58 px | beat/logical/tile deltas exactly 0 | 0.217550 | 0.460840 |
| 320×568 | 2 | 280×58 px | beat/logical/tile deltas exactly 0 | 0.217232 | 0.487176 |

- A clean Пульт tap leaves the overlay intentionally paused; a separate Continue resumes the same session without reset, catch-up or touch-through.
- Both runs complete representative motif/contact/miss/empty/hold/release observations.
- Trusted plaque input produces non-zero browser PCM: 147,953 and 153,235 decoded non-zero samples.
- Audio diagnostic `fetch_start` / `decode_start` after input is 0 in both contexts.
- The 360×640 package smoke starts Mountain King, Rondo and Wellerman with exact runtime action/tile counts 24/24, 53/53 and 23/23.
- Game controls expose current selected v002 control music only; no A/B game option is present.
- The bounded normal user-flow interval has console errors 0, page errors 0, request failures 0 and HTTP errors 0 in both contexts.

Two later `net::ERR_ABORTED` master-image requests in the 360 profile occur only when the harness navigates away between the separate package starts; they have no HTTP error response and are recorded outside the bounded normal user-flow interval.

## Reproducible zero-network blocker — FAIL

Immediately after the recorded performance-ready baseline, the same seven UI-state URLs generate new GET requests in both fresh contexts:

```text
assets/ui/rev2/sprites/short-down.png
assets/ui/rev2/sprites/contact-left.png
assets/ui/rev2/sprites/short-miss.png
assets/ui/rev2/sprites/empty-tap.png
assets/ui/rev2/sprites/hold-active.png
assets/ui/rev2/sprites/contact-right.png
assets/ui/rev2/sprites/hold-release.png
```

- Total post-input requests: 7 at 360×640 and 7 at 320×568.
- Already after the first trusted plaque input: 3 requests in each context (`short-down`, `contact-left`, `short-miss`).
- The requests receive new HTTP 200 responses whose `Cache-Control` is `no-store`; this is not merely a log of state transitions.
- Audio fetch/decode remains zero, but the assigned requirement is total post-input network = 0, so the public gate is not satisfied.

The evidence supports a narrow mechanism: v007 publishes and decodes all sprites, but later URL-based UI state application cannot reuse them under the public `no-store` response policy and transfers them again.

## Catalog/history — PASS

- `/review/` and `/review/r4d/` return 200 and point to v007 as current.
- The R4D history labels v006 `Public QA FAIL · incomplete allowlist` and v005 `Public QA FAIL · сохранена immutable`.
- Immutable v006, v005, v004 and v002 roots remain reachable and their exact build-identity hashes are unchanged.
- Relative `./listen/` resolves inside v007 and returns 200.

## Commands and evidence

The exact 305-file sweep ran alone in a fresh context:

```text
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
ANDROID_QA_PUBLIC_MODE=1
ANDROID_QA_ASSET_ONLY=1
ANDROID_QA_VERIFY_PUBLIC_ASSETS=1
ANDROID_QA_EXPECTED_PUBLIC_FILES=305
```

The two user entries then ran in separate cold contexts with `ANDROID_QA_SKIP_PUBLIC_PREFLIGHT=1`, `ANDROID_QA_PRELOAD_MODE=1` and raw trusted touch.

Evidence root: `qa/rev3/evidence/public-v007-preload-014b175a/`

- `asset-sweep/result.json` — identity, 305 resources, preload subset, MIME/size/SHA/tree, catalogs and immutable history.
- `360x640/result.json` and `320x568/result.json` — raw touch, preload/transport traces, response cache headers, Pause/Continue, representative interactions and PCM analysis.
- Browser mix WebM SHA-256: 360×640 `0235bd207fc953fff1ec64b2aa3879d8e4b42c0290e8fce84b9e276e3d4c974d`; 320×568 `51dde0062a1f6a0eac0c6734d4ddc6e57992874b7397fad3cdcc8fd0a060d8f5`.
- Each viewport includes initial, Start-reached, after-Start, paused-control and after-Continue screenshots.
- `public-summary.json` — bounded machine-readable verdict.

## Next gate and limitations

Do not overwrite v007. A new immutable candidate/version must make the public UI-state transition reuse already prepared image bytes under the actual Review cache policy, then repeat the same cold public gate. This can be solved either in the runtime resource-use contract or in the explicitly controlled immutable-asset serving policy; Technical QA does not select or implement the fix.

This evidence is headed desktop Chromium Android/touch emulation. It is not a physical Android phone, wired-headphone observation, acoustic proof or DAC-latency measurement. Technical QA does not replace Max's musical evaluation.
