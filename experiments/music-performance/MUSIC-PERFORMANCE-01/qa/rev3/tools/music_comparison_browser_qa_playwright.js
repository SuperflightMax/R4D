async (page) => {
  const candidate = "089fbda617b62453b50b8a1ba4561bafc30b6800";
  const evidence = `E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/${candidate}`;
  const url = "http://127.0.0.1:8878/comparison/";
  const result = {
    schema: "r4d.music-performance.rev3.music-comparison-browser-qa.v1",
    package_id: "r4d-music-mountain-king-rev3-comparison-01",
    url,
    control: null,
    static_audio: [],
    candidate_a: [],
    candidate_b: null,
    page_errors: [],
    console_errors: [],
    failed_responses: [],
    limitations: [
      "Technical browser feasibility only; this does not choose a preferred musical result.",
      "Desktop headed Chromium at 390x844 is not a physical phone or wired-headphone path.",
      "Analyser PCM is observed before the OS mixer and DAC.",
    ],
  };
  const requests = [];
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method(), at_ms: Date.now() }));
  page.on("response", (response) => { if (!response.ok()) result.failed_responses.push({ url: response.url(), status: response.status() }); });

  await page.addInitScript(() => {
    window.__musicQa = { starts: [], decodeStarts: 0, fetchStarts: [] };
    const originalFetch = window.fetch.bind(window);
    window.fetch = (...args) => {
      window.__musicQa.fetchStarts.push({ url: String(args[0]?.url ?? args[0]), perf_ms: performance.now() });
      return originalFetch(...args);
    };
    const originalStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function start(when = 0, ...args) {
      window.__musicQa.starts.push({ when, duration_s: this.buffer?.duration ?? null, playback_rate: this.playbackRate.value });
      return originalStart.call(this, when, ...args);
    };
    const OriginalAudioContext = window.AudioContext;
    window.AudioContext = class QaAudioContext extends OriginalAudioContext {
      constructor(...args) {
        super(...args);
        const decode = this.decodeAudioData.bind(this);
        this.decodeAudioData = async (...decodeArgs) => {
          window.__musicQa.decodeStarts += 1;
          return decode(...decodeArgs);
        };
      }
    };
    window.webkitAudioContext = window.AudioContext;
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  await page.locator("#path-select").waitFor();
  await page.screenshot({ path: `${evidence}/music-comparison-390x844.png`, fullPage: true });
  result.control = {
    link: await page.locator('a[href*="/v002/"]').getAttribute("href"),
    heading: await page.locator("h1").textContent(),
    audio_elements: await page.locator("audio").count(),
    horizontal_overflow: await page.evaluate(() => document.body.scrollWidth > document.body.clientWidth),
  };

  const audioSources = await page.locator("audio").evaluateAll((items) => items.map((item) => new URL(item.getAttribute("src"), location.href).href));
  for (const src of audioSources) {
    const facts = await page.evaluate(async (audioUrl) => {
      const response = await fetch(audioUrl);
      const bytes = await response.arrayBuffer();
      const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map((value) => value.toString(16).padStart(2, "0")).join("");
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0;
      let nonzero = 0;
      let sumSquares = 0;
      let samples = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        for (const value of buffer.getChannelData(channel)) {
          const absolute = Math.abs(value);
          peak = Math.max(peak, absolute);
          if (absolute > 1e-7) nonzero += 1;
          sumSquares += value * value;
          samples += 1;
        }
      }
      await context.close();
      return {
        bytes: bytes.byteLength,
        sha256: hash,
        duration_s: buffer.duration,
        sample_rate_hz: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        peak,
        rms: Math.sqrt(sumSquares / Math.max(1, samples)),
        nonzero_samples: nonzero,
      };
    }, src);
    result.static_audio.push({ path: new URL(src).pathname.split("/audio/").at(-1), ...facts });
  }

  async function outputPeak(durationMs = 900) {
    return page.evaluate(async (milliseconds) => {
      const state = window.__rev3TestState;
      const analyser = new AnalyserNode(state.context, { fftSize: 1024 });
      const silent = new GainNode(state.context, { gain: 0 });
      state.output.connect(analyser).connect(silent).connect(state.context.destination);
      const frame = new Float32Array(analyser.fftSize);
      let peak = 0;
      const deadline = performance.now() + milliseconds;
      while (performance.now() < deadline) {
        analyser.getFloatTimeDomainData(frame);
        for (const value of frame) peak = Math.max(peak, Math.abs(value));
        await new Promise((resolve) => setTimeout(resolve, 4));
      }
      state.output.disconnect(analyser);
      analyser.disconnect();
      silent.disconnect();
      return peak;
    }, durationMs);
  }

  for (const bpm of [84, 108]) {
    await page.locator("#path-select").selectOption("a");
    await page.locator("#bpm").fill(String(bpm));
    const startsAt = await page.evaluate(() => window.__musicQa.starts.length);
    await page.locator("#start").click();
    await page.waitForFunction(() => window.__rev3TestState.path === "a" && window.__rev3TestState.sources.size > 0, null, { timeout: 30000 });
    const accompanimentPeak = await outputPeak();
    const tapRequestAt = requests.length;
    const decodeBeforeTap = await page.evaluate(() => window.__musicQa.decodeStarts);
    await page.locator("#tap").click();
    await page.waitForFunction(() => window.__rev3TestState.lastTapPeak > 0, null, { timeout: 5000 });
    await page.waitForTimeout(250);
    const tapPeak = await page.evaluate(() => window.__rev3TestState.lastTapPeak);
    const decodeAfterTap = await page.evaluate(() => window.__musicQa.decodeStarts);
    const scheduled = await page.evaluate((start) => window.__musicQa.starts.slice(start), startsAt);
    const uniqueStarts = [...new Set(scheduled.map((item) => Math.round(item.when * 1000000) / 1000000))].sort((a, b) => a - b);
    await page.locator("#pause").click();
    const contextBefore = await page.evaluate(() => window.__rev3TestState.context.currentTime);
    await page.waitForTimeout(600);
    const contextAfter = await page.evaluate(() => window.__rev3TestState.context.currentTime);
    await page.locator("#resume").click();
    await page.waitForTimeout(150);
    await page.locator("#stop").click();
    result.candidate_a.push({
      bpm,
      accompaniment_peak: accompanimentPeak,
      responsive_solo_peak: tapPeak,
      scheduled_sources: scheduled.length,
      first_unique_intervals_s: uniqueStarts.slice(1, 8).map((value, index) => value - uniqueStarts[index]),
      post_tap_requests: requests.slice(tapRequestAt).map((item) => item.url),
      post_tap_decodes: decodeAfterTap - decodeBeforeTap,
      paused_context_delta_s: contextAfter - contextBefore,
    });
  }

  await page.locator("#path-select").selectOption("b");
  await page.locator("#bpm").fill("84");
  await page.locator("#start").click();
  await page.waitForFunction(() => window.__rev3TestState.path === "b" && window.__rev3TestState.worklet, null, { timeout: 30000 });
  const bPeak = await outputPeak(1200);
  await page.waitForTimeout(250);
  const positionBeforePause = await page.evaluate(() => window.__rev3TestState.workletPosition);
  await page.locator("#pause").click();
  await page.waitForTimeout(150);
  const positionPausedSettled = await page.evaluate(() => window.__rev3TestState.workletPosition);
  await page.waitForTimeout(700);
  const positionAfterWallWait = await page.evaluate(() => window.__rev3TestState.workletPosition);
  await page.locator("#resume").click();
  await page.waitForTimeout(700);
  const positionAfterResume = await page.evaluate(() => window.__rev3TestState.workletPosition);
  const tapRequestAt = requests.length;
  const decodeBeforeTap = await page.evaluate(() => window.__musicQa.decodeStarts);
  await page.locator("#tap").click();
  await page.waitForFunction(() => window.__rev3TestState.lastTapPeak > 0, null, { timeout: 5000 });
  await page.waitForTimeout(250);
  const tapPeak = await page.evaluate(() => window.__rev3TestState.lastTapPeak);
  await page.locator("#bpm").fill("108");
  await page.locator("#bpm").dispatchEvent("input");
  await page.waitForTimeout(500);
  const decodeAfter = await page.evaluate(() => window.__musicQa.decodeStarts);
  const positionAfterTempoChange = await page.evaluate(() => window.__rev3TestState.workletPosition);
  await page.locator("#stop").click();
  result.candidate_b = {
    bpm_start: 84,
    bpm_after_live_change: 108,
    accompaniment_peak: bPeak,
    responsive_solo_peak: tapPeak,
    worklet_position_before_pause: positionBeforePause,
    worklet_position_paused_settled: positionPausedSettled,
    worklet_position_after_wall_wait: positionAfterWallWait,
    worklet_position_after_resume: positionAfterResume,
    worklet_position_after_tempo_change: positionAfterTempoChange,
    post_tap_and_tempo_requests: requests.slice(tapRequestAt).map((item) => item.url),
    post_tap_and_tempo_decodes: decodeAfter - decodeBeforeTap,
  };

  const downloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    anchor.download = "music-comparison-browser-qa.json";
    anchor.click();
  }, result);
  const download = await downloadPromise;
  await download.saveAs(`${evidence}/music-comparison-browser-qa.json`);
  return {
    static_audio: result.static_audio.length,
    all_audio_nonzero: result.static_audio.every((item) => item.nonzero_samples > 0),
    candidate_a: result.candidate_a,
    candidate_b: result.candidate_b,
    page_errors: result.page_errors.length,
    console_errors: result.console_errors.length,
    failed_responses: result.failed_responses.length,
  };
}
