# MUSIC-PERFORMANCE-01 rev2 public v002 independent QA

Verdict: **PUBLIC_REVIEW_PASS_WITH_LIMITATIONS**

- Public URL: https://superflight.space/review/r4d/music-performance-01/v002/
- Exact candidate: `1dd0681a3ce406f97a57c838b6e34da85917ffc2`
- Parent release commit: `7018ee2da7a54af4e600d977d60dbb58b4d28ddd`
- Runtime tree: `ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27`
- Public payload tree: `79190ab2b4ba95cc7805b1a6e4b8c9d8a4fefe71715789bc42039dd994392096`
- Build identity SHA-256: `12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02`

## HTTPS identity and payload

- Cache-busted `build-identity.json` returned 200 over HTTPS with `no-store`, exact candidate and exact runtime tree.
- 245/245 files (24,744,277 bytes) matched SHA-256, size and MIME. Aggregate public tree matched.
- 14/14 selected QA/source/render/WAV/OGG/test/dev paths returned 404.
- No localhost, loopback, RFC1918 or `file://` references were found in public text resources. Runtime failed responses, console errors and page errors: 0.

## Entry point and responsive loads

- All three packages loaded at 390×844 and 320×700 with 24/53/23 tiles, four lanes, working package/timbre/release/manual-BPM/spatial controls and no horizontal overflow.
- Screenshots were visually inspected. Generated observatory art, falling tiles, rhythm line and four lane labels render in the settled captures. This remains desktop mobile-size emulation.

## Public Web Audio observations

- Hands-off Mountain: accompaniment peak 0.278702, mix peak 0.228536, `soloDry=0`, solo voice starts 0.
- Empty trusted tap: note results 0, voice starts 0, solo signal events 0; no queued catch-up was observed.
- mountain: mk-action-05 (pointer 2), mk-action-06 (pointer 3); same-clock schedule 0.000 ms; solo PCM peak 0.564842, clipped samples 0.
- rondo: rondo-action-009 (pointer 4), rondo-action-010 (pointer 5); same-clock schedule 2.902 ms; solo PCM peak 0.401294, clipped samples 0.
- wellerman: wellerman-action-008 (pointer 6), wellerman-action-009 (pointer 7); same-clock schedule 0.000 ms; solo PCM peak 0.595900, clipped samples 0.
- Isolated trusted hold `mk-action-08`: accepted once, held 500 ms, release reason `pointerup`, same-clock schedule 0.000 ms. Solo PCM peak 0.388915; wet PCM peak 0.065968; clipped samples 0.
- Before deliberate QA decoding, post-input Fetch API events: 0; audio decode events: 0; runtime resource/decode events: 0.
- Chromium did lazily request allowlisted visual feedback PNGs after the first short and hold inputs. These were image subresources, not audio fetch/decode, and did not gate the same-clock voice schedule or captured PCM. If a future gate requires zero network of any kind after input, those UI sprites should be explicitly preloaded.

## Harness corrections

- An initial run omitted `qa=1`; it was stopped and retained as a harness diagnostic, not used as product evidence.
- The combined run's hold contact raced a moving tile. The hold verdict comes from the separate target-verified trusted-touch run; its trace and PCM are retained.
- The combined raw JSON intentionally retains its stricter `no-any-request` and raced-hold FAIL booleans. Consolidated PASS depends on the successful follow-up and the required zero audio-path fetch/decode counters, not on rewriting raw evidence.

## Commands

```text
git rev-parse HEAD
git ls-remote origin refs/heads/codex/r4d-music-performance-01
python qa/rev2/public-v002/verify_public_payload.py --base-url https://superflight.space/review/r4d/music-performance-01/v002/ ...
playwright-cli open <cache-busted-v002> --headed --browser chrome
playwright-cli snapshot
playwright-cli run-code --filename qa/rev2/public-v002/public_browser_audio_playwright.js
playwright-cli run-code --filename qa/rev2/public-v002/public_hold_followup_playwright.js
python qa/rev2/public-v002/consolidate_public_v002.py
```

## Limitations

1. No physical phone, wired headphones, hardware/DAC capture or independent listener was available.
2. Desktop viewport emulation is not human two-thumb playability or real mobile background behavior.
3. Captured PCM ends at the browser Web Audio graph.
4. Musical taste and enjoyment remain Product/Max decisions.
