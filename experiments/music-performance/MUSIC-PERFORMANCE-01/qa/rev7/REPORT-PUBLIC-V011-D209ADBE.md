# MUSIC-PERFORMANCE-01 rev7 — independent public v011 QA

**PARTIAL — public deployment identity and setup verified; §0 HTTPS audio and
cold-start gate NOT_RUN.** This is neither a public playback PASS nor a finding
that public playback is broken. Exact local QA remains PASS.

[Exact public v011](https://superflight.space/review/r4d/music-performance-01/v011/)
is recorded by release commit `d209adbe48c875ce5af56533aacd5e84f8ec09de` (receipt
blob `8a9d2b883dc734c48626556858d7a31833c5bb5b`). Product
`b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df`, runtime
`d83ddeb7eebaace6bb0c24e8527a54224cccd680`, independent local QA
`66473802d95efd4d8aea0f8f90b0a72055912081`. Verified the local release manifest
SHA-256 `6f17db00c54aa5a98dcd531c6de0ab07eb68cb38c770403f4485cd79fd16fbd9`,
recomputed tree `13a24fc7b512366087cd89681132b64584abfce90cf0dc44d0bf4c18211f2dc1`,
2,221 files / 337,942,240 B, and verified the local runtime-delta tar SHA-256
`94df673f923b02ec3765774f0078f5202d71a970bd36dcaf7c976a445e682a77`. Server
manifest `73ac755c0a83aeb64966bace3773d5e93f19fbba475ab3632325f11133498f78`
is a receipt value, not an independently accessed server-side file.

## Public checks performed

- Bounded cache-busted HTTPS checks (not the whole origin inventory): SHA-256,
  size and actual response MIME matched the manifest for all five changed
  runtime files (HTML, app, audio engine, bounded preload and difficulty adapter),
  normal `/v011/` HTML, sampled catalog/style and representative PNG assets.
  No private/localhost references in the sampled runtime text. Both catalog
  pages matched receipt SHA-256 and contain the exact v011 link.
- Public manifest comparison gives exactly five changed runtime paths, with
  no music row changed. Representative audio checks were HTTP **HEAD only**:
  status, length and MIME (`audio/mpeg`, `audio/wav`) match the pinned manifest;
  manifest SHA values are recorded but the public audio bodies were not fetched
  or independently hashed. No full public audio-byte audit is claimed.
- v009/v010 comparison: sampled HTML/JS/JSON/PNG matched their pinned manifests;
  representative audio HEAD metadata matched. v009 `build-identity.json` was
  byte-exact `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`;
  v010 identity sidecar remains excluded. v011: six QA/source/private path probes
  return 404. This is a representative preservation check, not a full old-origin
  scan. Historical public v010 FAIL is unchanged.
- Fresh headed Chromium touch contexts, sequential 320×700 and 390×844, CDP
  aggregate 625,000 B/s download, zero added latency or injected loss, cache
  disabled. Normal live setup: 9 distinct options, Shchedryk default, linked
  **draft** 7/7/7, Start fully reachable through raw touch swipe, no horizontal
  overflow. Each run recorded 43 responses, no console/page/HTTP/request errors,
  and no audio requests. Start was deliberately not activated. An explicit
  media-body guard permits only allowlisted non-media resources on the exact
  v011 HTTPS route, so these are setup-only `PASS` observations.

## What remains unverified

The public cold-start benchmark requires fetching protected music from the
public host. No such media bodies were retrieved. Candidate and v010 public
control Start→first confirmed tap/PCM, page-open→solo encoded bytes, actual
applied 7/7/7, startup closure, sample gameplay and post-input
request/fetch/decode are **NOT_RUN** at both sizes, not zero, not a timeout.
The intended 300 s Start watchdog was not entered. Local PCM and the
[local all-nine/fault/closure report](REPORT-CANDIDATE-B6CEA1A2.md) are available
as separate evidence and are not substituted for public timings or audibility.

Physical phone, wired headphones, OS/DAC and at-ear/acoustic proof, and human
two-thumb feasibility are NOT_RUN. Taste remains Max's. No release/server,
production, code or asset deployment changes and no rollback were performed.

## Evidence and reproduction

- [`static-https.json`](evidence/public-v011-d209adbe/static-https.json): 34
  focused observations from `tools/verify_public_v011_entry.py` with pinned
  local `--v011-manifest`, `--v010-manifest`, and `--v009-manifest` inputs;
  cache-busted GET for non-media and HEAD for audio/exclusions only.
- [`320×700`](evidence/public-v011-d209adbe/browser-entry-320x700.json) and
  [`390×844`](evidence/public-v011-d209adbe/browser-entry-390x844.json): shared
  `rev7_browser_gate_playwright.js` through the existing rev6 runner with
  `QA_SCENARIO=public-entry-only`, `QA_PUBLIC_MANIFEST` pointing to the pinned
  v011 manifest, `QA_BASE_URL` set to exact v011, and the indicated `QA_PROFILE`.
  Full-page screenshots are in the same directory. The runner scope is setup,
  not the release §0 playback benchmark.

Signed — `technical-qa-r4d-music-performance-01`, independent Technical QA.
