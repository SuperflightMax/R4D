# Rev6 candidate evidence contract

The candidate supplies one JSON export with schema
`r4d.music-performance.qa.rev6-candidate-export.v1`. The export is evidence,
not a replacement for headed browser/audio checks. IDs and times must come from
the actual candidate data/diagnostics; synthetic values or Product self-test
claims are not independent evidence.

## Identity and song matrix

`identity` names the exact Product commit, runtime subtree, calibration version,
and package/resource identities. `songs` contains exactly the nine stable IDs
listed in `fixtures/rev6-requirements.json`.

Each song provides:

- `linkedConfigs`: levels 1…10. Every entry is an applied 1/1/1…10/10/10
  configuration with its deterministic layout identity, actual actions,
  moments, musical beats, source attack IDs/times, hand/lane, hold release,
  tempo scale and derived facts. Across each adjacent level, frequency,
  coordination and tempo must all change in their own observable property.
- `independentAxes.frequency|fingerWork|tempo`: ten applied configurations for
  that axis while the other two levels remain fixed. This is 9 × 3 × 10 = 270
  configurations (243 adjacent comparisons). Frequency changes actual moment
  IDs/counts; finger work preserves moment beats and changes hand/lane/pair
  coordination; tempo preserves the musical action/hand/lane pattern and pitch
  while changing the authored-map scale.
- Every action maps its `expectedAttackSeconds` to an exact
  `sourceFirstAttackSeconds`; 100 ms is an audit bucket, not a tolerance. The
  verifier uses a 1 ms data-rounding tolerance. Device output latency is
  measured separately.
- A pair is two distinct source-role actions in one moment, one per hand. One
  side cannot claim or sound the other side. Holds occupy their hand until
  release; ordinary sounding tails do not.

## Stateful executable traces

`stateScenarios` contains structured results for linked 1→10→1, unlink,
relink-to-last-manual with preview, draft/apply/cancel, tempo-only Continue,
frequency/finger rebuild+single restart, invalid-combination explanation and
nearest proposal, package-scoped A→B→A/reload, and preservation of exact manual
values. Before/after position and identity fields must be recorded, not just a
boolean Product assertion.

`interactionScenarios` records the same input recording in realtime and manual
step mode with matching logical result hashes, two independently held contacts,
hold across frame/Δt/next-event, pause/reset cancellation, and zero old queued
events after replay.

`musicScenarios` records trusted tap→first source attack, internal grouped
intervals relative to the tap, one/other/both sides of a real pair, silent miss
with continuing backing, intact/nonduplicated tails, authored tempo-map scaling,
and zero post-input network/fetch/decode/stretch preparation.

`regression` carries proportionate v009 evidence for trusted input/audio,
pause/preview/continue, mix, full ending/repeat, all nine packages, and portrait
geometry at 320×700 and 390×844.

## Verdict boundary

The verifier returns `STRUCTURAL_READY` only when its machine-checkable contract
is complete. Independent QA must still run the real entry point and capture
browser/audio observations. Physical phone, wired headphones, acoustic
audibility, human two-thumb 10/10/10 feasibility, and Max's musical assessment
remain separate and must never be inferred from this export.
