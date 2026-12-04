async (page) => {
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/evidence/1dd0681a3ce406f97a57c838b6e34da85917ffc2";
  const behaviorFiles = [
    ...["mountain", "rondo", "wellerman"].flatMap((piece) => ["mix", "accompaniment", "soloDry"].map((track) => `behavior-${piece}-hands-off-${track}.webm`)),
    ...["early", "late"].flatMap((timing) => ["mix", "soloDry"].map((track) => `behavior-mountain-${timing}-short-${track}.webm`)),
    ...["mix", "soloDry", "wet"].map((track) => `behavior-mountain-hold-pointercancel-${track}.webm`),
    ...["mix", "soloDry", "wet"].map((track) => `followup-rondo-hold-independent-pointer-${track}.webm`),
    ...["mix", "soloDry"].map((track) => `followup-wellerman-hold-pointerleave-${track}.webm`),
    ...["mix", "soloDry", "wet"].map((track) => `followup-rondo-overlap-headroom-${track}.webm`),
  ];
  const pitchSpecs = [
    { piece: "mountain", midi: 59, rows: [[72, "min"], [96, "default"], [132, "max"]] },
    { piece: "rondo", midi: 71, rows: [[84, "min"], [108, "default"], [132, "max"]] },
    { piece: "wellerman", midi: 64, rows: [[72, "min"], [96, "default"], [120, "max"]] },
  ];
  await page.evaluate(() => {
    let input = document.querySelector("#qa-audio-analysis-input");
    if (!input) {
      input = document.createElement("input");
      input.type = "file";
      input.id = "qa-audio-analysis-input";
      input.hidden = true;
      document.body.append(input);
    }
  });
  async function decode(filename, includeChannels = false) {
    await page.locator("#qa-audio-analysis-input").setInputFiles(`${evidence}/${filename}`);
    return await page.evaluate(async (returnChannels) => {
      const file = document.querySelector("#qa-audio-analysis-input").files[0];
      const bytes = await file.arrayBuffer();
      const buffer = await window.__MPQACapture.context.decodeAudioData(bytes.slice(0));
      const channels = [];
      let peak = 0;
      let squares = 0;
      let count = 0;
      let nonzero = 0;
      let clipped = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        const samples = buffer.getChannelData(channel);
        channels.push(Array.from(samples));
        for (const value of samples) {
          const absolute = Math.abs(value);
          peak = Math.max(peak, absolute);
          squares += value * value;
          count += 1;
          if (absolute > 1e-7) nonzero += 1;
          if (absolute >= 0.999) clipped += 1;
        }
      }
      return {
        metadata: {
          filename: file.name,
          bytes: file.size,
          duration_s: buffer.duration,
          sample_rate_hz: buffer.sampleRate,
          channel_count: buffer.numberOfChannels,
          frame_count: buffer.length,
          peak,
          rms: Math.sqrt(squares / Math.max(1, count)),
          nonzero_samples: nonzero,
          clipped_samples_at_0_999: clipped,
          sample_count: count,
        },
        channels: returnChannels ? channels : null,
      };
    }, includeChannels);
  }
  function estimatePitch(samples, sampleRate, expectedHz) {
    const frame = Math.max(64, Math.floor(sampleRate * 0.01));
    let maximumFrameRms = 0;
    const frameRms = [];
    for (let offset = 0; offset + frame <= samples.length; offset += frame) {
      let sum = 0;
      for (let index = offset; index < offset + frame; index += 1) sum += samples[index] * samples[index];
      const rms = Math.sqrt(sum / frame);
      frameRms.push({ offset, rms });
      maximumFrameRms = Math.max(maximumFrameRms, rms);
    }
    const threshold = Math.max(0.001, maximumFrameRms * 0.08);
    const onset = frameRms.find((row) => row.rms >= threshold)?.offset ?? 0;
    const start = Math.min(samples.length - 1, onset + Math.floor(sampleRate * 0.045));
    const length = Math.min(Math.floor(sampleRate * 0.12), samples.length - start);
    const window = samples.slice(start, start + length);
    const mean = window.reduce((sum, value) => sum + value, 0) / Math.max(1, window.length);
    const centered = window.map((value) => value - mean);
    const minimumLag = Math.max(1, Math.floor(sampleRate / (expectedHz * 1.12)));
    const maximumLag = Math.ceil(sampleRate / (expectedHz * 0.88));
    let best = { lag: null, correlation: -Infinity };
    for (let lag = minimumLag; lag <= maximumLag; lag += 1) {
      let cross = 0;
      let left = 0;
      let right = 0;
      for (let index = 0; index + lag < centered.length; index += 1) {
        const a = centered[index];
        const b = centered[index + lag];
        cross += a * b;
        left += a * a;
        right += b * b;
      }
      const correlation = cross / Math.sqrt(Math.max(1e-20, left * right));
      if (correlation > best.correlation) best = { lag, correlation };
    }
    return {
      expected_hz: expectedHz,
      onset_s: onset / sampleRate,
      estimated_hz: best.lag ? sampleRate / best.lag : null,
      autocorrelation: best.correlation,
      cents_from_expected: best.lag ? 1200 * Math.log2((sampleRate / best.lag) / expectedHz) : null,
    };
  }

  const decodedBehavior = [];
  for (const filename of behaviorFiles) {
    const decoded = await decode(filename, false);
    decodedBehavior.push(decoded.metadata);
  }
  const pitch = [];
  for (const spec of pitchSpecs) {
    const rows = [];
    for (const [bpm, point] of spec.rows) {
      const filename = `${spec.piece}-${point}-violin-natural-dry-soloDry.webm`;
      const decoded = await decode(filename, true);
      const expectedHz = 440 * 2 ** ((spec.midi - 69) / 12);
      const analysis = estimatePitch(decoded.channels[0], decoded.metadata.sample_rate_hz, expectedHz);
      rows.push({ bpm, midi: spec.midi, filename, ...decoded.metadata, ...analysis });
    }
    const reference = rows[0].estimated_hz;
    for (const row of rows) row.cents_from_first_capture = 1200 * Math.log2(row.estimated_hz / reference);
    pitch.push({ piece: spec.piece, rows, max_absolute_cents_from_first_capture: Math.max(...rows.map((row) => Math.abs(row.cents_from_first_capture))) });
  }
  const result = {
    schema: "music-performance.rev2.browser-audio-analysis.v1",
    candidate_commit: "1dd0681a3ce406f97a57c838b6e34da85917ffc2",
    decoder: "Chromium AudioContext.decodeAudioData from browser-captured WebM/Opus",
    behavior_captures: decodedBehavior,
    pitch_across_manual_bpm: pitch,
    limits: {
      pcm_clipping_threshold: 0.999,
      pitch_estimator: "narrow-band autocorrelation near the authored first MIDI; comparative evidence, not a laboratory tuner",
      path: "in-browser graph capture before operating-system mixer, DAC and wired headphones",
    },
  };
  const promise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "browser-audio-analysis.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, result);
  const download = await promise;
  await download.saveAs(`${evidence}/browser-audio-analysis.json`);
  return {
    behavior_files: decodedBehavior.length,
    behavior_nonzero: decodedBehavior.filter((row) => row.nonzero_samples > 0).length,
    silent_behavior_files: decodedBehavior.filter((row) => row.nonzero_samples === 0).map((row) => row.filename),
    max_pcm_peak: Math.max(...decodedBehavior.map((row) => row.peak)),
    clipped_samples: decodedBehavior.reduce((sum, row) => sum + row.clipped_samples_at_0_999, 0),
    pitch: pitch.map((row) => ({ piece: row.piece, max_cents_delta: row.max_absolute_cents_from_first_capture, estimates: row.rows.map((item) => [item.bpm, item.estimated_hz]) })),
  };
}
