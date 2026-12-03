# MUSIC-PERFORMANCE-01 rev2 — independent QA baseline and harness

Scope: only `qa/rev2/`. Product runtime, music and design are read-only.

Normative order: rev2 exact commit
`7e7b9d3b8938c6b55084053cefe2e44fe543ade8`. Immutable comparison source:
v001 runtime `1c56e05157f1c743a2282fe5a3afe6effc6542ae`, runtime tree SHA-256
`53ad5dd8937c844d780b69ec04888e39fd31dbafd3eb4721c67e7c6ceda08803`.

No rev2 candidate exists at this stage. `selftest.py` checks the harness with
explicitly synthetic fixtures; it is not a candidate run and cannot produce a
product PASS or a human-playability conclusion.

## Rebuild the factual v001 baseline

```powershell
$rev2 = "experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2"
node "$rev2/tools/v001_baseline.mjs" `
  --out "$rev2/evidence/v001-baseline.json"
```

The script reads `git archive` from exact v001 rather than the current worktree,
so concurrent Builder changes cannot contaminate the baseline. It refuses an
archive tree other than `79f799b9…`, retains the independently verified Windows
checkout identity `53ad5dd…`, imports the exact v001 layout implementation and
records, for both declared BPM options of all three songs:

- action/onset intervals and action rate;
- each hand's actions, same-lane repetitions, other-lane transfers and gaps;
- simultaneous groups;
- hold counts and musical durations;
- densest one-second all/left/right windows and the five earliest tied hard
  windows.

Definitions and raw metrics are in
[`evidence/v001-baseline.json`](evidence/v001-baseline.json); the bounded reading
is in [`evidence/REPORT.md`](evidence/REPORT.md).

## Check the checker

```powershell
python "$rev2/tools/selftest.py"
```

Expected: `SELFTEST_PASS`, 15 positive contract checks and 11 targeted negative
mutations. The generated synthetic paths and bytes are temporary and have no
relationship to a future candidate.

## Run against a future exact candidate

The evidence bundle is defined in [`CONTRACT.md`](CONTRACT.md). After the
candidate supplies real browser/audio/art/public evidence:

```powershell
python "$rev2/tools/rev2_contract_check.py" `
  --bundle "$rev2/evidence/<candidate>/bundle.json" `
  --workspace-root (git rev-parse --show-toplevel) `
  --report "$rev2/evidence/<candidate>/contract-report.json"
```

Never pass `--allow-synthetic` for candidate QA. A nonzero exit means at least
one objective contract check failed or evidence is missing.

For the easy-pattern comparison, each `layouts[]` row additionally supplies
`bpm`, `duration_beats` and an exact v001 `v001_reference_bpm`:

```powershell
python "$rev2/tools/compare_easy_pattern.py" `
  --baseline "$rev2/evidence/v001-baseline.json" `
  --bundle "$rev2/evidence/<candidate>/bundle.json" `
  --out "$rev2/evidence/<candidate>/easy-pattern-comparison.json"
```

That command always returns `COMPARISON_ONLY_NOT_A_PLAYABILITY_VERDICT`. It
reports proximity to the rev2 correction directions (about 2x overall relief,
about 3x in the hard places), but deliberately has no automatic playability
PASS.

## Gates not automated here

- real portrait phone with two thumbs and wired headphones;
- physical output and finger-to-DAC latency;
- human recovery, comfort and readability;
- musical richness, arrangement quality and absence of melodic doubling by
  listening;
- generated-art beauty/coherence;
- Max's enjoyment and acceptance.

Automation can expose missing/contradictory technical evidence. It cannot turn
autotaps or desktop/mobile emulation into a human playability claim.
