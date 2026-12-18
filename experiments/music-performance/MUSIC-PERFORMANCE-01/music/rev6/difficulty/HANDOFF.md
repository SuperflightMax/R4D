# Rev6 difficulty music handoff

Authoritative collection: `music-rev6-nine-level-difficulty-v003`.

The builder verified both exact Astra ZIPs, the private full-six aggregate and the public-v009 allowlist before producing any output. It keeps the existing arrangements, tempo maps, player roles and v009 coarse assets. Only multi-attack Astra phrases receive new PCM24 subdivisions; Mountain King, Rondo and Wellerman continue to use their existing event-scheduled real sampled instruments.

## Risk result

- Shchedryk around 0:09 has four playable moments at 9.008889, 9.564444, 9.842222 and 10.120000 seconds. Same-pitch/octave Steel/Keys/Bells doubling remains one action.
- Jingle Swing has exactly 24 coarse windows whose first authored attack is at least 100 ms late; the measured offsets are 362.5–587.5 ms. Gameplay timing must use the attack, not the two-beat window start.
- Polka's first coarse window starts at beat 6, while the first authored attack is beat 7.5: 810.811 ms later in the author tempo map.
- Mozart Orchestra preserves the Oboe→Clarinet handoff as separate playable moments at 7.744949→8.236753 seconds.

The 44 pair candidates exist only where one authored instant contains different pitch classes. Each side has its own non-silent WAV, does not contain the other side's event identity, and sums back to its source moment within `5.35e-8` peak residual. A missing side is silent. This is technical separation evidence, not a listening or phone PASS.

## Build

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev6/difficulty/build_difficulty_handoff.py `
  K:\Agents\R4D\Music-Performance-01\music\sources\Astra-2026-12-18 `
  K:\Agents\R4D\Music-Performance-01\music\rev5\astra\source-locks `
  K:\Agents\R4D\Music-Performance-01\music\rev5\astra\full-six-v001 `
  K:\Agents\R4D\Music-Performance-01\Review\v009\audio\r4d-music-astra-v009-audio-01 `
  experiments\music-performance\MUSIC-PERFORMANCE-01\music\rev2 `
  K:\Agents\R4D\Music-Performance-01\music\rev6-difficulty
```

The exact output IDs are versioned. The current builder intentionally refuses to overwrite an existing calibration or risk directory.

## Validate

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev6/difficulty/validate_difficulty_handoff.py `
  K:\Agents\R4D\Music-Performance-01\music\rev6-difficulty\calibration-v003\collection.json `
  K:\Agents\R4D\Music-Performance-01\music\rev6-difficulty\risk-slice-v003\risk-slice.json `
  --output K:\Agents\R4D\Music-Performance-01\music\rev6-difficulty\calibration-v003\validation.json
```

Validation decodes and hashes every emitted WAV, requires ten strictly increasing frequency counts and ten tempo/coordinator profiles per level, rejects fake/overlapping pair pitch classes, and rechecks the four named risk assertions. Exact identities and measured results are in `HANDOFF.json`.

## Limits

- STFT subdivisions partition the exact rev5 player-role derivative; they are not recovered premaster stems. Reconstruction is verified, perceptual isolation is not claimed.
- The old three authored solo lines are monophonic. Their coordination scale must use real repeats and lane transfers rather than invented pairs.
- Hold records are eligibility only except for the explicit rev2 holds. Product/runtime chooses visible special holds; ordinary long notes remain ordinary taps.
- No physical phone performance, latency, comfort, attainability or musical-taste PASS is claimed.
