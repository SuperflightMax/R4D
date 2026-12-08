# MUSIC-PERFORMANCE-01 rev3 QA preflight

Status: **PREFLIGHT READY / NO CANDIDATE / NO PASS**.

- Canonical card: `65f313726394d621d62d92b0ef4d05d478757695` rev3, read in full.
- Write scope: `experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/` only.
- Runtime/Product/music files were not changed or tested.
- Existing v002 `PUBLIC_REVIEW_PASS_WITH_LIMITATIONS` remains the accepted gameplay control. Rev3 pause/control/step requirements are not retroactive v002 defects.

## Delivered executable package

- Dependency-free semantic checker for future exact evidence bundles.
- JSON schemas for manual input recording, logical realtime/step trace, layout export, settings snapshot, audio evidence and the top-level bundle.
- Synthetic golden input recording and paired realtime/manual-step traces.
- Twelve layout fixture runs: three songs × deterministic repeat, material change and independent environment variant.
- Pause-during-motif/hold, system-background distinction, autosave A→B→A/repeat/reload, applied/pending and snapshot rejection fixtures.
- Manual real-entry checklist and separate factual Mountain King three-variant comparison checklist.

## Executed selftest

The current golden fixture passes. Negative mutations rejected:

1. logical drift during intentional pause;
2. snapshot identity tampering;
3. duplicate ownership of a source attack;
4. hidden auto-solo;
5. a claimed candidate without actual PCM evidence;
6. realtime/manual-step logical divergence.

This proves only that the QA contract is executable and catches these defects. It is not candidate acceptance, a human two-thumb result or an acoustic measurement.

## Pending until Product/Music candidates

- Exact Product commit/runtime tree and complete full-song source/layout exports.
- Actual pause/preview/Continue, persistence, conflict and manual-step traces from the same runtime.
- Actual browser PCM, trusted-input correlation, no-fetch/decode audit, BPM/pitch and pause/release output.
- Current + A + B Mountain King audio materials, component stems, rights, hashes, mobile links and feasibility observations.
- New immutable public Review and its independent public postcheck.
- Physical phone/headphones/human playability if available; this is not added as an ordinary Review blocker.
- Max's musical-quality and enjoyment decision.
