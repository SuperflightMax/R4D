# Future exact-candidate browser/audio checklist

Run only after the exact Product SHA/runtime subtree and its export are frozen.
The matrix verifier is a prerequisite, not the browser verdict.

## User entry and controls

- Fresh headed contexts at 320×700 and 390×844; ordinary swipe/tap only where
  reachability is under test.
- All nine stable IDs visible; default and saved package are explicit.
- Linked slider: raw trusted drag/tap through 1→10→1 shows synchronous values at
  every step. Unlink keeps values. Relink shows and applies the last manually
  changed value, not a value changed by synchronization.
- In the pult, edits remain pending. Cancel restores applied numbers, exact
  manual values, layout identity and position. One Apply is atomic.
- Tempo-only Apply continues at the same musical position. Frequency/finger
  Apply visibly explains rebuild and performs exactly one restart. Checkbox-only
  changes neither layout nor transport.
- Representative invalid independent combination shows the concrete two-hand
  conflict and a nearest proposal. Nothing changes until the player accepts it;
  cancel keeps the last valid set.
- A→B→A, Repeat and reload restore package-scoped applied values, link state,
  exact manual tuning and calibration/layout identity. Two Mozarts and two
  Jingle Bells remain separate.

## Real input and music

- On a moving plaque, trusted pointerdown starts nonzero Web Audio graph PCM and
  the correct first source attack without beat wait, quantization or catch-up.
  Capture pointer timestamp, audio clock, scheduled attack and rendered PCM on a
  shared browser scale; do not label this at-ear latency.
- Early/late taps stay early/late. Grouped attacks preserve their authored
  intervals relative to the actual tap.
- On a real pair, test left only, right only and both with independent pointerId.
  Each side owns only its source role. One release/cancel does not stop the other.
- Explicit hold remains active through frame/Δt/next-event and releases on
  pointerup/cancel. An ordinary note tail is not finger occupancy.
- Miss and empty tap create zero player-role voice and no later queue; backing
  position/tempo continues. Hands-off produces no hidden solo.
- Pause during motif/hold, Continue, BPM change, reset, song switch, full ending
  and Repeat produce no repeated attack, cut/duplicated tail, stale deadline or
  stuck voice.
- Preview Reference/Solo/Backing/Together uses one aligned position and an
  isolated transport. It cannot leak into gameplay or provide hidden solo.
- Record post-input request/fetch/decode/stretch counters; all must stay zero.

## Manual step equivalence

- Replay `fixtures/manual-step-recording.json` once in normal realtime and once
  with controlled frame/Δt/next-event steps.
- Persist resolved action/source IDs, logical event log and result hash. The
  logical result must match; the step buttons must never act as auto-taps.
- Use realtime output separately for PCM/audibility observations. Step mode does
  not prove device latency or sound quality.

## Explicitly open

- 10/10/10 dense section and exit for each song on a physical phone with two
  human thumbs.
- Wired-headphone/DAC/acoustic audibility and latency at ear.
- Comfort, challenge and musical taste (Max).
