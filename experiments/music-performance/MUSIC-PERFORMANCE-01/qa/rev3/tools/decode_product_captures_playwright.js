async (page) => {
  const candidate = "089fbda617b62453b50b8a1ba4561bafc30b6800";
  const evidence = `E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/${candidate}`;
  const files = [
    "rev3-hands-off-accompaniment.webm",
    "rev3-hands-off-soloDry.webm",
    "rev3-trusted-tap-pause-mix.webm",
    "rev3-trusted-tap-pause-soloDry.webm",
    "rev3-preview-accompaniment.webm",
  ];
  await page.goto("http://127.0.0.1:8877/runtime/");
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "qa-local-audio-input";
    input.hidden = true;
    document.body.append(input);
  });
  const rows = [];
  for (const filename of files) {
    await page.locator("#qa-local-audio-input").setInputFiles(`${evidence}/${filename}`);
    const decoded = await page.evaluate(async () => {
      const file = document.querySelector("#qa-local-audio-input").files[0];
      const bytes = await file.arrayBuffer();
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0;
      let sumSquares = 0;
      let samples = 0;
      let nonzeroSamples = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        const values = buffer.getChannelData(channel);
        for (const value of values) {
          const absolute = Math.abs(value);
          peak = Math.max(peak, absolute);
          sumSquares += value * value;
          samples += 1;
          if (absolute > 1e-7) nonzeroSamples += 1;
        }
      }
      await context.close();
      const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map((value) => value.toString(16).padStart(2, "0")).join("");
      return {
        bytes: file.size,
        sha256: hash,
        duration_s: buffer.duration,
        sample_rate_hz: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        frames: buffer.length,
        peak,
        rms: Math.sqrt(sumSquares / Math.max(1, samples)),
        nonzero_samples: nonzeroSamples,
        sample_count: samples,
      };
    });
    rows.push({ filename, ...decoded });
  }
  const result = {
    schema: "r4d.music-performance.rev3.capture-pcm-analysis.v1",
    candidate_commit: candidate,
    decoder: "Chromium AudioContext.decodeAudioData from captured WebM/Opus",
    rows,
  };
  const downloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    anchor.download = "product-capture-pcm-analysis.json";
    anchor.click();
  }, result);
  const download = await downloadPromise;
  await download.saveAs(`${evidence}/product-capture-pcm-analysis.json`);
  return rows;
}
