# MUSIC-PERFORMANCE-01 rev7 — independent local candidate QA

**Verdict: PASS — exact local rev7 candidate.** No substantive defect reproduced
in the completed gate. Independent HTTPS post-release QA remains pending.

Exact card `bf1834c52986f499425860d57a680864f4ae09da`; Product
`b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df`, parent `8b1273b94ef8512afad5efa1a724c22e4560f545`,
Git tree `5594f3c5263010692ba4e786ed5c57966f456c25`, runtime subtree
`d83ddeb7eebaace6bb0c24e8527a54224cccd680`. Local staging directory
`candidate-rev7-b6cea1a2`; staged tree
`8895d259cd5e11fcefe51c3e88706792c0713b93e2d1415f4a507a06511fc8f1`, manifest SHA-256
`519509e5a949d98944be1f94b8b0aead46d3c736bde9feff6a381513f1951385`.
HEAD/origin, runtime subtree, staging build identity and manifest SHA were rechecked after resume.
Product, staging, music, v009/v010 releases, catalogs and server were not modified.

## Cold comparison: Shchedryk, linked 7/7/7

Same headed Chrome `159.0.8154.113`, desktop mobile/touch, fresh browser
contexts, cache disabled, unique navigation query, equivalent read-only local
HTTP roots with `Cache-Control: no-store`. CDP aggregate download/upload
`625000 B/s` each, zero added latency and no injected loss. The v010 control
is the exact local public payload from receipt `9001264f0544ffb9f52cb6420e0f48f1e9432bb5`
(manifest `187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e`),
not a retest of HTTPS origin behavior. All four rows reached game play on this
profile; the historical public v010 FAIL remains unchanged.

| Viewport / build | Start → first trusted tap later confirmed by PCM | Start → observed solo PCM | CDP encoded bytes page-open → first confirmed solo |
| --- | ---: | ---: | ---: |
| 320×700 v010 control | 100.29 s | 100.422 s | 62,514,789 |
| 320×700 candidate | 60.44 s | 60.574 s | 41,279,262 |
| 390×844 v010 control | 100.16 s | 100.296 s | 62,514,789 |
| 390×844 candidate | 59.93 s | 60.062 s | 41,279,262 |

Both candidate rows applied 7/7/7, 144 actions and the 147-resource closure
(39 base / 108 rev6; 33,493,700 payload bytes, reported fetch/decode caps 4/2).
CDP transfer was 21,235,527 B smaller (~34%); Start→observed PCM was ~40 s
shorter locally, with no fixed absolute SLA asserted. `loadingFinished.encodedDataLength`
is a browser response-byte counter, not link-level/TLS bytes or just audio payload.
Data/blob response entries contributed zero bytes; the counter did not move in
the tap/PCM confirmation window. Onset uses a thresholded time-domain analyser
(256-frame window, timer-polled); the first sample is not timestamped individually.
Pointer→observed PCM in the candidate rows was ~131/139 ms in browser audio
time, not device, system mixer or at-ear latency. The runner's historical
`preparation_s` field includes the tap/capture tail; it is not a readiness timestamp
and is not used for this comparison. The initial 320×700 diagnostic swipe hit a
slider; the retained fresh rerun used a margin swipe and verified *applied* 7/7/7.
The byte table uses fresh single-navigation measurements only: in the all-nine
JSON the byte counter is cumulative across the successive normal entries.

## Retry and gameplay

- Delayed exact required `phrase-001-moment-01.wav` (`rev6:moment-821791deb7e62c0f`),
  not a QA-only request. Transient: the first request was held 30.5 s by the harness,
  app aborted at its 30 s limit and reported one retry; the second attempt
  succeeded. Start→confirmed PCM was 60.530 s; independent downloads continued.
- Permanent until explicit restore: same resource, exactly three app timeouts
  (30,001.9 / 30,004.5 / 30,004.6 ms by diagnostic timestamps), with about 251 / 751 ms
  between retry notice and next request. Exhaustion occurred ~91.013 s after
  the first request for that sample and displayed a clear timeout and «Повторить».
  Expected browser aborts only. On trusted Retry after restoring delivery in the
  same document, the measured settings snapshot (package, linked 7/7/7, BPM)
  was unchanged; this is not an exhaustive assertion on every fine-control value.
  one audio request + one decode, 146 reused, successful PCM. Retained record:
  Retry pointer→PCM 1.895 s; 3.210 s is the harness interval including confirmation
  capture. The earlier ~2.9 s was the earlier recovery run's harness interval,
  not the exact metric of the retained run. Retry starts a new diagnostic trace.
- 320×700: naturally reached Start, raw trusted touch on the moving plaque
  resolved the exact note and solo PCM. The hold produced dry PCM (peak ~0.07045),
  had no early release during a 500 ms contact, released its own voice on
  trusted cancel (wet peak 0 in that window). Miss: solo dry peak 0, no new solo
  voice, backing peak ~0.35245. «Пульт» froze beat/logical time; separate Continue
  resumed. No requests/fetch/decode/stretch during measured gameplay.
