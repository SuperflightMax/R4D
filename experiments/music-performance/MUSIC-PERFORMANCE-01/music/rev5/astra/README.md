# MUSIC-PERFORMANCE-01 rev5 Astra — source inventory and first risk gate

Card/handoff receipt: exact commit `d482da3d2231d2e5290461fda63c54274d04535f`.

Status: **first observable complete; six full level packages are not complete**. This handoff inventories the exact private Astra inputs and proves one bounded Shchedryk player-role/backing decomposition over the risky transition. It does not integrate runtime, publish Review, or claim Max's musical approval.

## Locked private inputs

The source archives remain read-only and private. Their URL, ZIP payloads, banks, and closed samples are not copied into Git.

| Archive | Bytes | SHA-256 |
| --- | ---: | --- |
| `Astra-Sessions.zip` | 64,018,937 | `7728011bc57aaf74dbf16b51f8c560017257c2abf0234e7388622879f265822b` |
| `Guitar-Sessions.zip` | 36,102,150 | `4bb117426cab3c827dee428f038085b1d95ec9ab1eb163088bd72d3e5d49477c` |

The generated structural inventory is:

- `K:\Agents\R4D\Music-Performance-01\music\rev5\astra\inventory\source-inventory.json`
- SHA-256: `9664e43372bd731cabe8a62a437e6a34433d374173a9741724074b60371b5871`

No MP3 is present in either archive. The expected assets are the six FLAC masters plus MIDI and authored score JSON:

| Level ID | FLAC seconds / SHA-256 | MIDI SHA-256 | score JSON SHA-256 |
| --- | --- | --- | --- |
| `astra-shchedryk-industrial` | 84.871293 / `f0585f5efb6262f4e1926da5474952c13e360a162444035d9ff55908c280be17` | `41ba83f30768971bf772162c27c1f58bee46db0810b5bb4f80e5d5ea3d399713` | `3a300448c7fccb63b0dc51dc7d91e41f5eabf2ebd20570d590d93f881bc1cdb4` |
| `astra-jingle-western-surf` | 64.351746 / `3a54d67bdfde5c442049cec3923cf8ff3f615b5a2f442944344cebdec10e3e1f` | `9c0d21936b1d17b3247c12bcde122bbd4a50a6b514908e3ce70ffc4046445ea4` | `cb87a7ef76de9ee3616e80ca9b9aa4f1ab3117dc99d83090a7ed5fd9e3d6297b` |
| `astra-mozart-power` | 101.133152 / `dd1694d6459341f980ef24096b6dacf00339371f5159bfe51d0659c0ae1ee5ee` | `9e258a3a4580f6f9b0575b6b37ad5b4ec67209d339367798a4be01db635df8af` | `05ff01ea786a25481de812320d738a01dd4db6831dd9d78394a547b73f72c750` |
| `astra-mozart-orchestra` | 124.428798 / `a35e9a8171937538a868d9a19ed8057060a8a3c15c7a495db293b1ad4a5bdbdd` | `de89658055fb049bd08ae64260bcf36b9b1d9e11c84bf102a252b705c0f248bc` | `81ec2457f0b36ea96c185b4b25db7104374a297c9f24312d9ac3cff5868b531d` |
| `astra-jingle-swing` | 59.825601 / `c3894a62ae116870404837222028d7210efb82f6bdc9bd736dc810793d841eea` | `ee6608ffee34a4ca8c19343d44963a980ca1b8cf83cb53416d3ab2115343b766` | `dc5695351f0c6f1fc14e1cba4194d26e6544bd7ec0d79399149e08901aba3a2b` |
| `astra-dog-polka` | 51.640998 / `4331d45a2f735959dec848ed0453bfcb8055d9f3fffe740dab189abdc7c22ed1` | `4ee747df248a7d0d6f0832d1c61a5fefcbe4d18521665b8ab4210a3511afe997` | `3f8aa8301dfec219b250155cf2927b2b4e96d1dfdafdcad3ac80d62a86c627ce` |

The exact selected files are extracted only into the private, local `source-locks` tree on `K:`. The archive also supplies a time-aligned Shchedryk rhythm-guitar stem, SHA-256 `7c86609f1df9f6190b031f9dba8b7f1c25267b276148bd7ec1c12cf945381af7`.

## Shchedryk risk result

