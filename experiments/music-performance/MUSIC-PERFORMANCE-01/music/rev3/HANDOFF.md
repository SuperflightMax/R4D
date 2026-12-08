# Mountain King rev3 factual comparison handoff

Package: `r4d-music-mountain-king-rev3-comparison-01`.

The generated package contains one completed 12-bar/48-beat phrase at 96 BPM
in neutral order: exact current v002 control, candidate A and candidate B. Each
variant has independently hashable full, accompaniment-only and solo-only WAV
and MP3 files. All nine full/stem renders are 32.8 seconds, stereo, 44.1 kHz.

## Exact control

The control uses Chromium `OfflineAudioContext` PCM rendered from the exact
v002 MP3 assets and event data, candidate
`1dd0681a3ce406f97a57c838b6e34da85917ffc2`, runtime tree
`ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27`.
The preset is 96 BPM, VSCO violin, natural release, spatial off, master 0.82,
accompaniment bus 0.82 and solo bus 1.0. The public v002 URL remains the live
interactive control; the three files here are ideal-authored-input references.

## Candidate A — event path

- 24 responsive actions / 76 notated solo attacks; 21 motifs and 3 explicit
  holds.
- 62 sampled spiccato notes and 14 sampled arco-sustain notes. A normal tap
  automatically gates a ≥0.9-beat note for its musical duration; it does not
  have to become a contact-controlled hold.
- Task-authored accompaniment: 24 piano-bass, 144 staggered piano-harmony, 96
  cello-spiccato, 24 cello-sustain, 24 low violin-pad and 5 timpani events.
- BPM changes event times only. Sample pitch formula has no tempo term.
- Accompaniment audit: 317 events, longest exact sequential match to the solo
  line is one pitch; hidden solo was not detected.

## Candidate B — prepared accompaniment + responsive solo

The prepared accompaniment is the candidate arrangement without solo, with
bounded task-authored early reflections. The responsive solo is the same
separate sampled event path as A. Manual BPM 84–108 runs in a realtime
WSOLA-style AudioWorklet (4096-frame Hann window, 1024-frame synthesis hop,
±256-frame correlation search); it does not change whole-mix playback rate or
re-render the file on slider movement.

Offline validation at 84/96/108 BPM measured exact expected durations
37.485714/32.8/29.155556 seconds and 0.0-cent dominant-pitch delta on a real
CC0 violin probe. The known limitation is audible, not hidden: this bounded
implementation is not a mastering-grade phase vocoder, so attacks can soften
or flutter at the range edges.

## Comparable level and headroom

The exact control is unscaled. Candidate A and B each receive one documented
static gain so all full references measure `-16.499 LUFS` by the same
BS.1770-style method. Full sample peaks are respectively `-3.674`, `-2.381`
and `-2.407 dBFS`; clipped sample count is zero. There is no limiter,
compressor or waveshaper. Stem values and exact hashes are in
`PACKAGE-MANIFEST.json` and the generated validation report.

## Browser feasibility observed

Chromium at 390×844 loaded the local comparison without console errors. A and
B each produced isolated responsive-solo analyser peak `0.207971`; resource and
decoded-buffer counts were unchanged across tap (zero post-input fetch/decode).
A froze `AudioContext.currentTime` during a two-second wall wait. B froze its
worklet frame at `1476480` during a two-second wall wait and advanced to
`1497088` after resume. Neither path incremented/repeated the motif on resume.

This was desktop mobile-size emulation, not a physical phone, OS/DAC/headphone
measurement or human musical review. The Builder did not publish HTTPS links.
Lead can serve/publish the generated static folder unchanged.

## Rights

Notation is the pinned Mutopia Public Domain edition. All instrumental sources
are the already-pinned VSCO 2 CE and VCSL commits under CC0-1.0. The source lock
contains 36 exact source files plus URLs, local paths and SHA-256 values. No
modern recording/arrangement, vocal, lyric, paid asset, license negotiation,
oscillator or generated technical tone is included.

## What Max must choose

Metrics establish identity, comparability, headroom and feasibility only. Max
must listen to current/A/B and choose one, reject all three, or ask for another
direction. This handoff does not extend any candidate to Rondo or Wellerman and
does not authorize runtime integration or Review publication.
