# MUSIC-PERFORMANCE-01 rev6 — independent QA harness

This directory is the Technical QA scope for canonical rev6
`c6f9bc0f006efb2260196a164cd6c7cb75fee6c2` (card blob
`0b2c74d5e1245ebe3d1dcb03cad4d53421693b94`). It does not modify or publish the
product.

The current v009 build is an immutable negative control, not a rev6 candidate:

- Product: `2cfdf335889b07c7814dffc3e98f1f91025d9929`
- runtime subtree: `51db4716924e9acd316dc2eea348d7037d729a85`
- independent public QA: `def47451620dccc988abc29507e73682860df703`

## Commands

Analyze exact staged v009 bytes and create a normalized negative-control export:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/analyze_v009_baseline.py `
  --public-root K:\Agents\R4D\Music-Performance-01\Review\v009\composite-v009-2cfdf33-r9\public `
  --output experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/v009-baseline/export.json
```

Prove that the rev6 verifier rejects that control for the intended reasons:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/verify_rev6_candidate.py `
  --input experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/v009-baseline/export.json `
  --output experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/evidence/v009-baseline/verification.json `
  --expect NOT_REV6
```

Run the verifier's in-memory positive/negative fixture checks:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/tools/verify_rev6_candidate.py --self-test
```

For a future exact Product candidate, export the contract described in
`CONTRACT.md`, then run the verifier without `--expect`. A structural PASS is
only readiness for executable browser/audio QA; it is never the candidate
verdict by itself.

## Boundaries

- Programmatic matrix traversal is allowed; this harness is not an automatic
  human player.
- Browser traces and graph PCM do not prove phone DAC latency, wired-headphone
  output, two-thumb comfort, or musical taste.
- Physical-phone two-thumb play at 10/10/10 remains an explicit product
  acceptance item and is not a blocker for handing a technically checked build
  to Max.
