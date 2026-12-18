# Astra rev5 rights and provenance boundary

## Private production inputs

The exact card/handoff at `d482da3d2231d2e5290461fda63c54274d04535f` authorizes this team to work from the two supplied private Astra archives. The archives and their closed assets remain on `K:` and are not committed or published.

Neither ZIP contains a standalone `LICENSE`/`COPYING` file, and neither ZIP states a separate distribution license for the exact six arrangements/masters. Therefore this package records internal production provenance but does not assert that the private masters or derivatives are cleared for public browser/Review distribution. That requires an explicit archive-level rights record from the owner before delivery.

The exact status on every full package and on the collection manifest is `BLOCKED_PENDING_WRITTEN_PERMISSION`. The six PCM24 full/player/backing sets and phrase assets stay private under `K:\Agents\R4D\Music-Performance-01\music\rev5\astra\full-six-v001\`. No audio byte from that tree is committed to public Git.

## External components named by the sessions

These are primary, pinned license records for dependencies named by the project. Their actual samples/banks are not bundled in the two source archives and are not used by the Shchedryk risk render.

| Component | Exact ref | License record | Declared license |
| --- | --- | --- | --- |
| tonejs-instruments samples | `622c2f1c32c8cfce4158ddc3eb26e518ddef37e5` | <https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/622c2f1c32c8cfce4158ddc3eb26e518ddef37e5/LICENSE.md> | CC BY 3.0 (samples; attribution required) |
| Hydrogen GMRockKit | `3c7f44560c6157280afddf630fe74757c9616890` | <https://raw.githubusercontent.com/hydrogen-music/hydrogen/3c7f44560c6157280afddf630fe74757c9616890/data/drumkits/GMRockKit/drumkit.xml> | GPL-3.0-or-later as declared by the exact kit metadata |
| GuitarML ToneLibrary | `d32a73f59501713923a6e28cca3343db3470a9b8` | <https://raw.githubusercontent.com/GuitarML/ToneLibrary/d32a73f59501713923a6e28cca3343db3470a9b8/LICENSE> | GPL-3.0 |
| GuitarML Proteus | `f86335b8bd032f0d75582e40fe85ef559307d4f8` | <https://raw.githubusercontent.com/GuitarML/Proteus/f86335b8bd032f0d75582e40fe85ef559307d4f8/LICENSE.txt> | GPL-3.0 |
| GuitarML NeuralPi | `8cf91089f2e58f30ebfd15a094307e8e736e5077` | <https://raw.githubusercontent.com/GuitarML/NeuralPi/8cf91089f2e58f30ebfd15a094307e8e736e5077/LICENSE.txt> | GPL-3.0 |
| TimGM6mb.sf2 | locked SHA-256 `c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854` | <https://musescore.org/en/handbook/2/soundfonts-and-sfz-files> | GPL-2.0 |

Before any dependency-backed browser package is distributed, its exact delivered resources, source obligations, license texts, notices, and CC BY attribution must be assembled and reviewed. A license on a tool or component does not establish rights to the supplied arrangement/master.

## Shchedryk risk-gate provenance

`music-rev5-astra-shchedryk-industrial-risk-v001` uses only:

- locked private `Shchedryk-Industrial.flac`, SHA-256 `f0585f5efb6262f4e1926da5474952c13e360a162444035d9ff55908c280be17`;
- locked authored `panzer.json`, SHA-256 `3a300448c7fccb63b0dc51dc7d91e41f5eabf2ebd20570d590d93f881bc1cdb4`;
- locked aligned rhythm-guitar stem, SHA-256 `7c86609f1df9f6190b031f9dba8b7f1c25267b276148bd7ec1c12cf945381af7`;
- local deterministic NumPy/SoundFile processing described in `build_shchedryk_risk_gate.py`.

It does not fetch or render tonejs-instruments, GMRockKit, GuitarML models, TimGM, vocals, or third-party recordings. It remains an internal technical artifact until the private arrangement/master distribution right is explicitly recorded.

The same provenance boundary applies to `music-rev5-astra-full-six-v001`: all six derivatives are computed only from the locked private masters, authored score JSON, and—in Shchedryk only—the locked aligned rhythm-guitar stem. The external component inventory is retained for a future exact rebuild/notices review, but those resources are not inputs to these complementary derivatives.
