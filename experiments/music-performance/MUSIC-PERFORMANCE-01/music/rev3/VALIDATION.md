# Validation contract

The comparison uses one 48-beat phrase at 96 BPM. Full references are matched
to the unscaled v002 control using a documented BS.1770-style integrated
loudness measurement and one static gain per candidate. No limiter,
compressor, waveshaper or loudness-dependent processing is used.

Candidate A keeps pitch independent of BPM by scheduling every sampled event:
`2 ** ((targetMidi - rootMidi) / 12)` contains no tempo term. Validation points
are 84/96/108 BPM with an identical pitch plan.

Candidate B uses 4096-frame Hann grains, a 1024-frame synthesis hop, a bounded
correlation search and an expected analysis hop scaled by `BPM / 96` inside an
AudioWorklet. It therefore does not pitch-shift the whole accompaniment and
does not re-render the entire file when the slider changes. It is not a
mastering-grade phase vocoder: attacks can still soften or flutter at 84/108
BPM. Max must decide whether that trade-off is acceptable by ear.

Pause/resume is checked in a real browser: A suspends/resumes the Web Audio
clock; B stops advancing its worklet output frame and resumes from the stored
frame. B's accompaniment node never receives solo assets or solo events;
responsive solo is instantiated only after explicit tap input.

The generated `validation/validation-report.json` is the exact machine-readable
record for hashes, durations, LUFS/sample peaks, clipping counts, pitch probe,
tempo points, browser evidence and the no-hidden-solo audit.
