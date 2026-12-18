# Rev5 observable QA contract

The checker consumes facts exported by an exact future candidate. Product may choose its implementation, file layout and runtime IDs. Technical QA requires the following observable identities and outcomes.

## 1. Identity, inventory, rights and webroot

- Exactly nine selectable level IDs: six unique Astra runtime IDs mapped one-to-one to the six canonical keys in `fixtures/level-expectations.json`, plus the three exact frozen v008 control IDs.
- First open with no saved selection resolves to `shchedryk-industrial`; A→B→A and reload restore per-level values while common ergonomics remain global.
- Every source, build input, rendered browser asset and reference has SHA-256, bytes, provenance and a rights decision. Scope is one of `private-source`, `build-only` or `review-browser`.
- A `review-browser` resource must explicitly allow browser Review delivery. Private archives, FLAC/MIDI/project files, soundfonts, closed samples, amp/cabinet models and private links must be excluded from the webroot.
- Public allowlist is exact: no undeclared files, source/QA/render output, local paths, localhost/private references or forbidden source extensions.

## 2. Full musical levels and time model

For each of the six canonical keys the contract exports the exact reference duration, playable start, musical end marker and repeat-ready state. Approximate durations in the card are routing hints only; actual source/reference duration is authoritative. Candidate evidence must reach the real ending, not merely exceed a numeric threshold.

The authorial tempo map is identified and ordered. User scale points preserve pitch and multiply the entire map rather than replacing it with one BPM. Evidence covers the start, every tempo transition and the ending. Pauses, rhythm offsets, swing and internal accelerando remain represented.

## 3. Player role and audible causality

- Every player-role source attack belongs to exactly one required gameplay group. Group offsets are ordered and relative to the trusted tap; no catch-up, quantisation or delayed ideal-beat start.
- Backing explicitly excludes the player-role ownership. Miss and hands-off evidence has player-role PCM at silence threshold while backing PCM and transport continue.
- Instrumental/octave doubles that belong to the player are either inside the same gesture or absent from backing; they cannot hide a miss.
- Each level records a same-browser-clock pointerdown→source-start measurement and captured PCM onset with uncertainty. A log-only `play` event is insufficient. The value is descriptive, not a universal latency limit and not physical DAC proof.
- Early and late taps retain their signed offsets, trigger the selected current group and never service an old miss.

## 4. Input, pause and transport

Evidence covers short, explicit hold, independent two-pointer double, pointer cancel/leave, keyboard 1–4 without repeat, empty tap, miss and hands-off. One contact does not release the other; a normal musical duration does not occupy the hand.

Pult creates intentional pause: logical/music/deadline/tile positions freeze; preview uses an isolated transport; Continue preserves position without repeated attack, backlog, new miss, stuck contact or voice. Pause is exercised inside a motive, explicit hold and near a tempo transition. System background/foreground is distinct and is recorded separately.

After Start preparation and the recorded gameplay baseline, tap/contact/miss/empty/hold/release/Pult/Continue/stop/restart emit zero request events of any scheme and zero fetch/decode operations. A bounded internal pre-transport blob event may be reported separately when applicable.

## 5. Layout and persistence

Each new level exports source attacks, actions, hands, lanes, groups, holds, authorial simplification IDs and achieved facts. Assertions require:

- deterministic identity for identical source/settings/version/seed;
- materially different actions for materially different supported settings;
- one source attack owned exactly once, with order and internal offsets preserved;
- at most one simultaneous action per hand; a hold reserves its hand until release;
- repeat/transfer intervals measured from attack or hold release using local tempo-map time;
- explicit conflicts, pending settings and last-valid identity rather than silent relaxation;
- snapshot identity/version/seed and rejection of tampered/incompatible imports;
- independent BPM, visual warning and hit-line geometry.

Numbers describe the chart. They do not certify human two-thumb comfort.

## 6. Manual-step equivalence

The same recorded operator input is replayed through realtime and manual-step clocks. Coverage includes exact, early, late, miss, empty tap, double, two held contacts, hold across frame/Δt/next-event steps, event/tempo boundary, pause, reset and replay.

The normalised logical result sequence and identity must match in both modes. Step commands advance clocks and deadlines but never generate a tap or release. Manual-step may suppress accelerated acoustic playback; it does not prove realtime audio, hardware latency or human playability.

## 7. Aligned preview and old regression

For each new level the same phrase boundary is exported for reference, player role, backing and together. Start/end alignment, tempo-map position and phrase identity match; reference automation is clearly labelled and cannot leak into gameplay.

Proportionate regression keeps the three exact v008 control IDs/layout identities, current sound, package settings, Pult/Continue, preload/no-store behaviour and old public v008 identity. This is regression, not renewed product acceptance of the old three.

## 8. Future browser and public gates

Candidate QA needs headed trusted input at 390×844 and 320×700 at minimum, plus a small Android-like height. Evidence includes screenshots, trace, Web Audio graph/capture and full-level ending checks. Public QA later uses a fresh cache-busted HTTPS context, verifies manifest SHA/bytes/MIME/tree, nine IDs/default/restore, all six endings and the same zero-post-input-work contract. Local PASS never transfers automatically to public bytes.
