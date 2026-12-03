# Rev2 baseline result — immutable v001

Date: 3 December 2026, Europe/Kyiv. Role:
`technical-qa-r4d-music-performance-01`.

## Identity and boundary

- rev2 canonical order read in full at
  `7e7b9d3b8938c6b55084053cefe2e44fe543ade8`;
- canonical commit is not an ancestor of the execution branch; it was read with
  exact `git show` and was not merged;
- factual source: v001 runtime commit
  `1c56e05157f1c743a2282fe5a3afe6effc6542ae`;
- runtime tree: 170 files, SHA-256
  `53ad5dd8937c844d780b69ec04888e39fd31dbafd3eb4721c67e7c6ceda08803`;
- exact Git-archive runtime tree: 170 files, SHA-256
  `79f799b942db932f5afa552860096b41fb386f30a00cd4b870a30913754ca042`;
- v001 actual deterministic layout implementation was imported from that exact
  archive, not from the current dirty worktree and not re-invented for the
  report.

No rev2 candidate was tested. The following is a measured comparison baseline,
not acceptance of v001 and not a simulated human-playability result.

## Baseline metrics

Each v001 manifest event is one v001 action. Intervals use distinct onset beats;
same-hand repetitions/transfers use the actual deterministic four-lane result.
The densest window is the inclusive one-second window with most actions.

| Song / BPM | Actions / duration | Rate | Onset min / median | Densest 1 s | Holds | Simultaneous |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mountain King 104 | 76 / 27.69 s | 2.74/s | 288 / 288 ms | 4 | 14 | 0 |
| Mountain King 120 | 76 / 24.00 s | 3.17/s | 250 / 250 ms | 5 | 14 | 0 |
| Rondo 120 | 128 / 26.50 s | 4.83/s | 125 / 125 ms | 9 | 8 | 0 |
| Rondo 132 | 128 / 24.09 s | 5.31/s | 114 / 114 ms | 9 | 8 | 0 |
| Wellerman 100 | 51 / 29.40 s | 1.73/s | 300 / 600 ms | 4 | 35 | 0 |
| Wellerman 112 | 51 / 26.25 s | 1.94/s | 268 / 536 ms | 4 | 35 | 0 |

### Actual hand load

- Mountain: left 48 actions (32 same-lane repeats, 15 transfers), right 28
  (14 repeats, 13 transfers). At 120 BPM both hands reach 250 ms minimum gaps
  and five actions in their densest one-second window.
- Rondo: left 31 actions (28 repeats, 2 transfers), right 97 (72 repeats,
  24 transfers). At 132 BPM minimum same-hand gaps are 114 ms; densest windows
  are six left-hand and nine right-hand actions. The earliest tied all-action
  hard windows start at beats 4, 4.25 and 4.5.
- Wellerman: left 20 actions (14 repeats, 5 transfers), right 31 (22 repeats,
  8 transfers). At 112 BPM minimum gaps are 268 ms; densest windows are three
  left-hand and four right-hand actions.

All v001 songs have zero simultaneous onset groups. That fact does not make the
patterns easy: Rondo's sequential one-hand burst is the dominant measured load,
while Wellerman has 35 holds. Hold musical durations span 0.5–1.0 s at Mountain
120, a fixed 0.454 s at Rondo 132, and 0.536–2.143 s at Wellerman 112.

Lane distribution also shows imbalance rather than a generic four-lane average:

- Mountain: 12 / 36 / 17 / 11;
- Rondo: 1 / 30 / 61 / 36;
- Wellerman: 8 / 12 / 24 / 7.

## How future rev2 is compared

`compare_easy_pattern.py` combines grouping and selected easy BPM, then reports:

- v001 action-rate / candidate action-rate relief;
- candidate/v001 median onset interval multiplier;
- v001/candidate densest-one-second relief;
- candidate/v001 fastest same-hand gap multiplier;
- repetition, transfer, hold and simultaneous-event counts per hand.

Labels near 2x overall and 3x in hard places are explicitly
`REFERENCE_ONLY_NOT_A_UNIVERSAL_HUMAN_NORM`. They are not mechanical note
dropping rules, do not prove comfort, and cannot override a known impossible
sequence found by human testing.

## Harness readiness

The checker covers the requested future contract: tap-relative motifs without
catch-up, external signal/no-auto-solo evidence, short duration independent of
release, explicit hold release, reset cancellation, deterministic two-thumb
layout, keyboard 1–4 without repeat, three BPM/pitch capture points per song,
no network/decode after input, generated-art provenance/resources and exact
public v002.

Synthetic selftest result: `SELFTEST_PASS`; 15 positive checks and 11 targeted
negative mutations. This proves checker behavior only. Candidate status remains
`NOT_TESTED_NO_CANDIDATE`.

## Remaining limitations

- no rev2 runtime/package/public URL exists yet;
- no physical two-thumb phone playthrough or human comfort evidence;
- no rev2 audio, pitch, arrangement, generated art or v002 bytes to inspect;
- auto-simulation is not human playability;
- musical/artistic quality and enjoyment remain human/Max decisions.
