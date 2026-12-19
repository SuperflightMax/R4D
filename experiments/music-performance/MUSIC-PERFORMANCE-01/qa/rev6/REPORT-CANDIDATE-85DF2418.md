# MUSIC-PERFORMANCE-01 rev6 — independent QA of `85df2418`

Date: 2026-12-19

Role: independent Technical QA

Verdict: **PASS** for the exact local technical candidate, with the explicit
limitations below. This is not a public Review, physical-phone, acoustic or
musical-taste acceptance.

## Exact candidate

| Item | Verified identity |
| --- | --- |
| Product commit | `85df24186a757120337520798ba2a65723ce6de4` |
| Git tree | `a07f286fba47284fb7cc1f043736a4305cf34918` |
| Runtime subtree | `f909a7bd5dfd8699ee1a05f913482b58e84917d2` |
| Source collection | `17bf2fdcd01b6e039629fec66a9ece60143cbf7ff1b572808de1b6d45f14f60c` |
| Validation | `76d9b0b552911c63705431153cc1d108f819efa397449ba8acf22762f8769773` |
| Risk slice | `f73634e4ca270da25145111a82eea31ce03f69e1b5da448c994022a552e8c8b2` |
| Runtime allowlist | `a3991219464f22dccbc8693c812e044b866f0980984cdd0642289fd1247b7428` |
| QA export | `2d2dac7fd14e0ff54f2cc2e03a3019712bb77150fcd8fbabc90fe80d18053517` |
| Payload manifest | `2b8030fdc8f4c3e3b88ebe14b8f22c25015415c5c6ad74252e403a437fba0e77` |
| Staged tree SHA-256 | `11177889f3652fcae6c4473341f317e8dc65b86e105f77370f6e28b11795f456` |

The tested root was the immutable directory
`K:\Agents\R4D\Music-Performance-01\Review\rev6-difficulty\candidate-85df2418`.
HEAD, tree, runtime subtree and `origin/codex/r4d-music-performance-01` matched
before the gate.

## Independent observations

### Matrix and actual musical data

`verify_rev6_candidate.py` returned `STRUCTURAL_READY` with 9 songs, 90 linked
configurations, 270 independent-axis configurations and zero issues. Its
self-test also caught the deliberately broken first-attack fixture as
`ATTACK_ALIGNMENT`; therefore the alignment check is active rather than a
constant PASS.

Each action in the real export mapped `expectedAttackSeconds` to the exact
`sourceFirstAttackSeconds` within the verifier's 1 ms data-rounding bound.
Every adjacent frequency step changed the selected real moments, every
finger-work step changed a hand/lane/real-pair property while preserving the
musical moment, and every tempo step changed the authored-map scale with
`playbackRate=1` and `pitchPreserved=true`. Hand occupancy, holds and
same-hand conflicts were checked for every layout.

| Work | linked 1: moments/actions/pairs/tempo | linked 10: moments/actions/pairs/tempo |
| --- | ---: | ---: |
| Shchedryk | 67 / 67 / 0 / 0.70 | 136 / 176 / 40 / 1.15 |
| Jingle Western | 85 / 85 / 0 / 0.70 | 182 / 186 / 4 / 1.15 |
| Mozart Power | 128 / 128 / 0 / 0.70 | 321 / 321 / 0 / 1.15 |
| Mozart Orchestra | 128 / 128 / 0 / 0.70 | 423 / 423 / 0 / 1.15 |
| Jingle Swing | 64 / 64 / 0 / 0.70 | 122 / 122 / 0 / 1.15 |
| Dog Waltz Polka | 44 / 44 / 0 / 0.70 | 168 / 168 / 0 / 1.15 |
| Mountain King | 24 / 24 / 0 / 0.75 | 76 / 76 / 0 / 1.375 |
| Rondo Alla Turca | 53 / 53 / 0 / 0.777778 | 94 / 94 / 0 / 1.222222 |
| Wellerman | 23 / 23 / 0 / 0.75 | 51 / 51 / 0 / 1.25 |

Pairs are not invented for works without a source pair. The decoded Music
validation found 40 actual Shchedryk pair candidates and 4 Jingle Western
pair candidates. All 1,349 WAV files decoded (40,601,036 frames / 920.658413 s),
the quietest individual pair side still had RMS `0.016513638`, and the largest
pair-sum residual peak was `5.3464e-8`. Thus either side contains its own PCM
and the combined asset reconstructs the two sides without duplicating one side.
The minimum phrase-partition SNR was 141.78 dB. Polka's real first-attack offset
of 810.811 ms and Jingle Swing's 24 shifted groups were preserved as authored
facts rather than normalized away.

### State, draft and manual-step contracts

The executable state trace passed linked 1→10→1, unlink/relink-to-last-manual,
draft/apply/cancel, invalid-combination explanation and nearest proposal,
package-scoped A→B→A/reload, exact manual-value preservation, tempo-only
Continue at the same position, and rebuild with exactly one restart. Its
recorded deltas were `tempoOnlyPositionDeltaSeconds=0`,
`cancelPositionDeltaSeconds=0` and `rebuildRestartCount=1`.

Realtime and manual-step recordings produced the same logical result hash
`182bf76843604065320ed8a189a2ddfc92bbcdbc3ca1fe67850f2b3895683f47`.
The contract also passed two independently held contacts, hold survival across
frame/Δt/next-event, pause cancellation, reset queue clearing and zero old
queued events after replay. This is deterministic logical QA, not an automatic
human player.

