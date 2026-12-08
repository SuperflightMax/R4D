# Rights and provenance — rev4 VSCO2 CE / sfizz candidate

## Musical work and exact notation/event source

- Work: Ludwig van Beethoven, Symphony No. 5 in C minor, Op. 67, movement I.
- Exact source: Mutopia ID `Mutopia-2017/11/05-941`.
- Source page: <https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=941>
- Rights: `Public Domain`.
- Mutopia legal terms: <https://www.mutopiaproject.org/legal.html>
- Original multitrack MIDI URL: <https://www.mutopiaproject.org/ftp/BeethovenLv/O67/Symphony5_1/Symphony5_1.mid>
- Original MIDI SHA-256: `0ce1bca911ba8e6234fd2e474a9b6da4c968c5cfe85b0cccfe7e56505df52046`.
- Pinned local event analysis SHA-256: `6a6ad3a87aba0cd8813c66a5de7451883bc89cfaa9d6186aaf0293aac4ed0473`.

The comparison does not introduce a third-party modern arrangement or recording. It reuses the exact bounded orchestral events already established by the MS Basic control, assigning those events to documented sample instruments and authored playback parameters.

## VSCO2 Community Edition samples and SFZ instruments

- Official product page: <https://versilian-studios.com/vsco-community/>
- Official source repository: <https://github.com/sgossner/VSCO-2-CE>
- Exact release: <https://github.com/sgossner/VSCO-2-CE/releases/tag/1.1.0>
- Exact tag/checkout commit: `28092772094b2d9f1148d84cea97f4545b8c687d`.
- License: `CC0-1.0`.
- Local license: `K:\Agents\R4D\Music-Performance-01\music\rev4\better-orchestra\sources\vsco2ce-1.1.0\repo\LICENSE`.
- License-file SHA-256: `4d2eef679d5faf924534bcc132646322e9a852ce50ae5616694e0b95f7b8275d`.

The official Versilian page explicitly identifies the Community Edition samples as CC0. The exact GitHub repository is also marked CC0-1.0 and retains the full CC0 legal text locally. The sparse checkout used for this package is clean at the exact commit above and contains only the needed SFZ/sample subsets. `manifest.json` records every selected SFZ hash; Git commit identity pins the referenced sample files.

The upstream README asks for credit to Versilian Studios/Sam Gossner and Ivy Audio/Simon Dalzell where applicable. Although CC0 makes attribution non-mandatory, retain this courtesy attribution in any later distribution:

> Orchestral samples from VSCO2 Community Edition by Versilian Studios / Sam Gossner and Ivy Audio / Simon Dalzell, dedicated under CC0 1.0.

## sfizz renderer

- Official project: <https://github.com/sfztools/sfizz>
- Official release: <https://github.com/sfztools/sfizz/releases/tag/1.2.3>
- Exact Windows asset URL: <https://github.com/sfztools/sfizz/releases/download/1.2.3/sfizz-1.2.3-win64.zip>
- ZIP SHA-256: `7431cbe9b7f2e71a9ff4b12fbbe82c766dbf75b1eedecca627e7506cb06a9fcc`.
- Extracted `sfizz_render.exe` SHA-256: `655a7a0da623bedbe67687b2d9f6fc7d257406733160e1b3bca13a09d6e496fd`.
- License: `BSD-2-Clause`.
- Local license SHA-256: `21b2105196b4e6a769cebc2534f66852c8efad3e28dbd3bbd1cc3058fba89e7d`.

The official Windows ZIP was extracted to K: and invoked directly. No installer, administrator permission, PATH change, registration, activation or account was used. The binary is not Authenticode-signed; the official release URL and exact hashes above are therefore mandatory provenance evidence.

## Researched but excluded routes

BBC Symphony Orchestra Discover was not downloaded or used. Spitfire's official installation article requires installing the Spitfire Audio App and logging in to find the product:

<https://support.spitfireaudio.com/en/articles/11815297-how-do-i-install-bbc-symphony-orchestra-discover>

Muse Sounds were not downloaded or used. The official MuseScore handbook says that on Windows and macOS they are installed through Muse Hub:

<https://handbook.musescore.org/sound-and-playback/musesounds>

Those routes would require account/login or installation activity forbidden by this exact run. No attempt was made to bypass their supported installation, authorization or license flow.

## Exclusions and distribution boundary

No paid library, purchase, account creation, registration, activation, modern third-party performance, vocal, lyric, negotiated license, MuseScore launch, Muse Hub, Muse Sounds, BBCSO payload, oscillator or synthetic placeholder was used. The package is a local technical comparison only; it has not been integrated into the game or published for Review.
