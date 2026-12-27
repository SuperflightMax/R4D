# MUSIC-PERFORMANCE-01 rev6 v010 — independent public HTTPS QA

Verdict: **FAIL** for the exact public post-release gate.

The public bytes and the complete 320×700 interaction flow pass, but the
required fresh 390×844 normal entry did not reach the performance view in two
independent attempts: first within 600 seconds, then within 900 seconds. This
is a reproducible public preparation blocker. No product, release, nginx,
catalog, v009 or production mutation was performed, and QA did not invoke
rollback.

## Exact release under test

| Item | Verified value |
| --- | --- |
| Public URL | `https://superflight.space/review/r4d/music-performance-01/v010/` |
| Release commit | `9001264f0544ffb9f52cb6420e0f48f1e9432bb5` |
| Product | `85df24186a757120337520798ba2a65723ce6de4` |
| Runtime subtree | `f909a7bd5dfd8699ee1a05f913482b58e84917d2` |
| Local candidate QA | `78207725b7377416518af53e7e551bde8c619d35`, `PASS` (not reused as public PASS) |
| Payload manifest | `187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e` |
| Public payload tree | `175b0e345b04bce693a762d7c1406edf56f05957a17a226ea78999652ff021be` |
| Payload tar | `57c4e047d84b3711e2a6425f57cb6b3ba00f561f98bd3c1d199eb115e957c1c7` |
| Server release manifest receipt | `07343cfbde74cad518aa8375b8de5e048f2f66c474daae9f643e822aa0df0a80` |
| Release tree receipt | `25f0dec10e68d6dbe90faf12874db63488c5959252d7f4703e07c700415bf8c5` |

The exact `PUBLICATION-v010.json` is present in release commit `9001264f…`
as Git blob `5cf7833dd2bd5b5111d271b2548b9fd8153fcb79`; its SHA-256 is
`c767b521189564a62bc52587e8fcee83b8006a3b382261a898d5c4b0a37054d2`.
It records status
`PUBLISHED_REVIEW_LEAD_POSTCHECK_PASS_INDEPENDENT_PUBLIC_QA_PENDING` and the
same Product, QA, payload, server-manifest and preservation identities above.
`build-identity.json` is intentionally not part of v010 payload and returns
404; the public delivery is pinned by the exact payload manifest plus release
receipt rather than by inventing a new identity file.

## Exact HTTPS byte/MIME gate — PASS

The independent verifier downloaded complete response bodies from the exact
HTTPS route with a unique cache-buster and recomputed size, SHA-256 and MIME
for every allowlisted resource.

- 2,220/2,220 resources; 337,922,372 bytes; tree exact.
- MIME inventory: 1,349 `audio/wav`, 780 `audio/mpeg`, 48 JSON, 25 JavaScript,
  13 PNG, 3 HTML and 2 CSS.
- Representative WAV:
  `assets/audio/rev6-difficulty/levels/rev6-dog-polka-difficulty-v003/subdivisions/phrase-002-moment-01.wav`;
  144,764 bytes; `audio/wav`; SHA-256
  `8328843a2b9b01724831d4b8e374ba2fb09cbde8405dfe6ea376e70dd95f08ab`.
- `/review/` and `/review/r4d/` match the exact release-record hashes and both
  contain the v010 entry.
- v009 identity remains
  `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`;
  representative v009 HTML/CSS/JS/JSON/MP3/PNG also match its immutable local
  manifest. V008 identity remains `ac82dcf8…`.
- `rev6-qa-export.json`, `rev6-payload-manifest.json`, `build-identity.json`,
  `private.zip` and `source.flac` return 404.
- Forbidden payload paths and public text references to private overlays,
  `K:`, `E:`, `/srv/`, localhost, `file://` or secrets: 0.

The exhaustive first pass took 1,165.172 seconds. It proved 2,213 resources
and observed seven `RemoteDisconnected` transport interruptions without an
HTTP response. A separate exact retry fetched and verified all seven in 4.041
seconds. The retained first-pass and aggregate evidence distinguish transient
transport closure from a byte/MIME mismatch; aggregate failures are zero.

## Fresh 320×700 browser — PASS with slow-preparation limitation

The browser was a new headed Chrome context with an empty context cache and a
unique URL cache-buster. Start was reached through one ordinary raw-touch
swipe and activated by a trusted touch.

- DOM content loaded: 3.676 s.
- Start preparation: 206.906 s, 271 requests before the gameplay baseline,
  257 `resource_ready` and 256 `decode_start` diagnostics.
- Nine selectable levels; default Shchedryk.
- Linked axis change 5/5/5→6/6/6 changed real frequency, pair/hand and tempo
  metrics. Unlinked 6/7/6 changed only finger-work. Relink used the last manual
  value and produced 7/7/7.
- Applied 7/7/7 produced 144 actions, 27 real pairs, 12 holds, maximum
  same-hand series 2 and authored tempo scale 1.
