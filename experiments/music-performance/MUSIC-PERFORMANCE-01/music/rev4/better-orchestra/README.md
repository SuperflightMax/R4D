# MUSIC-PERFORMANCE-01 rev4 — VSCO2 CE / sfizz comparison candidate

Status: `TECHNICAL_COMPARISON_PACKAGE_COMPLETE / INDEPENDENT_LISTENING_REVIEW_REQUIRED / NOT PUBLISHED`.

Package ID: `music-rev4-beethoven-op67-mvt1-vsco2ce-sfizz-v001`.

## Result and boundary

This package is the next strictly comparable rendering of Beethoven, Symphony No. 5 in C minor, Op. 67, movement I, bars 131–148. It uses the same source ticks (`99840..113664`), tempo (192 BPM), music duration (11.25 s), release tail (3.00 s), total duration (14.25 s), featured Violin I line and 41 featured note-on events as the accepted MS Basic technical control.

The candidate replaces the control's general-purpose SoundFont playback with real CC0 VSCO2 Community Edition samples rendered by the official portable `sfizz_render` command-line tool. Eight active parts are retained: clarinet, bassoon, horn, featured solo violin, Violin II section, viola section, cello section and double bass. Notes up to 0.3125 seconds use the library's real staccato/spiccato samples; longer notes use sustain/vibrato samples. A fixed CC11 phrase curve, documented velocity scaling, fixed gains and equal-power panning provide a reproducible interpretation.

This is a technically richer orchestral candidate, not a claim that Max has accepted its musical tone or balance. It remains for the existing independent reviewer and then Max to assess by ear. Nothing was integrated into runtime, gameplay, v008, QA or release, and nothing was published.

## Listening files

Package root:

`K:\Agents\R4D\Music-Performance-01\music\rev4\better-orchestra\package\music-rev4-beethoven-op67-mvt1-vsco2ce-sfizz-v001\`

All three deliverables are 44.1 kHz stereo 32-bit IEEE-float WAVs with 628,425 frames and 14.25-second duration.

| Role | File | SHA-256 | Peak | RMS |
| --- | --- | --- | ---: | ---: |
| Full mix | `renders\beethoven-op67-bars131-148-vsco2ce-full.wav` | `d34fab8ac8a5dd9bf9d554bbede0a4eae1a4c58c33c6d0ccef46e1fb90c9d65b` | -3.356 dBFS | -20.788 dBFS |
| Featured Violin I | `renders\beethoven-op67-bars131-148-vsco2ce-featured-solo.wav` | `89f283f8d9a62b3482f76b63415e35b0d9e1c1c478d7b9b16ea4339c8d363b83` | -5.777 dBFS | -27.278 dBFS |
| Accompaniment | `renders\beethoven-op67-bars131-148-vsco2ce-accompaniment.wav` | `e0367588e67661cbf5d8a9267a61272b11a51a09228ab549020969445d247e10` | -4.337 dBFS | -21.861 dBFS |

The MS Basic control full mix is `f1d0705d7e9acab419fa6dce9c24ee53c4346eb2216a7c1ed4a28fa0c384ef90`, also 14.25 seconds, with peak -5.839 dBFS and RMS -20.788 dBFS. The candidate full mix was scaled once by a fixed gain to match the control's full-band stereo RMS exactly; this is a deterministic engineering comparison, not an ITU-R BS.1770/LUFS measurement. The candidate retains 3.356 dB of sample-peak headroom. No limiter, compressor, normalisation effect, oscillator, synthetic reverb or technical placeholder was used.

## Technical evidence

- `render-plan.json` — SHA-256 `aeef5aacb38660ac06da10c9a450427c94e7f2f934097ee2abd155a6739a5ee2`; exact event, articulation, MIDI, gain, pan and expression project.
- `analysis\render-analysis.json` — SHA-256 `31007f68d0221af1823cf0b98dff261585ba2eaa210638ee1d15e983e38a256e`; output, raw-render, SFZ, log and renderer hashes plus measured validation.
- 15 separate SFZ render jobs cover 154 source note-ons across eight parts.
- Featured-line validation finds signal in 41/41 expected onset windows; the quietest 40–100 ms onset window is -32.274 dBFS RMS.
- The written full mix equals the written featured plus accompaniment stems to float-rounding residual: peak `5.4016709327697754e-08`, RMS `3.281408056407305e-09`.
- The source pitch and timing events are unchanged. Only articulation selection, velocity scaling, CC11, gain and pan are authored for this comparison.

## Supported no-install route

The renderer is the official sfizz 1.2.3 Windows release asset. It was downloaded and extracted directly to K:; it was not installed or registered. The process-local `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `TEMP` and `TMP` variables were all redirected beneath:

