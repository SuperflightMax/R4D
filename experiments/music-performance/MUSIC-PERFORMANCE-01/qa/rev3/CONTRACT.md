# Rev3 observable QA contract

This is a proposed diagnostic/export contract for a future exact Product candidate. Product may implement it differently internally, but independent QA needs these observations without patching runtime code.

## 1. Exact identity and v002 control

Every evidence bundle records:

- exact candidate commit and runtime tree;
- canonical card commit `65f313726394d621d62d92b0ef4d05d478757695`;
- package, algorithm, applied-settings, source-attack and layout identities;
- the frozen exact v002 control identities from `fixtures/golden/evidence-bundle.json`.

The v002 control preset is compared byte/identity-wise and must not be rebuilt by the new generator. Rev3-only requirements are not reported as historical v002 defects.

## 2. Intentional pause versus system background

Export two intentional control-panel cases: pause during a scheduled motif and pause during a hold. Each case records, immediately before pause, after a nonzero wall wait and at Continue:

- logical milliseconds, musical beat/position and the next evaluation deadline;
- game transport identity/state, scheduled voices, active contacts and attempt identity;
- preview transport/output identity and any gameplay attacks emitted during preview;
- resume backlog, repeated attacks, time misses, stuck voices/contacts and voice-continuation count.

Assertions:

1. Logical time, musical position and deadline are identical across the paused wall interval.
2. Preview uses a separate transport/output while the game remains paused; preview UI input never enters gameplay input.
3. Continue preserves the same attempt and position, emits no backlog or repeated attack and introduces no time miss.
4. A motif may continue, but is not restarted with a fresh attack.
5. A physically released hold is explicitly `interrupted-by-pause`, not scored as a player miss; no contact or voice remains stuck.
6. System background is exported with a distinct reason/UI state and is not silently treated as the intentional control-panel pause.
7. BPM changes cancel/replan only future schedules from the preserved position. Historical attack error remains expressed against the BPM at which it occurred.

## 3. Persistence, applied/pending state and snapshots

The bundle exports global settings, per-package settings and observations after A→B→A, repeat and browser reload/reopen.

- Global: hit-line geometry, visual-warning/speed, master gain and visual effects.
- Per package: BPM, layout settings/identity, instrument/music parameters and solo/accompaniment balance.
- `appliedLayoutIdentity` is the layout used by the current attempt.
- Pending generator values have their own identity and `pendingRequiresRebuild=true`; they do not leak into the attempt before explicit rebuild.
- Reset evidence separately covers one parameter, a set, the frozen v002 control and a named custom set.

Portable snapshots use `settings-snapshot.schema.json`. Identity is SHA-256 of canonical JSON excluding the `identity` member. It includes package/algorithm version, applied layout identity, seed when relevant, global settings and per-song settings. Wrong package/algorithm versions and tampered identities are rejected with explicit reasons.

## 4. Layout generator export and assertions

For each of the three songs, export at least:

- two identical builds with the same source/settings/version/seed;
- two materially different supported setting sets;
- the same applied layout observed under different BPM, visual-warning and hit-line values;
- one incompatible pending configuration that preserves the last valid layout.

`layout-export.schema.json` separates:

- immutable `sourceAttacks` with IDs, MIDI, beat, duration, velocity and articulation;
- generator settings;
- environment values (BPM, visual warning, hit-line geometry, evaluation window);
- resulting actions and recomputable achieved facts.

The checker asserts:

1. Same inputs give the same canonical layout identity and actions.
2. Materially different values give different identities/actions for all three songs.
3. Every source attack belongs to exactly one action; none disappears, duplicates or becomes hidden solo.
4. Source order inside a motif is preserved; group size/span stay within the applied limits.
5. Lanes 1–2 remain left and 3–4 right. A simultaneous pair contains at most one action per hand.
6. A hold blocks its hand through `holdReleaseBeat`; repeat/transfer intervals use previous attack for short actions and previous release for holds.
7. Recomputed action count/rate, hand load/run, repeats, transfers, doubles and holds equal the displayed achieved facts.
8. Conflicts are explicit and do not mutate the applied layout or unrelated settings.
9. BPM, visual-warning, hit line and evaluation geometry do not silently rebuild the layout. A new BPM may make an existing interval conflict visible, but does not rewrite the chart.

Candidate bundles use the complete v002 source-attack universe for their control material: Mountain 76, Rondo 128 and Wellerman 51 attacks. The compact golden fixtures only exercise checker behavior.

## 5. Manual input recording and step equivalence

One `input-recording` is replayed against the same session rules in realtime and manual-step modes. It contains explicit operator pointer/key events only; clock advance commands live in the step trace and cannot synthesize input.

Required coverage: early, late, empty/miss, two-hand double, two independently held contacts, a hold spanning several steps, an event boundary, reset and replay. Pointer/key lifecycle must balance, key repeat is excluded and no event kind named autotap exists.

The two traces are normalized by logical result (`contactDown/Up`, `hit`, `miss`, `attack`, `release`, `reset`, `replayStart`, `summary`). After removing only clock-advance records, their ordered logical results must be identical. Manual step must exercise frame, explicit Δt and next-event advances, cross every deadline once, use less wall time than the logical span and leave no old queue/contact/voice after reset/replay.

This demonstrates deterministic clock/input semantics. It is not a reaction simulator, thumb-motion model, realtime acoustic test or human playability finding.

## 6. Browser audio evidence when a candidate exists

Preflight keeps `audio.status=pending-candidate` and contains no fake capture. A candidate bundle changes this to `complete` and includes actual browser-graph PCM for all three songs:

- capture path, byte count and SHA-256;
- sample rate, peak, nonzero and clipped sample counts;
- trusted input correlation and post-input fetch/decode counts;
- BPM/pitch observations at several supported points;
- motif/hold pause and resume observations, distinguishing direct voice/release from wet tail.

Required assertions: nonzero PCM, no clipping at 0.999, zero audio fetch/decode on tap, pitch preserved across BPM, pause without drift/repeated attack/stuck voice. Browser PCM ends before OS/DAC/headphones and is labelled accordingly.

## 7. Candidate-level checks still outside this preflight

- headed real-browser interaction and responsive visual/hit-test geometry;
- actual Product pause/preview/Continue and persistence across a real reload;
- actual generated full-song layouts and source-loss audit;
- actual Web Audio PCM and public immutable build identity;
- physical phone/headphones/background when available;
- Max comparison and musical acceptance.