The headed UI independently exposed the same state transitions: linked 5/5/5
became 6/6/6, unlink plus a finger-work change became 6/7/6, relink used the
last manual value to show 7/7/7, and that draft survived reload. During the live
attempt, tempo-only 6/6/6→6/6/7 emitted `difficulty_applied` with
`change_kind=tempo-only`, `restart_count=0` and `pitch_preserved=true`.

### Headed trusted input and real browser PCM

Fresh headed Chrome contexts were run at 320×700 and 390×844. Start was reached
through ordinary touch swipes (two at 320×700, one at 390×844), remained fully
inside the viewport, and was activated by a trusted touch pointer. Both widths
had `scrollWidth == clientWidth`; screenshots were inspected and showed no
hidden horizontal overflow.

At 320×700, a trusted touch on the moving plaque resolved the exact action
`moment-821791deb7e62c0f` and produced nonzero captured browser-graph PCM:
`soloDry peak=0.070400365`, `mix peak=0.057728298`. The voice was scheduled on
the same Web Audio clock value as pointerdown. The analyser's actual nonzero
PCM onset followed by 139.320 ms in this run. That number describes this
browser graph and asset attack only; it is not phone/DAC/acoustic latency.

The explicit hold `moment-94fe9b77f1c739bf` started a voice, emitted no release
during the 500 ms hold, and emitted `voice_release_request` only after the
trusted `pointercancel`. A later missed action produced no new voice and
`soloDry peak=0` while accompaniment remained live
(`accompaniment peak=0.382550269`). This independently distinguishes a silent
miss/no hidden solo from a stopped backing transport.

Opening the Pult froze beat and logical time exactly across 650 ms. Tempo-only
Apply did not restart the transport; a separate trusted Continue returned the
session to `running`. From the gameplay-input baseline through hit, hold,
cancel, miss, pause, tempo Apply and Continue, observed post-input requests were
0 and diagnostic fetch/decode/stretch events were 0. Console, page, request and
HTTP error arrays were empty in both viewports.

### Packaging and regression

The static verifier independently rehashed all 2,221 payload-manifest rows,
recomputed the staged tree and checked 1,359 allowlist rows. Result:

- 2,223 physical candidate files; payload/manifest boundary exact;
- 1,349 rev6 WAV, 243,665,572 bytes;
- SHA-256, size and MIME mismatches: 0;
- allowlist mismatches: 0;
- raw ZIP/FLAC/private/source-lock/bank paths: 0;
- `K:`, `E:`, `/srv/`, `file://`, localhost and private-overlay text leaks: 0.

The runtime suite independently completed 75/75 tests, `npm run check` and
`npm run integration-check`. The latter preserved the v009 control contracts:
Mountain King 24 actions / 76 notes, Rondo 53 / 128 and Wellerman 23 / 51, plus
the exact 12-sprite UI integration. Public v009, Review, release and production
were not changed or exercised by this local gate.

## Commands

```powershell
git rev-parse HEAD
git rev-parse HEAD^{tree}
git rev-parse HEAD:experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
git rev-parse origin/codex/r4d-music-performance-01

python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/verify_rev6_candidate.py --self-test
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/verify_rev6_candidate.py `
  --input K:\Agents\R4D\Music-Performance-01\Review\rev6-difficulty\candidate-85df2418\rev6-qa-export.json `
  --output experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/candidate-85df2418/verification.json

python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/verify_candidate_static.py `
  --root K:\Agents\R4D\Music-Performance-01\Review\rev6-difficulty\candidate-85df2418 `
  --output experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/candidate-85df2418/static.json

python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev6/difficulty/validate_difficulty_handoff.py `
  K:\Agents\R4D\Music-Performance-01\music\rev6-difficulty\calibration-v003\collection.json `
  K:\Agents\R4D\Music-Performance-01\music\rev6-difficulty\risk-slice-v003\risk-slice.json `
  --output experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/candidate-85df2418/music-validation.json

cd experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
npm test
npm run check
npm run integration-check

# Candidate was served read-only from the immutable root on 127.0.0.1:8876.
# The following runner was executed once per QA_PROFILE (320x700 interactive,
# 390x844 smoke) with the exact candidate/tree/probe/output environment values.
node ../qa/rev6/tools/run_candidate_browser_gate.cjs
```

## Evidence

- `evidence/candidate-85df2418/static.json`
- `evidence/candidate-85df2418/verification.json`
- `evidence/candidate-85df2418/music-validation.json`
- `evidence/candidate-85df2418/browser-320x700.json`
- `evidence/candidate-85df2418/browser-390x844.json`
- setup/performance/after-Continue PNG captures for both viewports

## Open limitations

- No physical phone was available; Android/iOS input scheduling and true OS
  background/foreground behavior remain OPEN.
- No wired headphones, OS mixer/DAC capture or independent human listener was
  available. Browser graph PCM does not prove acoustic audibility or latency at
  the ear.
- Human two-thumb comfort and feasibility at 10/10/10 remain OPEN for Max's
  physical play; programmatic matrix traversal and desktop touch emulation do
  not answer that question.
- Musical pleasure and taste remain Max's decision.
- This PASS permits ordinary Review handoff of this exact candidate; it is not
  a Review URL/publication PASS.