`K:\Agents\R4D\Music-Performance-01\music\rev4\better-orchestra\profile\`

Scoped post-run checks found no MuseScore or sfizz application directories in the checked C: profile locations. MuseScore Portable was not launched again. The sfizz release executable is not Authenticode-signed, so its trust anchor is the official GitHub release URL plus the pinned SHA-256 recorded in [RIGHTS.md](RIGHTS.md) and `manifest.json`.

BBCSO Discover and Muse Sounds were not used. Their official installation paths conflict with this run's no-account/no-install boundary: BBCSO Discover requires the Spitfire Audio App and login, while Muse Sounds on Windows are installed through Muse Hub. Exact official documentation URLs are retained in [RIGHTS.md](RIGHTS.md).

## Reproduction

The commands below write only to the K: package/profile paths shown. They do not launch MuseScore.

```powershell
$repo = 'E:\R4D\music-performance-01'
$root = 'K:\Agents\R4D\Music-Performance-01\music\rev4\better-orchestra'
$package = "$root\package\music-rev4-beethoven-op67-mvt1-vsco2ce-sfizz-v001"

python "$repo\experiments\music-performance\MUSIC-PERFORMANCE-01\music\rev4\better-orchestra\build_vsco2ce_slice.py" `
  'K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\analysis\source-midi-analysis.json' `
  $package

python "$repo\experiments\music-performance\MUSIC-PERFORMANCE-01\music\rev4\better-orchestra\render_vsco2ce_package.py" `
  "$package\render-plan.json" `
  "$root\toolchain\sfizz-1.2.3\portable\bin\Release\sfizz_render.exe" `
  "$root\sources\vsco2ce-1.1.0\repo" `
  $package `
  "$root\profile" `
  'K:\Agents\R4D\Music-Performance-01\music\rev4\beethoven-op67-mvt1-mutopia-941\production\v001\renders\ms-basic\beethoven-op67-mvt1-bars131-148-full-ms-basic.wav'
```

The VSCO2 source checkout must be exact tag `1.1.0`, commit `28092772094b2d9f1148d84cea97f4545b8c687d`. The sparse checkout used here contains the 16 selected SFZ definitions and their 628 referenced WAV sample files (555,271,630 bytes). `render-plan.json` and `render-analysis.json` are the exhaustive machine-readable project and child-artifact indexes.

## Honest limitations

- VSCO2 CE is a compact CC0 community library, not BBCSO Discover, Muse Sounds or a commercial scoring-stage library.
- The source's Violin I orchestral line is deliberately rendered with the VSCO solo-violin patches as the featured comparison line; this is an authored timbral choice, not a historical claim about Beethoven's instrumentation.
- No convolution or synthetic room was added, so the candidate is comparatively dry. This keeps timbre/articulation changes separable from reverb and loudness.
- Full-band RMS matching is reproducible but is not a substitute for perceived-loudness listening judgement.
- The sfizz repository is now archived upstream; the pinned official 1.2.3 release remains locally reproducible but should not be treated as an actively maintained production dependency without a later engineering decision.
