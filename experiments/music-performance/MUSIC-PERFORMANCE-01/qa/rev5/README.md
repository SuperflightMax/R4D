# MUSIC-PERFORMANCE-01 rev5 independent QA package

Status: **HARNESS READY / NO EXACT PRODUCT CANDIDATE / NO PASS**.

Canonical card: `d482da3d2231d2e5290461fda63c54274d04535f:orders/music-performance/MUSIC-PERFORMANCE-01.md` (rev5, 18 December 2026).

This directory is Technical QA scope only. It does not change or test `runtime/`, `music/`, `design/`, release or server content. The bundled data is synthetic checker material; it is not an Astra level, an audio render, a human-playability result or a musical acceptance.

## Runnable now

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev5/tools/build_golden_fixture.py
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev5/tools/rev5_contract_check.py --selftest
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev5/tools/run_preflight.py
```

The self-test validates the golden preflight bundle and proves that the checker rejects missing levels, a wrong default, shortened endings, duplicated player-role ownership, a hidden/miss solo, post-input work, realtime/step divergence, unsafe public rights and a candidate without actual PCM.

For a future exact candidate:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev5/tools/rev5_contract_check.py `
  --contract <candidate-evidence>/candidate-contract.json `
  --evidence <candidate-evidence>/evidence.json `
  --recording <candidate-evidence>/manual-step-recording.json
```

A successful candidate contract check is not the final verdict. Headed trusted-input browser runs, captured PCM, the six complete endings, public HTTPS bytes and the stated physical-device limitations still need to be recorded for the exact SHA.

## Package map

- `CONTRACT.md` — observable candidate/export contract and assertions.
- `MANUAL-CHECKLIST.md` — entry-point and acoustic/browser checklist for every new level.
- `PUBLIC-CHECKLIST.md` — future immutable Review postcheck.
- `fixtures/level-expectations.json` — exact six selected arrangements, archives, card anchors and frozen old IDs.
- `fixtures/golden/` — generated synthetic preflight fixtures.
- `schema/` — structural JSON schemas; semantic checks live in the checker.
- `tools/rev5_contract_check.py` — dependency-free semantic checker.
- `tools/build_golden_fixture.py` — deterministic synthetic fixture builder.
- `tools/run_preflight.py` — writes the current harness-only self-test result.
- `evidence/selftest.json` — executable harness evidence, never a Product PASS.

## Exact inputs required from Product/Music before candidate QA

1. Exact candidate commit, parent and runtime subtree SHA-256; clean candidate diff inventory.
2. Candidate `candidate-contract.json`, `evidence.json` and manual-step recording matching the schemas here.
3. Nine stable runtime IDs, with six canonical keys from the fixture and the three frozen v008 control IDs; first-open default must resolve to Shchedryk.
4. Per-level full reference duration/end marker, authorial tempo map identity, player-role source attacks/groups, backing exclusion map and scenario anchor action IDs.
5. Exact browser asset inventory with SHA-256, byte size, MIME, provenance, rights/distribution decision and public/private/build-only classification.
6. Read-only access to the exact candidate webroot and, separately, the six selected private source/reference files needed for comparison. Private archives or links must not be committed here.
7. Read-only diagnostics sufficient to correlate trusted pointerdown, browser audio-clock source scheduling and captured PCM onset, and to export session/layout/step traces without synthesising gameplay input.
8. When published later: exact immutable Review URL, public payload manifest/tree/build identity and the release receipt.

Future payload command:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev5/tools/rev5_public_check.py `
  --base-url <immutable-https-review-url> `
  --manifest <public-manifest.json>
```

Desktop touch emulation is useful browser evidence, not a physical Android, two-thumb comfort, wired-headphone observation or acoustic/DAC-latency proof. Those facts must remain explicitly separate.
