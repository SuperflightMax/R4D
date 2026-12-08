# MUSIC-PERFORMANCE-01 v006 — independent public preload postcheck

Verdict: **PUBLIC_V006_PRELOAD_FAIL**

The immutable public v006 payload is byte-for-byte self-consistent with its published 303-file allowlist, but that allowlist is incomplete relative to the exact candidate's 13-image preload contract. Two required UI sprites return 404. In both fresh headed Android-like contexts a trusted Start gesture therefore ends in `UI images were not prepared: The source image cannot be decoded`; performance never opens.

## Exact public identity and payload — PASS within the published allowlist

- Game URL: `https://superflight.space/review/r4d/music-performance-01/v006/`
- Listener URL: `https://superflight.space/review/r4d/music-performance-01/v006/listen/`
- Product candidate: `014b175ad6be90e13676d351ecb5b6085067d959`
- Runtime tree: `e8a8566b2cf9696a9568099e4f868ee7787d394b`
- Independent candidate QA: `48508e1aa4ae85d9bd6fd89aec37e0d3050d8a3d`
- Fetched `build-identity.json`: HTTP 200, 112,337 bytes, SHA-256 `d7abac067c33e513c336f1d1be2765351741c6b46a8c2cad7e3dcac296061112` — exact.
- Fresh no-store sweep of the identity's leaf list: 303/303 exact status, size, SHA-256 and MIME; 35,418,426 bytes total.
- Recomputed leaf tree: `0a114b5d0c17ae73c4fc7c1c8d37f60c4ad0f10103e28c7f21b8edf9eb664e86` — exact.
- Publisher manifest is 303 files and has exact SHA-256 `e585c9766c468d8c833f03c9e60424530b61baf9920523c74eb8c765b3fe1410`.

This proves that the deployed leaf matches the declared public payload. It does not prove that the allowlist contains every runtime dependency; the user-entry failure below demonstrates that it does not.

The server release-manifest, full-release-tree and published-snippet hashes are server-side metadata not exposed as public leaf resources. This postcheck independently verified the public payload/tree and build identity instead.

## Reproducible public blocker — FAIL

The exact candidate UI manifest requires one master plus 12 sprites. Public v006 publishes the master plus only 10 sprites. These two candidate resources are absent from both `build-identity.json` and the 303-file payload manifest and return HTTP 404:

| Required path | Candidate bytes | Candidate SHA-256 | Public |
| --- | ---: | --- | ---: |
| `assets/ui/rev2/sprites/success-consumed.png` | 81,061 | `b46bf52d30e6635d7d5b26374829603eed20a12c281b28b0787b0075cc5bd0bf` | 404 |
| `assets/ui/rev2/sprites/contact-two-finger.png` | 41,026 | `c3804054e21707646849c72feb55ca1dbc1933d34725eb9ede908f50b22ee1aa` | 404 |

Both files exist in exact candidate `014b175a`; their omission is a public payload/release defect, not a Product candidate absence.

## Fresh headed user-entry reproduction

Each run used a new headed Chromium browser/context, Android user agent, `isMobile=true`, `hasTouch=true`, device scale factor 2, a cache-busted HTTPS URL and raw trusted `Input.dispatchTouchEvent`. No DOM click, locator click, auto-scroll, `scrollIntoView`, `scrollTop`, mouse wheel or programmatic scrolling was used.

| Viewport | Natural swipes | Start target | Trusted Start | Result |
| --- | ---: | --- | --- | --- |
| 360×640 | 1 | 320×58 px, fully visible/hittable | `pointerdown → pointerup → click` | setup error; performance hidden |
| 320×568 | 1 | 280×58 px, fully visible/hittable | `pointerdown → pointerup → click` | same setup error; performance hidden |

Reproduction rate: 2/2 fresh contexts. Each has the same two 404 responses, two browser console resource errors and one uncaught page error. The UI status is exactly:

```text
Не удалось подготовить пакет: UI images were not prepared: The source image cannot be decoded.
```

Start reachability itself is fixed; the blocker occurs after the trusted Start gesture while preparing the exact preload set.

## Checks completed despite the entry blocker

- Setup exposes exactly the three current works and no A/B game option.
- Public motif data is present with static authored action counts 24/53/23 for Mountain King, Rondo and Wellerman.
- Build identity states `a_b_integrated_into_game:false`, `CURRENT_SELECTED_BY_MAX`, and current unchanged v002 control sound.
- Both setup comparison links are relative `./listen/`; the v006 listener returns 200.
- `/review/` and `/review/r4d/` return 200 and point to exact v006.
- Immutable v005, v004 and v002 roots remain reachable and their build-identity hashes are unchanged. The prior v005 public FAIL remains historical; it was not overwritten or reclassified.

## Checks blocked, not passed

Because the normal entry never reaches performance, this run cannot validly claim any of the following:

- 13/13 HTTP 200 + decoded before transport or `ui_resources_ready(13)`;
- motif/contact/miss/empty/hold/release interaction interval;
- total post-input network = 0 or audio fetch/decode = 0;
- trusted plaque non-zero PCM;
- Пульт freeze and separate Continue without reset/catch-up/touch-through;
- runtime loading of all three works.

These are **blocked by the reproducible public entry defect**, not silently inherited from local candidate QA.

## Commands and evidence

The independent runner used:

```text
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
SCENARIO_FILE=android_candidate_touch_gate_playwright.js
ANDROID_QA_PUBLIC_MODE=1
ANDROID_QA_SKIP_PUBLIC_PREFLIGHT=1
ANDROID_QA_PRELOAD_MODE=1
```

The exact 303-file sweep ran separately in its own cold context with `ANDROID_QA_ASSET_ONLY=1` and `ANDROID_QA_VERIFY_PUBLIC_ASSETS=1`, so the user-entry reproduction was not preceded by the sweep.

Evidence root: `qa/rev3/evidence/public-v006-preload-014b175a/`

- `asset-sweep/result.json` — exact identity, 303 resources, MIME/size/SHA/tree, listener, catalogs and immutable history.
- `360x640/result.json` and `320x568/result.json` — raw trusted Start traces, exact 404 URLs, UI status, console/page errors and runtime diagnostics.
- Each viewport contains initial, Start-reached and Start-failure screenshots.
- `public-summary.json` — bounded machine-readable verdict and contract mismatch.

## Bounded next step and limitations

Do not overwrite v006. Release needs a new immutable version whose public allowlist includes the two exact candidate sprites, followed by a fresh cold public postcheck of the full preload and interaction contract.

This evidence is headed desktop Chromium Android/touch emulation. It is not a physical Android phone, wired-headphone observation, acoustic proof or DAC-latency measurement. Technical QA does not replace Max's musical evaluation.
