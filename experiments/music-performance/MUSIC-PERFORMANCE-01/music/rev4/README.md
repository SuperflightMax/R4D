# MUSIC-PERFORMANCE-01 rev4 — Music/Audio receipt and first observable

Status: `BLOCKED_NO_QUALIFYING_OFFLINE_RENDER_TRACT` (source preflight complete; no audio render claimed).

## Receipt and boundary

- Exact card read in full: `8c1328ef51c7c37450987d183af2552106184f36:orders/music-performance/MUSIC-PERFORMANCE-01.md`, revision 4.
- Direct start authority recorded in the handoff: `Sentinel_08ab60dc75b88191b8d2e7da4bdd9233`.
- Work is confined to `music/rev4/` and `K:\Agents\R4D\Music-Performance-01\music\rev4\`.
- No runtime, gameplay, control, BPM, audio-engine, QA, release, publication, installation, account activation, purchase, or new-license action was performed.

## Arrangement decision

The preferred Mozart source was checked first. Mutopia ID 108 is a Public Domain piano score/MIDI, not a ready multitrack orchestration, so it was not relabelled as one.

The allowed alternative selected for the first preflight is Beethoven, Symphony No. 5 in C minor, Op. 67, movement I, Mutopia ID 941:

- source page: <https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=941>
- work/source: Beethoven; Breitkopf & Härtel (1862–1865)
- Mutopia maintainer: Stelios Samelis; adapted to LilyPond 2.16.2 by Johannes Heinecke
- rights label on the exact source page: `Public Domain`
- full orchestral digital source: 12 musical tracks plus one control track
- local immutable downloads: `K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\source\`

The MIDI is format 1, 384 ticks/quarter, 2/4, 192 BPM, 316.5625 seconds, 13 declared tracks and 8,295 completed note-on/off pairs. The complete event-level parse is at:

`K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\analysis\source-midi-analysis.json`

Run the dependency-free inspection again with:

```powershell
py -3 experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev4/inspect_midi.py `
  K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\source\Symphony5_1.mid `
  K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\analysis\source-midi-analysis.json
```

## Source mapping defect that must be corrected before rendering

The score/source structure is genuinely orchestral: flute, oboe, clarinet, bassoon, horns, trumpets, timpani, violin I, violin II, viola, cello and double bass. However, the supplied LilyPond MIDI mapping assigns both the horn and trumpet staves to General MIDI `english horn` (zero-based program 69); the trumpet source file also labels its staff as `Corni in Es.`. A qualifying import must map those two staves to real horn and trumpet instruments instead of trusting the embedded GM programs.

## Installed-tract inventory

Read-only inventory found:

- Audacity `3.7.7.0` at `C:\Program Files\Audacity\Audacity.exe`;
- its MIDI import/export module, built-in effects and Nyquist effects;
- no registered external VST/VST3 orchestral instruments in Audacity's plugin registry;
- no common VST3/VST plugin directories;
- no MuseScore, Muse Sounds, REAPER, Ardour, LMMS, Kontakt, Spitfire/BBCSO, SF2/SF3, Muse Sounds `.mss`, or orchestral VST3 payload in PATH, standard program locations, the user program/documents locations, `E:\R4D`, or `K:\Agents`.

Audacity can import a MIDI Note Track and send it to a Windows MIDI playback device, but it is not a qualifying multitrack orchestral offline renderer here. Capturing Microsoft GS playback in real time would be a low-quality workaround, not the required own offline render with verified instrument mapping and stems.

Existing raw CC0 VSCO/VCSL samples from rev2 were deliberately not wired into another custom Python/sample renderer: rev4 explicitly requires a ready music-production tract and forbids replacing it with a home-built DAW/synth/player.

## Concrete blocker and next allowed alternative

No full mix or stem exists yet. The blocker occurs before the audio/evidence gate: this workstation has no already installed, usable orchestral notation/DAW renderer or instrument library. Therefore there is no honest `render`, no waveform/masking comparison, and no solo-note audibility claim in this preflight.

The next allowed alternative is to make an offline-capable tract already available on this workstation under separate authority—e.g. an installed MuseScore Studio + Muse Sounds Core setup, or an existing licensed orchestral DAW/library—without this Builder installing software, creating an account, accepting terms, or buying anything. The next production pass can then:

1. import the pinned score/MIDI;
2. correct horn/trumpet mappings and verify all 12 parts;
3. select a finished phrase and render full mix plus natural stems;
4. compare event counts, solo stem and full mix at the critical passage;
5. report waveform/headroom evidence and exact render hashes.

This preflight package is not suitable for Max Review, runtime integration, or publication.
