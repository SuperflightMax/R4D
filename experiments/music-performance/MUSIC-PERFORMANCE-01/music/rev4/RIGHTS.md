# Rights and provenance — rev4 Beethoven/MS Basic slice

## Musical source

Exact source page: <https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=941>

Mutopia identifies the piece as Beethoven's Symphony No. 5, Op. 67, movement I, for orchestra; source Breitkopf & Härtel (1862–1865); Music ID `Mutopia-2017/11/05-941`; typeset in LilyPond 2.16.2 by Stelios Samelis and adapted by Johannes Heinecke. The exact contribution is marked `Public Domain`.

Mutopia's legal page states that its Public Domain contributor dedication permits copying, modification, distribution, recording and performance: <https://www.mutopiaproject.org/legal.html>.

Local evidence copies and exact hashes remain listed in `manifest.json` under the package root `source\` directory.

The bounded render builder does not add a third-party arrangement. It selects an unchanged orchestral source window, re-times it to zero, corrects two erroneous embedded GM program labels, and applies documented velocity balance. The complete event data is retained in `production\v001\midi\slice-events.json`.

## Renderer and bundled SoundFont

Official MuseScore Studio download page: <https://musescore.org/en/download>

The exact official portable installer used was:

- URL: <https://cdn.jsdelivr.net/musescore/v4.7.8/MuseScore-Studio-4.7.8.261202124-x86_64.paf.exe>
- version: 4.7.8 (build 261202124)
- bytes: 120,264,376
- SHA-256: `1dde31d45c4cd4322cc51314260dbcfb8399f5ec0a33d02b517b1d54b519515b`

MuseScore Studio is GPLv3 software; upstream license: <https://github.com/musescore/MuseScore/blob/main/LICENSE.txt>.

Offline rendering used only the bundled `MS Basic.sf3`:

- bytes: 51,278,610
- SHA-256: `5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c`
- local license: `K:\Agents\R4D\Music-Performance-01\music\rev4\toolchain\musescore-portable-4.7.8\MuseScorePortable\App\MuseScore\sound\MS Basic_License.md`
- license-file SHA-256: `5ad8d737e13c7f01f5b9674872a82a92b4ba253603e8ed14b9db12293550b4b9`
- license: MIT, with the retained FluidR3/FluidR3Mono, S. Christian Collins, Ethan Winer and Michael Schorsch notices contained in that file.

The SoundFont itself is not copied into Git. Its license evidence and exact hash are recorded so any later distribution decision can retain the required notices. The rendered audio is produced from Public Domain notes using this permitted bundled instrument set.

## Exclusions

No Muse Sounds payload, MuseHub, account, activation, paid asset, modern third-party recording, modern third-party arrangement, vocal, lyric or newly negotiated license was used. No Review or production publication was made.
