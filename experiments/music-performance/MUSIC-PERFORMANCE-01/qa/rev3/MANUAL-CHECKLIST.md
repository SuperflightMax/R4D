# Rev3 manual user-entry-point checklist

Run against one exact candidate and record device/browser, candidate/runtime identities and evidence filenames. Desktop mobile-size emulation is useful but is not a physical-phone claim.

## Entry and control baseline

- [ ] Open the normal user URL with no private QA-only navigation required.
- [ ] Load Mountain, Rondo and Wellerman; confirm the frozen v002 control preset is selectable and unchanged.
- [ ] Confirm four lanes, current artwork, real hit line and controls remain legible at 390×844 and 320×700.
- [ ] Start sound from a trusted gesture; first real tap produces browser PCM, not only a log.
- [ ] Hands-off produces accompaniment but no solo; miss/empty tap stays silent and creates no catch-up.

## Intentional pause and preview

- [ ] Open the in-game control panel during a multi-note motif. Wait several wall seconds.
- [ ] Confirm tiles, music position, deadlines and accompaniment do not advance.
- [ ] Use solo/accompaniment/together preview. Confirm the attempt stays paused and panel taps never hit a tile.
- [ ] Continue: same position and played state, no backlog, repeated attack, time miss or stuck voice.
- [ ] Repeat with a hold physically down, then released while the panel is open. Confirm explicit pause interruption, no player miss and no stuck contact.
- [ ] Repeat pause/Continue more than once in one attempt.
- [ ] Put the browser in background separately. Confirm the UI/reason differs from intentional panel pause and recovery is understandable.

## Live changes and persistence

- [ ] Change hit-line height, visual warning/speed, mix and supported effects during pause; Continue without attempt reset.
- [ ] Verify the drawn line, tile geometry and actual hit-test move together.
- [ ] Change BPM during pause. Confirm preserved position, unchanged pitch, future schedule replanned and past timing error unchanged.
- [ ] Modify layout settings without rebuild. Confirm pending values are visibly distinct and current attempt still uses the applied identity.
- [ ] Explicitly rebuild/restart and confirm the new identity/facts are applied without redownloading/redecoding existing resources.
- [ ] Perform A→B→A, repeat and reload/reopen. Confirm global settings persist globally and per-song settings return with each song.
- [ ] Exercise parameter reset, set reset, frozen v002 control and named custom set.
- [ ] Copy/import a valid snapshot; compare applied settings/layout identity. Attempt wrong-version and tampered snapshots; require explicit rejection.

## Layout facts on all three songs

- [ ] Apply two materially different setting sets per song; compare identity and actual actions, not labels.
- [ ] Verify achieved action count/rate, hand distribution/run, repeat/transfer intervals, doubles, holds and bursts against the exported chart.
- [ ] Confirm every source attack appears exactly once and an unplayed group remains silent.
- [ ] Confirm double events are one per hand; holds block only their own hand.
- [ ] Confirm repeat/transfer interval after a hold begins at hold release.
- [ ] Enter an incompatible combination. Confirm specific conflict, last valid layout retained and unrelated controls unchanged.
- [ ] Change BPM, visual speed and hit line independently; layout must not silently rebuild.

## Manual step mode

- [ ] Enter diagnostic pause and record logical seconds, musical position and active states.
- [ ] Exercise next-frame, explicit Δt and next-event commands without waiting realtime.
- [ ] Place early and late taps, an empty tap/miss and an exact event-boundary tap using the ordinary hit-test.
- [ ] Hold two contacts independently; advance several steps; release each separately.
- [ ] Hold across a deadline and confirm each crossed event/deadline is processed exactly once.
- [ ] Reset and replay the same recording. Confirm no stale queue, voice or contact.
- [ ] Compare the normalized realtime and step traces from the same input recording.
- [ ] Confirm no step command creates a tap or release by itself; do not call this human simulation.

## Audio and delivery when present

- [ ] Capture actual mix/solo/accompaniment PCM for all three songs and hash it.
- [ ] Correlate trusted input, shared AudioContext schedule and rendered browser signal; do not claim DAC latency.
- [ ] Confirm zero audio fetch/decode after gameplay input.
- [ ] Check pitch at several BPM values and pause/resume motif/hold output, separating direct release from wet tail.
- [ ] Verify the public immutable URL, manifest, hashes/MIME, cache-busted load, mobile-size smoke and absence of private/dev payload.

If a physical phone, wired headphones or independent listener is unavailable, state that limitation. Do not invent the run and do not turn the missing hardware into an ordinary Review blocker.
