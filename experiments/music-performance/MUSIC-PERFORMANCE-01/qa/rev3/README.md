# MUSIC-PERFORMANCE-01 rev3 independent QA package

Status: **PREFLIGHT READY / NO PRODUCT CANDIDATE / NO PASS**.

Canonical card: `65f313726394d621d62d92b0ef4d05d478757695:orders/music-performance/MUSIC-PERFORMANCE-01.md` (rev3). This package does not modify or test `runtime/`, does not reinterpret rev3 as a defect in v002, and does not simulate a human player.

The accepted v002 gameplay remains the exact control:

- candidate `1dd0681a3ce406f97a57c838b6e34da85917ffc2`;
- runtime tree `ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27`;
- public control `https://superflight.space/review/r4d/music-performance-01/v002/`.

## What is runnable now

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/tools/build_golden_fixture.py
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/tools/rev3_contract_check.py --selftest
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/tools/run_preflight.py
```

The selftest validates the synthetic golden bundle and proves that the checker rejects pause-clock drift, a tampered settings snapshot, duplicated source attacks and realtime/step divergence. A successful selftest means only that the QA harness is internally executable.

For a future exact candidate:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/tools/rev3_contract_check.py `
  --bundle <candidate-evidence>/evidence-bundle.json
```

Candidate exports use the JSON schemas in `schema/` and the observable contract in `CONTRACT.md`. The checker returns `CANDIDATE_CONTRACT_CHECKS_PASSED`, not an overall PASS: browser interaction, actual PCM, public delivery and human/Max gates remain separate.

## Package map

- `CONTRACT.md` — required observable export and assertions for pause, persistence, layout, step and audio.
- `MANUAL-CHECKLIST.md` — real user-entry-point checklist; physical phone is useful but not an ordinary Review blocker.
- `MOUNTAIN-COMPARISON-CHECKLIST.md` — factual three-variant music comparison, separate from Max taste.
- `schema/` — machine-readable recording, trace, layout, snapshot, audio and bundle shapes.
- `fixtures/golden/` — synthetic contract fixtures and golden realtime/manual-step traces.
- `tools/rev3_contract_check.py` — dependency-free semantic checker.
- `tools/build_golden_fixture.py` — deterministic fixture builder.
- `tools/run_preflight.py` — records the harness-only selftest result.
- `evidence/selftest.json` — current harness execution evidence.

## Boundaries

- The fixture layouts are intentionally small synthetic checker inputs, not proposed Product charts.
- Manual step advances clocks and accepts explicitly recorded operator input. It never creates a tap, estimates thumb movement or claims human playability.
- Logs and step traces do not prove browser PCM, hardware latency, musical quality or enjoyment.
- No physical-phone requirement is added to ordinary Review. If no phone/listener exists, record that limitation and complete all browser/objective checks.
