# MUSIC-PERFORMANCE-01 rev3 — public v003 independent postcheck

Verdict: **PUBLIC_V003_FAIL**

Observed 2026-12-08 13:32–13:39 Europe/Kyiv. The exact public v003 root rendered once in headed Chromium at the beginning of this independent run, but the deployment was removed before the identity and listener checks completed. At 13:38–13:39, cache-busted HTTPS requests to the root, `/listen/`, `/listen/comparison/`, and `build-identity.json` all returned nginx `404 Not Found`. The requested public release gate therefore fails on the observed public state.

## Expected identity

- runtime candidate: `44e98524a6e1fb685378338b520bcc2792df0fa3`
- runtime subtree: `9c6e6d64709c0c0d7530361f67f855a0c47b81a4`
- Music comparison commit: `a77090630eabaac52ff322906911543e8b0ed8f1`
- public tree SHA-256: `293f75f02d8aa7405df058a2ad6208675fb7d0968e784f6d4a1e9490cf1f520f`
- expected build identity SHA-256: `5d177750756c189d93e14efd4ef924ad94d3d71220e7aab6986f241d70366787`
- expected payload: 303 files / 35,411,563 bytes

Because public `build-identity.json` was already 404, none of these expected values can be promoted to an independently verified **public** identity in this run.

## Independent observations

| Check | Result | Evidence |
| --- | --- | --- |
| Initial user entry point | The v003 setup UI rendered in headed Chromium at 11:32:16 UTC, including the relative `./listen/` link. | `pre-rollback-root-snapshot.yml` |
| Current v003 root | **FAIL** — HTTP 404, HTML, 146 bytes. | `v003-root.headers.txt`, `v003-root.body`, both viewport screenshots |
| Current `/listen/` | **FAIL** — HTTP 404, HTML, 146 bytes. | `v003-listen.headers.txt`, `v003-listen.body` |
| Current `/listen/comparison/` | **FAIL** — HTTP 404, HTML, 146 bytes. | `v003-comparison.headers.txt`, `v003-comparison.body` |
| Current build identity | **FAIL** — HTTP 404 HTML instead of JSON; the full browser harness stopped here. | `v003-identity.headers.txt`, `v003-identity.body`, `public-v003-browser-qa.error.txt` |
| v001 preservation | **PASS** — identity HTTP 200, 53,703 bytes, SHA-256 `b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e`. | `v001-identity.*` |
| v002 preservation | **PASS** — identity HTTP 200, 83,157 bytes, SHA-256 `12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02`. | `v002-identity.*` |
| Review catalogs after rollback | **PASS for rollback state** — both catalogs HTTP 200; v003 absent, v002 still present. | `catalog-review.*`, `catalog-r4d.*` |

All four missing v003 endpoints returned the same 146-byte nginx body, SHA-256 `55f7d9e99b8e2d4e0e193b2f0275501e6d9c1ebd29cadbea6a0da48a8587e3e0`, with `Cache-Control: no-store` and `X-Frame-Options: DENY`.

## Framing blocker boundary

The release owner reported that the live `/listen/` shell refused its nested `/listen/comparison/` iframe. I did **not** independently reach that listener state before v003 was rolled back, so I do not label the reported UI failure as an independently reproduced browser observation. The contemporaneous Review server responses for the current v003 404s and preserved v001/v002 identities all carry `X-Frame-Options: DENY`, which is consistent with that failure, but it is not a substitute for a capture of the live v003 comparison response.

The independently sufficient blocker is the current public 404 state.

## Required matrix not claimable

The following checks are **not executed / not claimable**, rather than PASS:

- published manifest/resource allowlist, hashes, sizes, MIME and private-reference scan;
- root → listener → back navigation at 390×844 and 320×700;
- 9 current/A/B references: public decode, trusted play and nonzero PCM;
- A/B interactive start, tap, pause/resume and AudioWorklet behavior;
- game pause/control/manual-step/autosave and three-work smoke;
- public console/network/404 cleanliness of reachable v003 resources.

The two responsive screenshots demonstrate the current 404 only. They are not UI or mobile-emulation PASS evidence. No browser run here is physical-phone, wired-headphone, DAC-latency or human musical-taste evidence.

## Commands

```powershell
npx.cmd --yes --package @playwright/cli playwright-cli --session publicv003 open "https://superflight.space/review/r4d/music-performance-01/v003/?qa=1" --headed
npx.cmd --yes --package @playwright/cli playwright-cli --session publicv003 snapshot

$env:PLAYWRIGHT_PACKAGE='E:\Caches\npm\_npx\423231821c231c73\node_modules\playwright'
$env:PLAYWRIGHT_EXECUTABLE='E:\Caches\playwright\chromium-1208\chrome-win64\chrome.exe'
$env:SCENARIO_FILE='public_v003_browser_qa_playwright.js'
node experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/tools/run_product_candidate_browser_qa.mjs

curl.exe -sS -L -D <evidence>/<name>.headers.txt -o <evidence>/<name>.body "<cache-busted-https-url>"
Get-FileHash -Algorithm SHA256 <evidence>/<name>.body

npx.cmd --yes --package @playwright/cli playwright-cli --session publicv003post open "https://superflight.space/review/r4d/music-performance-01/v003/?_qa_cb=public-v003-postcheck-screenshot-20261208" --headed
npx.cmd --yes --package @playwright/cli playwright-cli --session publicv003post resize 390 844
npx.cmd --yes --package @playwright/cli playwright-cli --session publicv003post screenshot --filename <evidence>/public-v003-root-404-390x844.png --full-page
npx.cmd --yes --package @playwright/cli playwright-cli --session publicv003post resize 320 700
npx.cmd --yes --package @playwright/cli playwright-cli --session publicv003post screenshot --filename <evidence>/public-v003-root-404-320x700.png --full-page
```

## Release-gate next step

Do not overwrite or restore this immutable v003 as if it had passed. Publish the corrected composition as a new immutable version, then request a fresh cache-busted public QA run against that exact leaf. The new run must complete identity/resource verification and the browser-audio matrix from the real user entry point.
