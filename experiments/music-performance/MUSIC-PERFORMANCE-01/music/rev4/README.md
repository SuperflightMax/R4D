# MUSIC-PERFORMANCE-01 rev4 — first offline-render observable

Status: `FIRST_OFFLINE_RENDER_OBSERVABLE_COMPLETE / TOOLCHAIN_C_WRITE_BLOCKER / NOT FOR MAX REVIEW`.

## Receipt and boundary

- Exact card read in full: `8c1328ef51c7c37450987d183af2552106184f36:orders/music-performance/MUSIC-PERFORMANCE-01.md`, revision 4.
- Direct start authority: `Sentinel_08ab60dc75b88191b8d2e7da4bdd9233`.
- Work is confined to `music/rev4/` and `K:\Agents\R4D\Music-Performance-01\music\rev4\`.
- No runtime, gameplay, pult, BPM control, audio-engine, QA, release or publication change was made.

## Source and renderer

The first observable uses Beethoven, Symphony No. 5 in C minor, Op. 67, movement I, Mutopia ID 941. Mutopia marks the exact orchestral notation/MIDI contribution `Public Domain`; full provenance is in [RIGHTS.md](RIGHTS.md).

The renderer is the official MuseScore Studio 4.7.8 portable PAF from the MuseScore download page. The verified installer was run once into K: without administrator rights, MuseHub, an account, an activation, PATH/file-association changes or a system install. `TEMP` and `TMP` were kept on K:. Offline export uses the bundled `MS Basic.sf3`, whose local license is MIT.

- portable root: `K:\Agents\R4D\Music-Performance-01\music\rev4\toolchain\musescore-portable-4.7.8\MuseScorePortable\`
- installer SHA-256: `1dde31d45c4cd4322cc51314260dbcfb8399f5ec0a33d02b517b1d54b519515b`
- `MS Basic.sf3` SHA-256: `5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c`

Important boundary result: the PAF wizard stayed on K:, but the first application launch still created `C:\Users\user\Documents\MuseScore4\` (empty standard subdirectories plus a 1,771-byte built-in-styles link), `C:\Users\user\AppData\Local\MuseScore\` (a 1,762-byte Direct3D Qt pipeline cache), and a 1,827-byte accompaniment-project shortcut under the Windows Recent directory. These artifacts were created during this run, inventoried, and removed after MuseScore closed; post-cleanup checks report them absent. No further MuseScore run was made after detecting this. Therefore this portable route does **not** satisfy a future zero-write-on-C requirement without a separately verified, supported redirection method.

## Package

Package ID: `music-rev4-beethoven-op67-mvt1-ms-basic-slice-v001`.

The builder selects source ticks `99840..113664` (source time `81.25..92.50 s`, score duration `11.25 s`, bars 131–148 under the source's bar-one origin) at 192 BPM in 2/4. The featured part is source track 8, Violin I:

- 41 expected note-on events, MIDI 71–84;
- solo velocity scale `1.10`;
- accompaniment velocity scale `0.72`;
- zero accompaniment events with the same source tick and pitch as a featured event;
- source horn mapping corrected from GM 69 to French horn 60;
- source trumpet mapping corrected from GM 69 to trumpet 56 (the selected window contains no trumpet note events).

MuseScore omits source parts with no events in this window. The full render project therefore contains the eight active parts: clarinet, bassoon, horn, Violin I, Violin II, viola, cello and double bass. This remains an orchestral multitrack phrase, not a monophonic MIDI or bass-plus-chords substitute.

## Listening files and measured headroom

All three WAVs are 44.1 kHz, stereo, 32-bit IEEE float and 14.25 seconds, including MuseScore's three-second release tail. No limiter or normalization was added.

| Role | Local path under the package root | SHA-256 | Peak | RMS |
| --- | --- | --- | ---: | ---: |
| Full mix | `production\v001\renders\ms-basic\beethoven-op67-mvt1-bars131-148-full-ms-basic.wav` | `f1d0705d7e9acab419fa6dce9c24ee53c4346eb2216a7c1ed4a28fa0c384ef90` | -5.839 dBFS | -20.788 dBFS |
| Accompaniment only | `production\v001\renders\ms-basic\beethoven-op67-mvt1-bars131-148-accompaniment-ms-basic.wav` | `d096e6700eaf715a898c859618215dfab48b779ae092d3a4bf51c569d1c61376` | -6.330 dBFS | -21.760 dBFS |
| Violin I only | `production\v001\renders\ms-basic\beethoven-op67-mvt1-bars131-148-violin1-solo.wav` | `2f4795b382fb95259f49a89ded1358ba20f9c79358aed16e94dc6b716e1e056e` | -11.733 dBFS | -27.718 dBFS |

Package root:

`K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\`

## Note-on versus masking evidence

`production\v001\analysis\render-analysis.json` (SHA-256 `87c2a516fe06a377a9b93acb30a8fe1e7c9df1698efb7897d4f1f8205962d944`) checks a 30–80 ms window at every expected featured attack:

- solo stem: 41/41 windows non-silent, minimum onset-window RMS -36.071 dBFS;
- full mix: 41/41 windows non-silent, minimum onset-window RMS -25.952 dBFS;
- the three renders have equal sample counts;
- sample-domain `full − accompaniment` equals the independently rendered solo: correlation `1.0`, best-fit gain `0.999999985`, residual-energy ratio `0.0` at report precision.

This establishes that every expected solo note-on exists in the rendered signal and is present in the full orchestral mix. It does not replace Max's listening decision about musical balance, tone or taste.

## Reproduction

Build the bounded full/solo/accompaniment MIDI and event evidence from the pinned source parse:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev4/build_beethoven_slice.py `
  K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\analysis\source-midi-analysis.json `
  K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\production\v001\midi
```

The full and accompaniment MIDI files were opened in the portable MuseScore Studio and saved locally as the two `.mscz` projects in `production\v001\projects\`, with the `MuseScore Basic` sound profile. The solo WAV was exported directly from its single-part MIDI. Offline re-export uses the portable launcher and `-o`:

```powershell
$env:TEMP = 'K:\Agents\R4D\Music-Performance-01\music\rev4\temp'
$env:TMP = $env:TEMP
$ms = 'K:\Agents\R4D\Music-Performance-01\music\rev4\toolchain\musescore-portable-4.7.8\MuseScorePortable\MuseScorePortable.exe'
& $ms -o <output.wav> <project.mscz-or-solo.mid>
```

Then run `analyze_render.py` with `slice-events.json`, full, solo and accompaniment WAV paths. The script supports MuseScore's IEEE-float WAV output without third-party Python packages.

## Honest limitation

This is a technically coherent first observable, not a final orchestral production or a Max-selected musical result. `MS Basic` is the official bundled, MIT-licensed SoundFont, not Muse Sounds/BBCSO. No Muse Sounds package was installed and no account or MuseHub path was used. The current executable path must not be run again under a strict zero-C-write constraint. The completed audio package remains available for ordinary local listening and further Music/Audio work, but it is not published, integrated, or claimed ready for Max Review.