- Trusted moving-plaque touch resolved the exact note and produced nonzero
  browser-graph PCM (`soloDry` peak `0.0697648`). Same-clock analyser onset was
  130.612 ms after pointerdown; this is not latency at the ear.
- Hold started and emitted no release during the 500 ms hold; release occurred
  only on the distinct trusted pointerup.
- A later miss produced no solo voice (`soloDry=0`) while accompaniment stayed
  live (`0.3474912` peak).
- Pult froze beat and logical time exactly; separate Continue returned to
  `running`.
- After the gameplay baseline: total requests 0; fetch/decode/stretch events 0.
- Horizontal overflow 0; console/page/request/HTTP errors 0; unexpected origin
  requests 0.

Preparation is conspicuously slow, but it completed and is therefore recorded
as a performance limitation rather than converted into a false functional
failure for this viewport.

## Fresh 390×844 browser — reproducible blocker

Both attempts used a new headed Chrome context, empty context cache, unique
cache-buster, ordinary touch scrolling and a trusted Start touch. The setup was
visible without horizontal overflow; the captured setup shows the real linked
7/7/7 metrics and a fully visible Start button.

1. Attempt 1: `#performance-view` remained hidden through the bounded 600,000
   ms observation (1,171 hidden locator observations); process exited 1.
2. Attempt 2: `#performance-view` remained hidden for 900.454 s. At timeout,
   preparation had issued 187 requests and reached only 171
   `resource_ready`/171 `decode_start` events. The UI remained on disabled
   “Подготовить и начать” with “Активируем звук и готовим музыкальный пакет…”.
   Console/page/request/HTTP error arrays were all empty, so the failure is a
   non-completing public preparation path, not a surfaced 404 or decode error.

Because performance never appeared, the required 390×844 moving-plaque PCM,
hold/release, miss/backing, Pause/Continue and post-input-zero-network checks
cannot honestly be marked completed. The 320×700 PASS does not substitute for
the missing required viewport.

The exhaustive byte run immediately preceded the browser work and may have
contributed origin load. That is a provenance limitation, not grounds to erase
two fresh normal-entry timeouts: the exact published route did not reliably
become playable under the observed public conditions.

## Commands

```powershell
git show 9001264f0544ffb9f52cb6420e0f48f1e9432bb5:experiments/music-performance/MUSIC-PERFORMANCE-01/release/PUBLICATION-v010.json
git show 9001264f0544ffb9f52cb6420e0f48f1e9432bb5:experiments/music-performance/MUSIC-PERFORMANCE-01/release/RELEASE-v010.md

python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/verify_public_v010.py `
  --manifest K:\Agents\R4D\Music-Performance-01\Review\rev6-difficulty\release-v010-85df2418-r2\public-payload-manifest.json `
  --v009-manifest K:\Agents\R4D\Music-Performance-01\Review\v009\composite-v009-2cfdf33-r9\public-payload-manifest.json `
  --output experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/public-v010-9001264f/static-https-first-pass.json `
  --workers 12

python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/verify_public_v010.py `
  --manifest K:\Agents\R4D\Music-Performance-01\Review\rev6-difficulty\release-v010-85df2418-r2\public-payload-manifest.json `
  --v009-manifest K:\Agents\R4D\Music-Performance-01\Review\v009\composite-v009-2cfdf33-r9\public-payload-manifest.json `
  --output experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/public-v010-9001264f/static-https.json `
  --workers 4 `
  --retry-from experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/public-v010-9001264f/static-https-first-pass.json

# run_candidate_browser_gate.cjs launched a fresh headed context for each
# QA_PROFILE using public_v010_browser_gate_playwright.js.
$env:QA_PROFILE='320x700'
node experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/run_candidate_browser_gate.cjs

$env:QA_PROFILE='390x844'
$env:QA_PREPARATION_TIMEOUT_MS='600000' # first attempt
node experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/run_candidate_browser_gate.cjs

$env:QA_PREPARATION_TIMEOUT_MS='900000' # independent retry
node experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/run_candidate_browser_gate.cjs
```

## Evidence

- `evidence/public-v010-9001264f/static-https-first-pass.json`
- `evidence/public-v010-9001264f/static-https.json`
- `evidence/public-v010-9001264f/browser-320x700.json`
- `evidence/public-v010-9001264f/browser-390x844-first-attempt.json`
- `evidence/public-v010-9001264f/browser-390x844-retry.json`
- `evidence/public-v010-9001264f/browser-390x844-setup-observation.json`
- setup/performance/after-Continue PNGs for 320×700
- setup and preparation-timeout PNGs for 390×844

## Explicitly OPEN / not claimed

- physical Android/iPhone behavior and real OS background/foreground;
- wired headphones, OS mixer/DAC, acoustic audibility and latency at the ear;
- human two-thumb comfort or feasibility at 10/10/10;
- musical pleasure and Max's listening/taste acceptance.

The exact next technical step is a Product/Release-owner decision on the public
preparation blocker, followed by a new immutable candidate/version if bytes or
delivery behavior change. Independent QA does not repair or overwrite v010 and
does not execute rollback.
