async (page) => {
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/evidence/1dd0681a3ce406f97a57c838b6e34da85917ffc2";
  const packages = ["mountain", "rondo", "wellerman"];
  const variants = [
    "min-violin-natural-dry",
    "default-violin-natural-dry",
    "max-violin-natural-dry",
    "violin-articulated-spatial",
    "harmonica-natural-dry",
    "harmonica-articulated-spatial",
  ];
  const files = [];
  for (const packageName of packages) {
    for (const variant of variants) {
      const label = `${packageName}-${variant}`;
      files.push(`${label}-mix.webm`, `${label}-soloDry.webm`);
      if ((packageName === "mountain" && variant === "min-violin-natural-dry") || variant.includes("spatial")) {
        files.push(`${label}-accompaniment.webm`, `${label}-wet.webm`);
      }
    }
  }
  for (const label of ["product-mountain-slow-72", "product-rondo-default-108", "product-wellerman-fast-120"]) {
    files.push(`${label}-mix.webm`, `${label}-soloDry.webm`, `${label}-wet.webm`);
  }
  await page.evaluate(() => {
    let input = document.querySelector("#qa-local-audio-input");
    if (!input) {
      input = document.createElement("input");
      input.type = "file";
      input.id = "qa-local-audio-input";
      input.hidden = true;
      document.body.append(input);
    }
  });
  const rows = [];
  for (const filename of files) {
    await page.locator("#qa-local-audio-input").setInputFiles(`${evidence}/${filename}`);
    const decoded = await page.evaluate(async () => {
      const file = document.querySelector("#qa-local-audio-input").files[0];
      const bytes = await file.arrayBuffer();
      const context = window.__MPQACapture.context;
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0;
      let sumSquares = 0;
      let sampleCount = 0;
      let nonzeroSamples = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        const samples = buffer.getChannelData(channel);
        for (let index = 0; index < samples.length; index += 1) {
          const absolute = Math.abs(samples[index]);
          if (absolute > peak) peak = absolute;
          if (absolute > 1e-7) nonzeroSamples += 1;
          sumSquares += samples[index] * samples[index];
          sampleCount += 1;
        }
      }
      return {
        bytes: file.size,
        duration_s: buffer.duration,
        sample_rate_hz: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        frames: buffer.length,
        peak,
        rms: Math.sqrt(sumSquares / Math.max(1, sampleCount)),
        nonzero_samples: nonzeroSamples,
        sample_count: sampleCount,
      };
    });
    rows.push({ filename, ...decoded });
  }
  const result = {
    schema: "music-performance.rev2.browser-capture-pcm-analysis.v1",
    candidate_commit: "1dd0681a3ce406f97a57c838b6e34da85917ffc2",
    decoder: "Chromium AudioContext.decodeAudioData from captured WebM/Opus",
    rows,
  };
  const downloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "browser-capture-pcm-analysis.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, result);
  const download = await downloadPromise;
  await download.saveAs(`${evidence}/browser-capture-pcm-analysis.json`);
  return {
    files: rows.length,
    nonzero: rows.filter((row) => row.nonzero_samples > 0).length,
    mix_and_solo_nonzero: rows.filter((row) => /-(mix|soloDry)\.webm$/.test(row.filename) && row.nonzero_samples > 0).length,
    mix_and_solo_total: rows.filter((row) => /-(mix|soloDry)\.webm$/.test(row.filename)).length,
    silent_files: rows.filter((row) => row.nonzero_samples === 0).map((row) => row.filename),
  };
}
