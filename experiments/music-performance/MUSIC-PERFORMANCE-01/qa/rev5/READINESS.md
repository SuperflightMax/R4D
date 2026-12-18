# Rev5 QA harness readiness

Status: **READY FOR EXACT CANDIDATE INPUT / NO CANDIDATE TESTED / NO PASS**.

Canonical input was read with exact `git show` from `d482da3d2231d2e5290461fda63c54274d04535f:orders/music-performance/MUSIC-PERFORMANCE-01.md`. The checker package is scoped to `qa/rev5/` and does not change Product files.

## Executed preflight

```text
python qa/rev5/tools/run_preflight.py
```

Observed result:

- `PREFLIGHT_READY`;
- synthetic positive fixture: six new canonical levels, nine unique runtime IDs and `candidatePresent:false`;
- rejected mutations: missing ninth level, wrong Shchedryk default, shortened ending, duplicate player ownership, miss containing player-role audio, post-input request, realtime/step divergence, private resource marked public, log-only onset, hidden duplicate solo and a candidate without actual PCM;
- `candidateTested:false`, `publicTested:false`, `physicalPhoneTested:false`.

This proves the harness is executable, not that a Product implementation satisfies rev5.

## Gate coverage prepared

- exact six-arrangement identity, full duration/end/repeat and nine-ID selection/persistence;
- inventory, provenance, rights classification and public webroot exclusions;
- authorial tempo maps and pitch-preserving global scaling;
- trusted tap→source-start→captured-PCM onset and grouped relative intervals;
- exact/early/late/miss/hands-off separation with independent backing and no hidden duplicate solo;
- pause/Continue inside motive/hold/tempo transition, isolated preview and distinct system background;
- two-pointer/hold/keyboard constraints, deterministic layouts, explicit conflicts and snapshots;
- aligned reference/player/backing/together preview;
- realtime/manual-step logical equivalence without autotap;
- zero post-input request/fetch/decode contract;
- proportionate old-three/Pult/v008 regression and future immutable HTTPS payload gate.

## Exact candidate input still required

No commit currently assigned to Technical QA has been treated as the candidate. A future handoff must provide the exact candidate commit/runtime tree, contract/evidence/recording exports, browser webroot, source/reference identities and rights decisions listed in `README.md`. Later public QA additionally needs one immutable URL and exact payload/release identity.

Desktop browser/touch evidence will remain separate from a physical phone, wired headphones, acoustic output and Max's musical evaluation.
