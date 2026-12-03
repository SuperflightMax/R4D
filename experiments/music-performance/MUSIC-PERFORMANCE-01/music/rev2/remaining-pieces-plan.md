# Rondo and Wellerman completion record

This file replaces the pre-build plan from Mountain slice 01. The two music
handoffs are complete as integration inputs; runtime integration and QA remain
with their assigned owners.

## Rondo alla turca

- Package: `r4d-music-rondo-alla-turca-rev2-01`.
- Exact notation: pinned Pianomi/Traume CC0 MIDI and PDF already rights-gated
  in rev1.
- The recorder-driven rev1 octave shift is removed: all 128 solo notes use the
  exact source notation octave. No local contour edits are made. Two added
  A5/C6 violin zones come from the same pinned VSCO 2 CE commit.
- 53 one-quarter musical gestures replace 128 one-note actions. Runs of four
  sixteenths remain internal, tap-relative motif timing.
- Pattern: 27 left / 26 right, no adjacent same-hand actions, three explicit
  cadence holds at beats 15, 31 and 47.
- Manual tempo: 84–132 BPM, default 108, step 1. Validation points: 84, 108,
  132 BPM.
- Accompaniment: exact CC0 left hand plus task-authored cello spiccato,
  sustained cello and restrained timpani. Exact solo pitch/onset matches: zero.

## Wellerman

- Package: `r4d-music-wellerman-rev2-01`.
- Exact notation: pinned public-domain Artform MusicXML; no lyric, vocal,
  recording or modern third-party arrangement is exported.
- 23 two-beat/phrase gestures replace 51 one-note actions. The real rest
  between beats 29 and 33 is retained; no empty tile is invented to force a
  numerical target.
- Pattern: 12 left / 11 right, no adjacent same-hand actions, two explicit
  holds at beats 33 and 35 instead of the rev1 baseline's 35 holds.
- Manual tempo: 72–120 BPM, default 96, step 1. Validation points: 72, 96,
  120 BPM.
- Accompaniment: exact public-domain lower staff plus task-authored cello
  spiccato, sustained cello and restrained timpani. Exact solo pitch/onset
  matches: zero.

## Shared second timbre

`r4d-music-rev2-shared-harmonica-01` contains 28 decoded VCSL CC0 assets:
normal and vibrato sustains plus articulated and natural releases across seven
root notes. The mapping is compatible with all three rev2 melodies. Product
Builder may add this mapping/assets to Mountain without changing Mountain's
authored events or accompaniment.

## Objective closure

- Both packages preserve every source solo note inside explicit authored
  actions; misses remain silent and normal tap release cannot truncate motifs.
- Slow/default/fast renders use one identical accompaniment/solo pitch plan;
  BPM appears only in event timing and gates.
- Every package audio file decodes as stereo 44.1 kHz, all render peaks retain
  headroom, and no limiter, waveshaper, oscillator or generated tone is used.
- Runtime allowlists exclude renders and QA-only ideal-input references.
- Musical pleasure/taste remains Max's decision; this record is not that
  acceptance and does not publish Review.
