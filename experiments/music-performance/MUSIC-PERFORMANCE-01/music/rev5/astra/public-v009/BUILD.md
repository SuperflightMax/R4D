# Build recipe

The v008 release pipeline permits `.mp3` and rejects WAV/OGG. This recipe uses the already available libsndfile/libmp3lame encoder: MPEG Layer III, constant nominal 192 kb/s, stereo 44.1 kHz. It applies no gain, normalization, limiter, resampling, channel conversion, or tail trimming.

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev5/astra/public-v009/build_public_v009.py `
  <verified-private-full-six-root> `
  <private-v009-audio-staging-root> `
  --expected-input-sha256 <exact-private-collection-sha256>
```

The generated collection contains only `.mp3` and `.json`. `PUBLIC-ASSET-ALLOWLIST.json` is the release identity; a publisher copies that manifest plus exactly its listed files. The script rejects private paths, WAV/FLAC/ZIP/SF2 names, source-lock references, unlisted extensions, duration changes, large attack/tail shifts, excessive level drift, decoding failure, and lossy recombination outside `manifest-recipe.json` tolerances.

After an actual Chromium `AudioContext.decodeAudioData` sweep of every staged MP3, bind the observed result into the public collection identity:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev5/astra/public-v009/record_browser_validation.py `
  <built-v009-collection-root> `
  --engine "Chromium AudioContext.decodeAudioData" `
  --expected <staged-mp3-count> --decoded <decoded-count> --errors 0 `
  --source-encoding-sample-rate 44100 --audio-context-sample-rate <actual-context-rate> `
  --channels 2 --max-duration-delta-ms <observed-maximum> `
  --total-decoded-seconds <observed-total>
```

The recorder verifies the pre-existing allowlist before changing it, refuses a failed/incomplete decode sweep, and then refreshes the hashes for `validation.json`, `catalog.json`, and the final allowlist. An AudioContext rate different from 44.1 kHz is expected hardware-rate resampling and is recorded separately from the source encoding rate.

`PUBLIC-HANDOFF.json` records the exact completed staging identities and measured results without a private filesystem path or private input identity. It is descriptive metadata, not a file to copy into the Review webroot; the generated allowlist remains the sole copy authority.
