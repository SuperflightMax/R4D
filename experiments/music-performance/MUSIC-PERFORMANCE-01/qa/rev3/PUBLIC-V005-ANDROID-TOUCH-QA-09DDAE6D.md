# MUSIC-PERFORMANCE-01 v005 — independent public Android-touch postcheck

Verdict: **PUBLIC_ANDROID_TOUCH_FAIL**

The immutable public v005 deployment is exact and the repaired Start/Пульт/Continue flow works, but the required cold post-input network count is not zero. The same three UI image requests start after the first trusted plaque input in both independent Android-like browser contexts.

## Exact public identity — PASS

- Game URL: `https://superflight.space/review/r4d/music-performance-01/v005/`
- Historical listener: `https://superflight.space/review/r4d/music-performance-01/v005/listen/`
- Candidate: `09ddae6dd6a5a5a57dc4dd012a2042df194f8d97`
- Runtime subtree: `819c3d91b60226bd3c53e7b02434514a3fa2979e`
- Independent candidate QA: `6793b52d89c6a2822ab382baa2f9167986b7f123`
- Fetched `build-identity.json`: 112,234 bytes, SHA-256 `38d9c9e852a9c60e8f55ce5de5e1d55232d0942b5c6c093e77aafdb2f63f1426` — exact.
- Cold/no-store resource sweep: 303/303 status, byte size, SHA-256 and MIME checks passed; 35,416,824 bytes total.
- Recomputed public payload tree from the fetched leaf bytes: `a49a49c772e2a1bcc244760a6da375c766456ac6d038c2585da927541e6ff865` — exact.
- Identity states `a_b_integrated_into_game:false`, current selected v002 control sound, and `runtime_listen_contract:"./listen/"`.

The supplied server release-manifest, full-release-tree and published-snippet hashes are server-side release metadata and were not exposed as public leaf resources; this postcheck independently verified the public payload and build identity instead.

## User entry and touch flow — PASS

Both runs used fresh headed Chromium contexts with Android user agent, `isMobile=true`, `hasTouch=true`, device scale factor 2 and cache-busted HTTPS. Game gestures were raw `Input.dispatchTouchEvent`; no DOM click, locator click, locator auto-scroll, `scrollIntoView`, `scrollTop`, mouse wheel or programmatic scrolling was used for Start, Пульт, Continue or the sampled plaque.

| Viewport | Natural swipes to Start | Start target | Pause freeze | Continue |
| --- | ---: | --- | --- | --- |
| 360×640 | 1 | 320×58 px, fully visible/hittable | beat/logical/tile positions unchanged over 500 ms | same session resumes; no reset/catch-up |
| 320×568 | 2 | 280×58 px, fully visible/hittable | beat/logical/tile positions unchanged over 500 ms | same session resumes; no reset/catch-up |

Each clean Пульт gesture contained `touchstart → touchend` with no `touchmove`, followed by trusted `pointerdown → pointerup → click`. The overlay remained visible and session status remained `paused`. A separate Continue gesture resumed the session. Visual evidence confirms complete Start, retained pause overlay and return to the playfield.

## Game/audio/catalog observations — PASS where stated

- Mountain King, Rondo and Wellerman started from the public user entry: 24/24, 53/53 and 23/23 actions/plaques, all `running`.
- No A/B option exists in game controls. The relative `./listen/` links resolve within v005 and the listener returns HTTP 200.
- Trusted plaque pointerdown produced non-zero solo-dry PCM and independently decoded browser mix PCM:
  - 360×640: solo-dry peak `0.216434`, mix peak `0.398500`, 153,244 non-zero samples;
  - 320×568: solo-dry peak `0.217550`, mix peak `0.478235`, 153,244 non-zero samples.
- Audio `fetch_start`/`decode_start` after plaque input: 0 in both runs.
- Console errors: 0; page errors: 0; HTTP ≥400: 0.
- `/review/` and `/review/r4d/` both return 200 and contain canonical links to exact v005.
- Immutable history remains exact and reachable:
  - v004 identity SHA-256 `6379b958ce601b099aa0f0837c479c9e62bf0bcbaf47840b77a5e924504443f7`;
  - v002 identity SHA-256 `12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02`.

Two `net::ERR_ABORTED` observations in the 360 profile are the background image request cancelled by the harness's later intentional package navigations. They have no HTTP error response, do not occur in the 320 profile, and are classified separately from the blocker below.

## Reproducible blocker — FAIL

Immediately before the first trusted plaque touch, the harness recorded the current request count. During the following touch/capture interval, both fresh contexts started exactly these three GET requests:

```text
assets/ui/rev2/sprites/short-down.png
assets/ui/rev2/sprites/contact-left.png
assets/ui/rev2/sprites/short-miss.png
```

- 360×640: post-input requests = 3.
- 320×568: post-input requests = 3.
- Reproduction rate: 2/2 cold, cache-busted contexts.

These are UI sprites, not audio resources, so actual audio stayed non-zero and audio fetch/decode stayed zero. Nevertheless the assigned public gate explicitly requires total post-input network = 0; v005 does not satisfy it.

## Evidence

Evidence root: `qa/rev3/evidence/public-v005-android-09ddae6d/`

- `360x640/result.json` — full 303-resource/identity/tree/catalog/history sweep plus touch/audio trace.
- `320x568/result.json` — independent cold reproduction of the touch flow and post-input requests.
- Each viewport contains initial, Start-reached, after-Start, paused-control and after-Continue screenshots plus actual browser mix WebM.
- 360×640 WebM SHA-256: `67c2208c5b0986e2cb77ef3e7defb1da29fe2f592513d4d5e7eafb1218542b43`.
- 320×568 WebM SHA-256: `e6e8d33791e9b86443f638d125be43b59534f508e76c126e2068b09b3e22bac9`.

## Bounded next step and limitations

Do not overwrite v005. Product/Release needs a new exact candidate/version in which these state sprites are available before gameplay input, followed by a fresh cold public postcheck proving zero requests after the plaque touch.

This evidence is desktop Chromium Android/touch emulation. It is not a physical Android phone, wired-headphone observation, acoustic proof or DAC-latency measurement. Technical QA does not replace Max's musical evaluation.

