# MUSIC-PERFORMANCE-01 rev3 — Mountain King audio comparison

Package ID: `r4d-music-mountain-king-rev3-comparison-01`.

This bounded package compares the exact v002 Mountain King data/assets with two
candidate audio paths over the same 12 bars (48 beats) at 96 BPM. It does not
change `runtime/`, publish Review, select taste for Max, or extend the approach
to Rondo/Wellerman.

- `0`: immutable v002 MP3 samples, authored events, default violin/natural
  release, spatial off, and existing Web Audio gains/envelopes.
- `A`: event-scheduled accompaniment and responsive solo. BPM changes event
  times only. Ordinary taps with notes at least 0.9 beat long use sampled arco
  sustain; contact-controlled holds remain explicit.
- `B`: a prepared accompaniment with no solo plus the same independent
  responsive sampled solo. Manual BPM uses a realtime WSOLA-style AudioWorklet,
  never whole-mix `playbackRate`.

Large WAV/MP3/assets and the runnable page are generated under:

`K:\Agents\R4D\Music-Performance-01\rev3\music\r4d-music-mountain-king-rev3-comparison-01`

Build:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev3/build_comparison.py
```

Serve locally (audio worklets require HTTP, not `file://`):

```powershell
Set-Location 'K:\Agents\R4D\Music-Performance-01\rev3\music\r4d-music-mountain-king-rev3-comparison-01'
python -m http.server 8873
```

Open `http://127.0.0.1:8873/comparison/` on the same machine. A Lead may later
publish the generated folder as simple separate links; this Builder did not.

Technical interpretation belongs in `VALIDATION.md`; rights/provenance are in
`RIGHTS.md` and the generated `rights/source-lock.json`. The control reference
uses exact v002 bytes and ideal authored attacks; the existing public v002 URL
remains the live control. The comparison renders are not recordings of a human
performance and are not substitutes for Max's listening choice.