Package ID: `music-rev5-astra-shchedryk-industrial-risk-v001`

Root: `K:\Agents\R4D\Music-Performance-01\music\rev5\astra\risk-gate\shchedryk-industrial-v001\`

The 48.25-second window covers source time `7.5–55.75`. An authored event-guided STFT ownership mask assigns Steel/Keys/Bells material to the player; the backing is the mathematical complement from the same exact master. The provided aligned rhythm-guitar projection is moved from player to backing with equal and opposite samples. It is not copied into both sides and no GM or external sample library is used.

| Output | SHA-256 | Peak / RMS dBFS |
| --- | --- | --- |
| full reference | `235706dbae6c2f7a40aac66fd73904ba98ed79e3c0b594b9aea10d7c1809ac8d` | -1.766 / -17.507 |
| player role | `3509a11ca0cd74da8c885b93d0b334c4eff3d733da795b4e4b64f548e9cdee18` | -5.540 / -22.879 |
| backing | `fbbc4da469581e9a52844e6bb0924c7210ce515a3f129c882cc8c062273f1bc6` | -1.148 / -19.040 |
| `risk-gate.json` | `b42cd81ba5d393300fcd7f924ac49a36c65df856ba2f047e8489a6cf3ad7767b` | n/a |

Measured facts:

- written `full - player - backing` residual: peak `1.1920928955078125e-7`, RMS `1.2085698005870916e-8`;
- authored role events: `161` (`108 / 44 / 9` across the three role phases);
- source events between 34 and 53 seconds: Steel `0`, Keys/Bells `44`, matching the required player-role transfer;
- full/backing/player correlation with the aligned rhythm stem in heavy ranges: `0.600264 / 0.708714 / 0.000000`;
- backing retains `1.0` of the master's linear rhythm-stem projection and player retains `0.0`;
- ten tap-relative motif WAVs preserve the source performance and their internal event timing. Their individual hashes and note events are in `risk-gate.json` and duplicated in `manifest.json`.

This proves complementary construction and the score-level role transition. It does **not** prove perceptual isolation: player can retain coincident accompaniment bleed, because no premaster melodic multitracks are present. Independent listening must decide whether theme removal and responsiveness are good enough before this method is expanded.

## Reproduce and validate

Inventory (read-only ZIP access):

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev5/astra/inventory_astra_sources.py `
  K:\Agents\R4D\Music-Performance-01\music\sources\Astra-2026-12-18 `
  K:\Agents\R4D\Music-Performance-01\music\rev5\astra\source-locks `
  K:\Agents\R4D\Music-Performance-01\music\rev5\astra\inventory\source-inventory.json
```

Risk gate (NumPy + SoundFile; exact locked sources only):

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev5/astra/build_shchedryk_risk_gate.py `
  K:\Agents\R4D\Music-Performance-01\music\rev5\astra\source-locks\guitar\FLAC\Shchedryk-Industrial.flac `
  K:\Agents\R4D\Music-Performance-01\music\rev5\astra\source-locks\guitar\Project\heavy\built\panzer.json `
  K:\Agents\R4D\Music-Performance-01\music\rev5\astra\risk-gate\shchedryk-industrial-v001 `
  --rhythm-guitars K:\Agents\R4D\Music-Performance-01\music\rev5\astra\source-locks\guitar\Guitars\Shchedryk-Industrial-gtrs.flac
```

The original sessions declare Linux, Python 3.12, NumPy, SciPy, FFmpeg/FFprobe, `g++`, `libfluidsynth.so.3`, and a locked `TimGM6mb.sf2`. The current Windows environment does not provide the exact full rebuild toolchain, and the required soundfont is not bundled. This risk gate deliberately avoids both.

## Remaining work in the same rev5 scope

1. Human/independent listening of the Shchedryk full/player/backing triplet, especially around 0:09 and 0:34–0:53.
2. If accepted as technically/perceptually viable, finish the full Shchedryk tempo map, all phrase groups, complete audio resources, controller/pause handoff, and validation.
3. Author the corresponding full score-derived player-role maps and packages for Jingle Western, Mozart Power, Mozart Orchestra, Jingle Swing, and Dog Polka.
4. Package exact notices/attribution and resolve the archive-level arrangement-rights record before any browser or Review distribution.

No runtime, gameplay, pult, QA, design, or release files are changed here.
