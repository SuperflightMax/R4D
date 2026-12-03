# MUSIC-PERFORMANCE-01 rev2 — first factual music handoff

Package ID: `r4d-music-mountain-king-rev2-slice-01`

Builder: `builder-r4d-music-audio-01`

Canon: `orders/music-performance/MUSIC-PERFORMANCE-01.md` at
`7e7b9d3b8938c6b55084053cefe2e44fe543ade8` (revision 2).

This directory is new rev2 work. It does not alter the frozen V001/rev1
packages or `runtime/`.

## What this slice proves

- the 76-note, 12-bar Mountain King line is represented by 24 explicit game
  actions (21 motifs plus three special holds), not by hidden autoplay;
- a normal tap starts the first attack at the real trigger and schedules only
  the declared notes inside that motif relative to that tap;
- a missed action is silent and is never queued or caught up;
- pointer/key release does not shorten a normal tap motif; release controls
  only an explicitly marked hold;
- accompaniment is scheduled from individual real sample events at the chosen
  manual BPM. BPM does not select or stretch a background MP3 and does not
  enter the pitch-ratio calculation;
- accompaniment contains piano, cello-section spiccato, cello-section sustain
  and timpani, and does not contain the solo melody;
- the solo is a CC0 VSCO 2 CE violin, with separate spiccato and arco-vibrato
  source zones. No oscillator, generated tone, technical beep, limiter,
  compressor, or waveshaper is used.

The files under `mountain-king-slice/` are generated factual handoff data. The
large runnable package and audio renders are written to:

`K:\Agents\R4D\Music-Performance-01\music\rev2\package\r4d-music-mountain-king-rev2-slice-01`

## Rebuild

Prerequisites: Python 3, NumPy and SoundFile with MP3 support. The pinned CC0
source samples and their license files must exist under the paths recorded in
`mountain-king-slice/source-lock.json`.

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev2/build_slice.py
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev2/validate_slice.py
```

Serve the K package (opening `file://` will not satisfy browser fetch rules):

```powershell
Set-Location 'K:\Agents\R4D\Music-Performance-01\music\rev2\package\r4d-music-mountain-king-rev2-slice-01'
python -m http.server 8765
```

Then open `http://127.0.0.1:8765/`. Select 72–132 BPM before Start; the BPM is
locked for that attempt. Space or the large trigger button plays the current
action. `Miss current` advances silently. Stop cancels scheduled sources.

`qa-reference-only/` contains ideal-timing renders solely for audible QA. It is
not runtime material and does not grant permission to autoplay the solo.

## Integration boundary

`gameplay-music-contract.rev2.json` is a proposed music/gameplay handoff for
the concurrent Product Builder. It intentionally is not written into
`runtime/music-package.contract.json`. The current runtime contract cannot
express motifs or event-scheduled manual BPM safely.

## Rights

See `RIGHTS.md` and the generated `source-lock.json`. The notation source is a
public-domain Mutopia edition. VSCO 2 CE and VCSL samples are CC0-1.0. The
arrangement, motif grouping, event data, runner and renders in this handoff
were created for this task by `builder-r4d-music-audio-01`.

## Remaining two music handoffs

The same proven event/motif contract is now authored for the two remaining
pieces without changing the integrated Mountain package:

- `r4d-music-rondo-alla-turca-rev2-01`: 128 source solo notes in 53 authored
  actions, 27 left / 26 right, three explicit cadence holds, manual 84–132
  BPM (default 108);
- `r4d-music-wellerman-rev2-01`: 51 source solo notes in 23 authored actions,
  12 left / 11 right, two explicit long-note holds, manual 72–120 BPM
  (default 96).

Both packages contain richer piano/cello/timpani accompaniment with zero exact
solo pitch/onset duplication, VSCO 2 CE violin and VCSL harmonica timbres, two
release profiles, the moderate native-Web-Audio spatial contract, slow/default/
fast validation renders, source locks, manifests and exact runtime allowlists.

Large bundles:

- `K:\Agents\R4D\Music-Performance-01\music\rev2\package\r4d-music-rondo-alla-turca-rev2-01`
- `K:\Agents\R4D\Music-Performance-01\music\rev2\package\r4d-music-wellerman-rev2-01`
- `K:\Agents\R4D\Music-Performance-01\music\rev2\shared\r4d-music-rev2-shared-harmonica-01`

Rebuild and validate only these two packages:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev2/build_remaining_packages.py
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev2/validate_remaining_packages.py
```

`remaining-packages-catalog.json` and `remaining-validation-report.json` are
the concise handoff entry points. Product Builder remains the only runtime
writer; no package in this music scope is a Review publication.
