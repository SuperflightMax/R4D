# MUSIC-PERFORMANCE-01 rev5 — independent local QA of `2095f8fb`

Date: 2026-12-18  
Role: `technical-qa-r4d-music-performance-01`  
Verdict: **PRIVATE_FULL_SIX_LOCAL_PASS_WITH_LIMITATIONS**  
Public/rights gate: **BLOCKED_PENDING_WRITTEN_PERMISSION**

## Exact identity and scope

- Product commit: `2095f8fbbab9189228c7ec774fa4946abf0a027f`
- Git tree: `15d332feb81680f180f37d8b5e4610995f57b99e`
- Runtime subtree: `0c6ca8c878e688112b8fdc5ff77a89fcb283ee6c`
- Parent, known-failing pre-fix candidate: `a2fdf4796d14dd51753e3c300293acb36863bbf4`
- Music commit: `2378350b5c41ebfcea158015f5b34dec1805379a`
- Private collection: `music-rev5-astra-full-six-v001`
- Aggregate manifest: `dadc3c72eec8245106b66b4e718233b261453ed573458f6a2d806e653fa49311`
- Validation: `00ffd87f3d61d3015fcfb882a9ee38aa824261c940ea3de6772b885100fff336`

The fix commit changes only `runtime/src/app.js` and `runtime/test/rev5-product.test.js`. No runtime, Music, design, release or server bytes were edited by QA.

## Gate result

No substantive local product defect was reproduced on the exact candidate. The old Restart defect is closed independently:

- Shchedryk: default 108 → selected 130 → complete summary → `Ещё раз` → 130.
- Jingle Western: default 122 → selected 146 → complete summary → `Ещё раз` → 146.
- The same check also preserved 186, 151, 202 and 133 BPM for the other four packages.

Package-scoped persistence passed: Shchedryk 130 → Jingle Western 146 → Shchedryk restored 130 → Jingle restored 146 → reload restored Jingle at 146.

## Six-package browser matrix

Every row is a fresh headed Chromium run against the read-only exact runtime archive, at 390×844 with trusted CDP touch. Each row passed 23/23 package assertions.

| Package | Actions / holds | Slow / default / fast | Pointer→browser PCM | Solo dry peak | Fast complete transport | Restart BPM |
|---|---:|---:|---:|---:|---:|---:|
| Shchedryk industrial | 67 / 2 | 86 / 108 / 130 | 130.612 ms | 0.0900 | 71.167 s | 130 |
| Jingle western | 85 / 0 | 98 / 122 / 146 | 130.612 ms | 0.1831 | 54.302 s | 146 |
| Mozart power | 128 / 0 | 124 / 155 / 186 | 139.320 ms | 0.3163 | 84.732 s | 186 |
| Mozart orchestra | 128 / 0 | 101 / 126 / 151 | 130.612 ms | 0.1022 | 104.404 s | 151 |
| Jingle swing | 64 / 1 | 134 / 168 / 202 | 130.667 ms | 0.1596 | 50.162 s | 202 |
| Dog waltz/polka | 44 / 0 | 89 / 111 / 133 | 127.710 ms | 0.2141 | 43.627 s | 133 |

These latency values correlate trusted `pointerdown` to the first nonzero PCM onset on the same browser audio clock. They do not include the OS mixer, wired output or DAC.

## Functional and audio observations

- The private entry point exposed exactly nine package IDs and defaulted to Shchedryk. The ordinary URL exposed exactly the three existing public control packages.
- All six full arrangements reached `transport_stop(reason=complete)` and the summary at fast BPM; authored durations, all manifest hashes, 534 WAV decodes, exact phrase coverage and structural anchors passed the independent Music validator.
- Trusted plaque input produced nonzero solo PCM in every package. Hands-off, empty playfield tap and an intentionally missed plaque produced zero solo-dry PCM; backing remained nonzero during the miss.
- Shchedryk's two explicit holds exercised independent `pointerup` and `pointercancel`; Swing's explicit hold exercised release. The recorded release trace is distinct from the wet graph.
- Slow and fast changes emitted completed pitch-preserving stretch plans, all note voices kept `playback_rate=1`, and no fetch/decode/stretch happened on tap→sound.
- Pause froze logical time and beat. BPM changes and Continue produced no repeated voice start or catch-up in the browser trace. Exact unit coverage also exercises pause inside a pending phrase/hold.
- Reference, solo, backing and together previews all used a separate transport, decoded, and produced nonzero PCM for all six packages.
- After the gameplay baseline, request events of any scheme = 0 and fetch/decode events = 0 in all six runs. Console, page, request and HTTP errors = 0.
- Independent PCM inspection selected one grouped motif from each package. Every authored onset had local nonzero PCM and a detected transient inside the diagnostic ±40 ms search window. This is a bounded signal check, not a universal latency rule or a listening verdict.
- Music validation reported full peaks at −1.766 dBFS, player peaks from −6.935 to −4.841 dBFS, backing peaks from −6.174 to −0.656 dBFS, and complement residuals near `1e-7`; no digital full-scale clipping was found in those assets.

## Layout, manual step and regression

- Source-conserving layouts matched 67 / 85 / 128 / 128 / 64 / 44 source actions exactly. Default layouts are deterministic and strictly alternating; zero-lane/conflict and snapshot tamper cases pass the exact 58-test contract.
- At 320×700, one natural touch swipe made Start fully visible (58 px high); the setup and control UI had no horizontal overflow. The six package performance/summary screens were also visually inspected at 390×844.
- Manual step held two lane-local contacts across `+1 frame`, `Δt 250 ms` and `next-event`, then released one and cancelled the other independently. It recorded exactly two manual hits and the first action identity matched the realtime trusted run; it did not synthesize extra input.
- The three control packages remained 24 / 53 / 23 actions, each produced trusted nonzero solo PCM and zero post-input requests.

## Boundary and limitations

- The runtime tree contains no rev5 private package payload and no WAV/OGG/FLAC/archive/source-bank format. Private audio remained outside Git and public webroot; `publicAudioCopied=false`.
- The exact fix has no release-path diff. The tracked v008 publication blob is byte-identical to its publication commit. No Review URL was tested or published in this gate.
- A desktop lifecycle probe could not create a genuine `document.hidden`/mobile system-background transition; therefore real background/foreground behavior remains pending on a physical phone.
- Headed desktop touch emulation is not evidence of physical Android behavior, two-thumb comfort, wired headphones, DAC latency or acoustic audibility.
- Human listening, musical enjoyment and taste remain Max's acceptance, not Technical QA.
- Written publication permission is absent. Local technical PASS does not authorize v009, copying private audio into Git/webroot, or any release/server change.

## Reproduction commands

```text
npm test
npm run check
npm run integration-check
npm run private-astra-check
python validate_astra_full_packages.py <PRIVATE_COLLECTION>/full-six-manifest.json
node qa/rev3/tools/run_product_candidate_browser_qa.mjs
python qa/rev5/tools/analyze_private_group_pcm.py <PRIVATE_COLLECTION>/full-six-manifest.json --output qa/rev5/evidence/2095f8fb/private-group-pcm.json
```

The browser runner was invoked with the committed rev5 full-six and persistence/manual scenarios, exact candidate/runtime identities, the private local server, and the package-specific evidence directories below `qa/rev5/evidence/2095f8fb/`.
