async (page) => {
  const base = "https://superflight.space/review/r4d/music-performance-01/v002/";
  const candidate = "1dd0681a3ce406f97a57c838b6e34da85917ffc2";
  const runtimeTree = "ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27";
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/public-v002/evidence";
  const probePath = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/browser-probe-rev1.js";
  const url = `${base}?qa_cache_bust=hold-${Date.now()}&qa=1&qa_candidate=${candidate}&qa_tree_sha256=${runtimeTree}&qa_run_id=public-v002-hold`;
  const requests = [];
  const errors = { console: [], page: [], response: [] };
  page.on("request", (request) => requests.push({ url: request.url(), type: request.resourceType(), at: Date.now() }));
  page.on("console", (message) => { if (message.type() === "error") errors.console.push(message.text()); });
  page.on("pageerror", (error) => errors.page.push(String(error)));
  page.on("response", (response) => { if (response.status() >= 400) errors.response.push({ url: response.url(), status: response.status() }); });
  await page.context().addInitScript({ path: probePath });
  await page.goto(url, { waitUntil: "networkidle", timeout: 120000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#package-select").selectOption("r4d-music-mountain-king-rev2-slice-01");
  await page.locator("#manual-tempo-input").fill("96");
  await page.locator("#timbre-select").selectOption("vcsl-hohner-special20-c-rev2");
  await page.locator("#release-select").selectOption("articulated");
  await page.locator("#spatial-fx-input").setChecked(true);
  await page.locator("#start-button").click();
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 90000 });
  const traceStart = await page.evaluate(() => window.__MPQA__.trace().length);
  const eventStart = await page.evaluate(() => window.__MPQACapture.events.length);
  await page.evaluate(() => {
    for (const key of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[key] = 0;
    window.__MPQACapture.startCapture("public-mountain-hold-followup");
  });

  const tile = page.locator('[data-action-id="mk-action-08"]:not([hidden])');
  const field = await page.locator("#playfield").boundingBox();
  const deadline = Date.now() + 30000;
  let point = null;
  while (Date.now() < deadline) {
    const box = await tile.boundingBox().catch(() => null);
    if (box && field) {
      const x = box.x + box.width / 2;
      const y = box.y + Math.min(box.height / 2, 28);
      if (x > field.x + 4 && x < field.x + field.width - 4 && y > field.y + 4 && y < field.y + field.height - 4) {
        const hit = await page.evaluate(({ x: px, y: py }) => document.elementFromPoint(px, py)?.closest?.(".note-tile")?.dataset?.actionId ?? null, { x, y });
        if (hit === "mk-action-08") {
          point = { x, y };
          break;
        }
      }
    }
    await page.waitForTimeout(10);
  }
  if (!point) throw new Error("mk-action-08 did not reach a verified touch point");
  const cdp = await page.context().newCDPSession(page);
  const inputWallMs = Date.now();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...point, radiusX: 6, radiusY: 6, force: 1, id: 55 }] });
  await page.waitForTimeout(500);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(900);

  const trace = await page.evaluate((start) => window.__MPQA__.trace().slice(start), traceStart);
  const probe = await page.evaluate((start) => window.__MPQACapture.events.slice(start), eventStart);
  const captureSizes = await page.evaluate(() => window.__MPQACapture.stopCapture("public-mountain-hold-followup"));
  const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
  const pcm = {};
  for (const track of ["mix", "soloDry", "wet"]) {
    pcm[track] = await page.evaluate(async (trackName) => {
      const blob = window.__MPQACapture.captures.get("public-mountain-hold-followup")[trackName].blob;
      const buffer = await window.__MPQACapture.context.decodeAudioData((await blob.arrayBuffer()).slice(0));
      let peak = 0;
      let nonzero = 0;
      let clipped = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) for (const sample of buffer.getChannelData(channel)) {
        const absolute = Math.abs(sample);
        peak = Math.max(peak, absolute);
        if (absolute > 1e-7) nonzero += 1;
        if (absolute >= 0.999) clipped += 1;
      }
      return { bytes: blob.size, duration_s: buffer.duration, sample_rate_hz: buffer.sampleRate, channels: buffer.numberOfChannels, peak, nonzero_samples: nonzero, clipped_samples_at_0_999: clipped };
    }, track);
    const promise = page.waitForEvent("download");
    await page.evaluate((trackName) => window.__MPQACapture.downloadCapture("public-mountain-hold-followup", trackName), track);
    const download = await promise;
    await download.saveAs(`${evidence}/public-mountain-hold-followup-${track}.webm`);
  }
  const accepted = trace.filter((event) => event.event === "hit_resolved" && event.data.action_id === "mk-action-08" && event.data.result === "note");
  const releases = trace.filter((event) => event.event === "voice_release_request" && event.data.action_id === "mk-action-08");
  const pointerEvents = probe.filter((event) => ["pointerdown", "pointerup", "lostpointercapture"].includes(event.event));
  const firstPointer = pointerEvents.find((event) => event.event === "pointerdown");
  const firstVoice = trace.find((event) => event.event === "voice_start_request" && event.data.action_id === "mk-action-08");
  const report = {
    schema: "music-performance.rev2.public-v002.hold-followup.v1",
    candidate_commit: candidate,
    cache_busted_url: url,
    input: { action_id: "mk-action-08", hold_ms: 500, touch_point: point, pointer_events: pointerEvents },
    accepted,
    releases,
    pointer_to_first_scheduled_voice_ms: firstPointer && firstVoice ? (firstVoice.data.scheduled_audio_s - firstPointer.audio_s) * 1000 : null,
    post_input_fetches_before_qa_decode: probe.filter((event) => event.event === "fetch_start"),
    post_input_decodes_before_qa_decode: probe.filter((event) => event.event === "decode_start"),
    post_input_runtime_resource_or_decode: trace.filter((event) => ["resource_request_start", "decode_start"].includes(event.event)),
    post_input_network_requests: requests.filter((request) => request.at >= inputWallMs),
    capture: { sizes: captureSizes, peaks, pcm },
    errors,
  };
  report.checks = {
    accepted: accepted.length === 1,
    trusted_down_up: pointerEvents.some((event) => event.event === "pointerdown" && event.trusted) && pointerEvents.some((event) => event.event === "pointerup" && event.trusted),
    explicit_release: releases.length > 0,
    nonzero_solo_pcm: pcm.soloDry.nonzero_samples > 0,
    zero_fetch_decode_on_audio_path: report.post_input_fetches_before_qa_decode.length === 0 && report.post_input_decodes_before_qa_decode.length === 0 && report.post_input_runtime_resource_or_decode.length === 0,
    no_clipping: Object.values(pcm).every((row) => row.clipped_samples_at_0_999 === 0),
    no_browser_errors: errors.console.length === 0 && errors.page.length === 0 && errors.response.length === 0,
  };
  report.verdict = Object.values(report.checks).every(Boolean) ? "PASS" : "FAIL";
  const promise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = "public-hold-followup.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(href), 500);
  }, report);
  const download = await promise;
  await download.saveAs(`${evidence}/public-hold-followup.json`);
  return { verdict: report.verdict, checks: report.checks, release_reasons: releases.map((event) => event.data.reason), solo_pcm_peak: pcm.soloDry.peak, post_input_network_requests: report.post_input_network_requests };
}