- Changing just frequency `7/7/7 → 8/7/7` on the panel rebuilt the attempt:
  155 required, 143 reused, exactly 12 new unique audio URLs (none observed
  in the previous interval) and 12 decodes, one rebuild. Following trusted tap
  produced PCM with zero gameplay requests/fetch/decode/stretch.

## All nine: actual play in the 390×844 touch profile

Normal setup presents all nine options, with Shchedryk the fresh default.
Each row below reached `running` with applied 7/7/7, a raw trusted Start,
a trusted tap resolving the actual moving-plaque action ID, and measured
nonzero dry-solo PCM. Each measured gameplay window had zero request events,
zero runtime fetch/decode/stretch events, and zero observed `decodeAudioData`
starts. Console/page/request/HTTP errors were zero in these runs.

| Level | Start → observed solo PCM | Dry-solo peak |
| --- | ---: | ---: |
| Shchedryk | 60.415 s | 0.06955 |
| Jingle Western | 54.934 s | 0.15496 |
| Mozart Power | 75.396 s | 0.20921 |
| Mozart Orchestra | 106.009 s | 0.07664 |
| Jingle Swing | 48.124 s | 0.17306 |
| Dog Waltz Polka | 56.791 s | 0.05155 |
| Mountain King | 21.508 s | 0.03263 |
| Rondo alla turca | 33.088 s | 0.13797 |
| Wellerman | 21.633 s | 0.06993 |

`browser-all-nine.json` is intentionally retained with its original
`SCENARIO_FAIL`: seven complete rows and two 10 s **PCM-observation** timeouts
after reaching the playfield (Jingle Swing, Wellerman). The initial script did
not persist tap/hit data on that timeout, so its cause cannot be assigned to
the product or harness from that evidence. Fresh separate normal entries under
the same profile, with immediate touch at the freshly hit-tested coordinate and
evidence persisted even when no onset is observed, closed exactly those two
rows. Both follow-ups returned `SCENARIO_PASS`; the seven closed rows were not
rerun. See `browser-jingle-swing-followup.json` and `browser-wellerman-followup.json`.
The two initial timeouts are not cold-start timeouts or ignored proof of a
successful tap.

## Exact byte and regression checks

`npm test` **85/85**, `npm run check` and `npm run integration-check` passed
independently on Product checkout. `verify_rev6_candidate.py` checked 9 songs / 90
linked / 270 axis configs, 0 issues (`STRUCTURAL_READY`, not a browser result).
`verify_rev7_candidate.py` verified 2,222/2,222 staging manifest rows, exact
tree, allowlist 1,359 rows, and 2,134 unchanged `assets/` rows by path, size and
SHA against pinned v010, including 2,121 `assets/audio/` entries. The full staging
payload includes 1,349 WAV and 780 MP3, including the historical listener
outside the audio subtree. Zero forbidden private/raw paths/text.
The 13 PNGs are byte-identical: staging declares `application/octet-stream`,
published v010 declares `image/png`. Local QA sidecars (build identity/manifest
and QA export) are not an instruction to publish those files; verify exclusions,
actual response MIME and the released bytes again at the independent HTTPS gate.

## Reproduction and evidence

Run the rev6 browser launcher with `QA_GATE_PATH` pointing to
`qa/rev7/tools/rev7_browser_gate_playwright.js`, `QA_PROBE_PATH` to
`qa/tools/browser-probe-rev1.js`, `QA_EVIDENCE_DIR` and `QA_OUTPUT` to the desired
QA evidence paths. Node resolves Playwright via the local CLI package cache.
Run `python qa/rev7/tools/serve_static_no_store.py --root <exact staging> --port 8876`
and the same command for the pinned v010 public root on 8877, from the experiment
directory. Use `QA_BASE_URL` for the appropriate root, `QA_EXPECTED_KIND=candidate`
or `control`, `QA_PROFILE=320x700` or `390x844`, and `QA_SCENARIO=interactive`,
`cold`, `fault-transient`, `fault-permanent`, or `all-nine`. The cold case
uses a 300 s harness watchdog, distinct from the app per-resource timeout.
For only one unfinished row, use `QA_SCENARIO=one-song` and `QA_SONG_ID=<id>`.
All observations and static/structural outputs are under
[`evidence/candidate-b6cea1a2/`](evidence/candidate-b6cea1a2/).
Check the JSON verdict/assertions as well as the process exit; the inherited
launcher prints the result even when an assertion is false.

The inherited browser launcher allows autoplay; the captures verify actual
trusted input, not Android's OS/browser gesture policy. The all-nine smoke is
not a full-tail matrix or a ranking of human playability. Physical phone,
wired headphones, DAC/OS output, acoustic listening, and human
two-thumb feasibility: **NOT_RUN**. Browser emulation and Web Audio graph PCM
are technical evidence only. Musical taste stays with Max. These limitations
do not independently gate ordinary Review. No publication was performed.

Signed — `technical-qa-r4d-music-performance-01`, independent Technical QA.
