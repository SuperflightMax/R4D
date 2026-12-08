# Mountain King three-variant factual comparison

Purpose: prepare technical facts for Max to hear **current v002 + variant A + variant B**. Technical QA checks identity, comparability, rights and feasibility; Max decides musical quality and enjoyment.

## Shared comparison boundary

- [ ] Same completed 12-bar Mountain King slice and the same clearly stated BPM.
- [ ] Current reference is the actual v002 browser implementation, candidate `1dd0681a3ce406f97a57c838b6e34da85917ffc2`, runtime tree `ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27`, not a substituted offline mix.
- [ ] Each variant provides three separately hashable outputs: full reference performance, accompaniment without solo, and solo only.
- [ ] Mobile HTTPS links open without local-machine/private references and report size, SHA-256 and MIME.
- [ ] Phrase boundaries, count-in/tail policy and channel format are stated.
- [ ] Perceived loudness is made comparable using one declared method and values (for example integrated LUFS over the same phrase plus true/sample peak). Do not normalize one file destructively without retaining its source hash.
- [ ] Sources, license/rights, authoring/render recipe and any third-party samples are recorded. Nothing unlicensed is published.
- [ ] No variant is called better from metrics alone; no listener preference is fabricated.

## Evidence table to fill

| Field | Current exact v002 | Variant A | Variant B |
| --- | --- | --- | --- |
| candidate/package identity | pending exact export | pending | pending |
| phrase/BPM | 12 bars / pending measured value | same required | same required |
| full link / SHA / bytes / MIME | pending | pending | pending |
| accompaniment link / SHA / bytes / MIME | pending | pending | pending |
| solo link / SHA / bytes / MIME | pending | pending | pending |
| loudness method/value | pending | pending | pending |
| sample/true peak | pending | pending | pending |
| rights/source record | existing v002 package, exact receipt pending | pending | pending |
| mobile load result | pending | pending | pending |
| known technical limits | control quality not accepted | pending | pending |

## Variant A — event performance with improved instruments/arrangement

- [ ] The heard example has a credible path to the same browser event voices/articulations used by gameplay; it is not only a studio render.
- [ ] Arrangement, samples, articulations, dynamics, phrasing, bass/harmony and balance changes are itemized factually.
- [ ] Separate solo remains responsive to real taps; missed groups remain silent and accompaniment contains no hidden solo.
- [ ] Manual BPM is tested at several points without pitch shift, catch-up or re-rendering the whole phrase.
- [ ] Intentional pause/Continue feasibility is demonstrated during accompaniment and a tap-relative motif.
- [ ] Ordinary tap may use sustained/legato articulation without becoming a hold; tap release does not cut musical duration.

## Variant B — prepared accompaniment plus responsive separate solo

- [ ] Accompaniment stem is demonstrably solo-free; `containsSolo:false` alone is not acoustic proof.
- [ ] Separate solo path uses representative browser voices/articulations and produces nonzero PCM from trusted tap.
- [ ] BPM A/B feasibility is demonstrated without playback-rate pitch shift or long full re-render on each adjustment.
- [ ] Pause/Continue preserves position without duplicate attack, tail discontinuity masquerading as a new note or hidden progression.
- [ ] Solo/accompaniment/full mix have aligned phrase boundaries and a documented latency/scheduling relationship.
- [ ] Limitations of time-stretching, supported BPM range and mobile cost are stated rather than silently removed.

## Max handoff

- [ ] Present simple mobile links in a neutral order or randomized order if Product chooses; retain identities outside the listening labels.
- [ ] State that technical comparability passed/failed separately from music preference.
- [ ] Record Max's actual choice, rejection or request for another direction. No agent majority vote substitutes for it.
- [ ] Do not extrapolate one successful Mountain slice to Rondo and Wellerman; after a Max choice, each remaining song needs its own browser-audio verification.
