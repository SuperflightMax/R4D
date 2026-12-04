async (page) => {
  const base = "https://superflight.space/review/r4d/music-performance-01/v002/";
  const candidate = "1dd0681a3ce406f97a57c838b6e34da85917ffc2";
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/public-v002/evidence";
  const probePath = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/browser-probe-rev1.js";
  const nonce = `independent-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const runtimeTree = "ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27";
  const url = `${base}?qa_cache_bust=${nonce}&qa=1&qa_candidate=${candidate}&qa_tree_sha256=${runtimeTree}&qa_run_id=public-v002-independent`;
  const specs = [
    { piece: "mountain", id: "r4d-music-mountain-king-rev2-slice-01", bpm: 96, count: 24, pair: ["mk-action-05", "mk-action-06"], hold: "mk-action-08" },
    { piece: "rondo", id: "r4d-music-rondo-alla-turca-rev2-01", bpm: 108, count: 53, pair: ["rondo-action-009", "rondo-action-010"] },
    { piece: "wellerman", id: "r4d-music-wellerman-rev2-01", bpm: 96, count: 23, pair: ["wellerman-action-008", "wellerman-action-009"] },
  ];
  const result = {
    schema: "music-performance.rev2.public-v002.browser-audio-qa.v1",
    candidate_commit: candidate,
    base_url: base,
    cache_busted_url: url,
    browser_user_agent: null,
    secure_context: null,
    identity: null,
    responsive_loads: [],
    hands_off: null,
    miss: null,
    pieces: [],
    console_errors: [],
    page_errors: [],
    failed_responses: [],
    limitations: [
      "Headed desktop Chromium viewport emulation is not a physical phone or human two-thumb test.",
      "Captured PCM is from the public page Web Audio graph before the operating-system mixer, DAC and wired headphones.",
    ],
  };
  const requests = [];
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method(), type: request.resourceType(), at: Date.now() }));
  page.on("response", (response) => { if (response.status() >= 400) result.failed_responses.push({ url: response.url(), status: response.status() }); });

  await page.context().addInitScript({ path: probePath });
  await page.goto(url, { waitUntil: "networkidle", timeout: 120000 });
  await page.locator("#setup-view").waitFor({ state: "visible" });
  result.browser_user_agent = await page.evaluate(() => navigator.userAgent);
  result.secure_context = await page.evaluate(() => isSecureContext);
  result.identity = await page.evaluate(async () => {
    const response = await fetch(`build-identity.json?qa_browser_identity=${Date.now()}`, { cache: "no-store" });
    const identity = await response.json();
    return { status: response.status, candidate_commit: identity.candidate_commit, package_tree_sha256: identity.package_tree_sha256, resources: identity.resources.length };
  });

  async function saveJson(name, value) {
    const promise = page.waitForEvent("download");
    await page.evaluate(([filename, payload]) => {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(href), 500);
    }, [name, value]);
    const download = await promise;
    await download.saveAs(`${evidence}/${name}`);
  }

  async function configure(spec) {
    await page.locator("#setup-view").waitFor({ state: "visible", timeout: 15000 });
    await page.locator("#package-select").selectOption(spec.id);
    await page.locator("#manual-tempo-input").fill(String(spec.bpm));
    await page.locator("#timbre-select").selectOption("vsco2ce-solo-violin-rev2");
    await page.locator("#release-select").selectOption("natural");
    await page.locator("#spatial-fx-input").setChecked(true);
    await page.waitForFunction(() => !document.querySelector("#start-button").disabled);
  }

  async function start(spec) {
    await configure(spec);
    const before = await page.evaluate(() => ({ context: window.__MPQACapture.context?.state ?? "not-created", events: window.__MPQACapture.events.length }));
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 90000 });
    const after = await page.evaluate(() => ({ context: window.__MPQACapture.context?.state, trace: window.__MPQA__.trace().length }));
    return { before, after };
  }

  async function stop() {
    await page.locator("#stop-button").click();
    await page.locator("#setup-view").waitFor({ state: "visible", timeout: 15000 });
  }

  async function playablePoint(actionId, timeout = 30000) {
    const deadline = Date.now() + timeout;
    const tile = page.locator(`[data-action-id="${actionId}"][data-state="pending"]`);
    while (Date.now() < deadline) {
      const field = await page.locator("#playfield").boundingBox();
      const box = await tile.locator(".note-head").boundingBox().catch(() => null);
      if (field && box) {
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        if (point.x > field.x + 4 && point.x < field.x + field.width - 4 && point.y > field.y + 45 && point.y < field.y + field.height - 45) {
          const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest?.(".note-tile")?.dataset?.actionId ?? null, point);
          if (hit === actionId) return { point, tile };
        }
      }
      await page.waitForTimeout(10);
    }
    throw new Error(`${actionId} did not reach a stable public touch point`);
  }

  async function emptyPoint() {
    return page.locator("#playfield").evaluate((field) => {
      const box = field.getBoundingClientRect();
      for (const xf of [0.12, 0.38, 0.62, 0.88]) for (const yf of [0.88, 0.72, 0.55]) {
        const x = box.left + box.width * xf;
        const y = box.top + box.height * yf;
        if (!document.elementFromPoint(x, y)?.closest?.(".note-tile")) return { x, y };
      }
      throw new Error("no empty playfield point");
    });
  }

  async function beginCapture(label) {
    await page.evaluate((name) => {
      for (const key of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[key] = 0;
      window.__MPQACapture.startCapture(name);
    }, label);
  }

  async function finishCapture(label, tracks) {
    const sizes = await page.evaluate((name) => window.__MPQACapture.stopCapture(name), label);
    const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
    const pcm = {};
    for (const track of tracks) {
      pcm[track] = await page.evaluate(async ([name, trackName]) => {
        const blob = window.__MPQACapture.captures.get(name)[trackName].blob;
        const bytes = await blob.arrayBuffer();
        const buffer = await window.__MPQACapture.context.decodeAudioData(bytes.slice(0));
        let peak = 0;
        let nonzero = 0;
        let clipped = 0;
        let squares = 0;
        let count = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
          for (const sample of buffer.getChannelData(channel)) {
            const absolute = Math.abs(sample);
            peak = Math.max(peak, absolute);
            if (absolute > 1e-7) nonzero += 1;
            if (absolute >= 0.999) clipped += 1;
            squares += sample * sample;
            count += 1;
          }
        }
        return { bytes: blob.size, duration_s: buffer.duration, sample_rate_hz: buffer.sampleRate, channels: buffer.numberOfChannels, peak, rms: Math.sqrt(squares / Math.max(1, count)), nonzero_samples: nonzero, clipped_samples_at_0_999: clipped };
      }, [label, track]);
      const promise = page.waitForEvent("download");
      await page.evaluate(([name, trackName]) => window.__MPQACapture.downloadCapture(name, trackName), [label, track]);
      const download = await promise;
      await download.saveAs(`${evidence}/${label}-${track}.webm`);
    }
    await page.evaluate((name) => window.__MPQACapture.captures.delete(name), label);
    return { sizes, peaks, pcm };
  }

  // Six public mobile-sized entry-point loads: every piece at both requested viewports.
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 700 }]) {
    await page.setViewportSize(viewport);
    for (const spec of specs) {
      await configure(spec);
      const controls = await page.evaluate(() => ({
        package_options: document.querySelector("#package-select").options.length,
        bpm_value: document.querySelector("#manual-tempo-input").value,
        bpm_status: document.querySelector("#manual-tempo-status").textContent,
        timbre_options: document.querySelector("#timbre-select").options.length,
        release_options: document.querySelector("#release-select").options.length,
      }));
      await page.locator("#start-button").click();
      await page.locator("#performance-view").waitFor({ state: "visible", timeout: 90000 });
      const metrics = await page.evaluate(() => ({
        tiles: document.querySelectorAll(".note-tile").length,
        lanes: document.querySelectorAll(".lane-labels span").length,
        overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > innerWidth,
        viewport: { width: innerWidth, height: innerHeight },
        title: document.title,
      }));
      const screenshot = `public-${spec.piece}-${viewport.width}x${viewport.height}.png`;
      await page.screenshot({ path: `${evidence}/${screenshot}`, fullPage: false });
      result.responsive_loads.push({ piece: spec.piece, package_id: spec.id, expected_tiles: spec.count, controls, metrics, screenshot });
      await stop();
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });

  // Hands-off: accompaniment must render while the dry solo bus stays silent.
  {
    const spec = specs[0];
    const gesture = await start(spec);
    const probeStart = await page.evaluate(() => window.__MPQACapture.events.length);
    const traceStart = await page.evaluate(() => window.__MPQA__.trace().length);
    await beginCapture("public-mountain-hands-off");
    await page.waitForTimeout(5200);
    const preDecodeEvents = await page.evaluate((startIndex) => window.__MPQACapture.events.slice(startIndex), probeStart);
    const trace = await page.evaluate((startIndex) => window.__MPQA__.trace().slice(startIndex), traceStart);
    const capture = await finishCapture("public-mountain-hands-off", ["mix", "accompaniment", "soloDry"]);
    result.hands_off = {
      gesture,
      capture,
      solo_voice_starts: trace.filter((event) => event.event === "voice_start_request").length,
      solo_signal_events: preDecodeEvents.filter((event) => event.event === "solo_signal_onset"),
    };
    await stop();
  }

  // Empty trusted tap must not queue or catch up a solo voice.
  {
    const spec = specs[0];
    await start(spec);
    const traceStart = await page.evaluate(() => window.__MPQA__.trace().length);
    const eventStart = await page.evaluate(() => window.__MPQACapture.events.length);
    const point = await emptyPoint();
    await page.mouse.click(point.x, point.y);
    await page.waitForTimeout(1200);
    const trace = await page.evaluate((startIndex) => window.__MPQA__.trace().slice(startIndex), traceStart);
    const events = await page.evaluate((startIndex) => window.__MPQACapture.events.slice(startIndex), eventStart);
    result.miss = {
      point,
      empty_results: trace.filter((event) => event.event === "hit_resolved" && event.data.result === "empty"),
      note_results: trace.filter((event) => event.event === "hit_resolved" && event.data.result === "note"),
      voice_starts: trace.filter((event) => event.event === "voice_start_request"),
      solo_signal_events: events.filter((event) => event.event === "solo_signal_onset"),
    };
    await stop();
  }

  // Three exact public double pairs with distinct trusted touch pointerIds; Mountain also proves hold/release.
  for (let index = 0; index < specs.length; index += 1) {
    const spec = specs[index];
    const gesture = await start(spec);
    const traceStart = await page.evaluate(() => window.__MPQA__.trace().length);
    const eventStart = await page.evaluate(() => window.__MPQACapture.events.length);
    const label = `public-${spec.piece}-double`;
    await beginCapture(label);
    const targets = await Promise.all(spec.pair.map((id) => playablePoint(id)));
    const cdp = await page.context().newCDPSession(page);
    const ids = [101 + index * 10, 102 + index * 10];
    const inputWallMs = Date.now();
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: targets.map((target, targetIndex) => ({ ...target.point, radiusX: 6, radiusY: 6, force: 1, id: ids[targetIndex] })),
    });
    await page.waitForTimeout(140);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    let hold = null;
    if (spec.hold) {
      const target = await playablePoint(spec.hold);
      const beforeRelease = await page.evaluate(() => window.__MPQA__.trace().length);
      await target.tile.locator(".note-head").hover({ force: true });
      await page.mouse.down();
      await page.waitForTimeout(420);
      await page.mouse.up();
      await page.waitForTimeout(700);
      hold = { action_id: spec.hold, pointer_mode: "trusted-mouse-hold-release", trace_start: beforeRelease };
    } else {
      await page.waitForTimeout(1000);
    }

    const traceBeforeQaDecode = await page.evaluate((startIndex) => window.__MPQA__.trace().slice(startIndex), traceStart);
    const eventsBeforeQaDecode = await page.evaluate((startIndex) => window.__MPQACapture.events.slice(startIndex), eventStart);
    const requestsAfterInput = requests.filter((request) => request.at >= inputWallMs);
    const accepted = traceBeforeQaDecode.filter((event) => event.event === "hit_resolved" && event.data.result === "note");
    const pointerEvents = eventsBeforeQaDecode.filter((event) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(event.event));
    const firstPointer = pointerEvents.find((event) => event.event === "pointerdown");
    const firstVoice = traceBeforeQaDecode.find((event) => event.event === "voice_start_request");
    const capture = await finishCapture(label, ["mix", "soloDry"]);
    result.pieces.push({
      piece: spec.piece,
      package_id: spec.id,
      bpm: spec.bpm,
      gesture,
      expected_pair: spec.pair,
      accepted_pair: accepted.filter((event) => spec.pair.includes(event.data.action_id)).map((event) => ({ action_id: event.data.action_id, pointer_id: event.data.pointer_id })),
      distinct_pair_pointer_ids: [...new Set(accepted.filter((event) => spec.pair.includes(event.data.action_id)).map((event) => String(event.data.pointer_id)))],
      pointer_events: pointerEvents,
      pointer_to_first_scheduled_voice_ms: firstPointer && firstVoice ? (firstVoice.data.scheduled_audio_s - firstPointer.audio_s) * 1000 : null,
      post_input_fetches_before_qa_decode: eventsBeforeQaDecode.filter((event) => event.event === "fetch_start"),
      post_input_decodes_before_qa_decode: eventsBeforeQaDecode.filter((event) => event.event === "decode_start"),
      post_input_runtime_resource_or_decode: traceBeforeQaDecode.filter((event) => ["resource_request_start", "decode_start"].includes(event.event)),
      post_input_network_requests: requestsAfterInput,
      hold: hold ? {
        ...hold,
        accepted: accepted.some((event) => event.data.action_id === spec.hold),
        release_requests: traceBeforeQaDecode.filter((event) => event.event === "voice_release_request" && event.data.action_id === spec.hold),
      } : null,
      capture,
    });
    await stop();
  }

  result.request_summary = {
    total: requests.length,
    non_https: requests.filter((request) => !request.url.startsWith("https://")).map((request) => request.url),
    outside_host: requests.filter((request) => { try { return new URL(request.url).hostname !== "superflight.space"; } catch { return true; } }).map((request) => request.url),
  };
  result.verdict_checks = {
    exact_identity: result.identity.candidate_commit === candidate && result.identity.resources === 244,
    responsive_counts: result.responsive_loads.every((row) => row.metrics.tiles === row.expected_tiles && row.metrics.lanes === 4 && !row.metrics.overflow),
    hands_off_solo_zero: result.hands_off.capture.pcm.soloDry.nonzero_samples === 0 && result.hands_off.solo_voice_starts === 0,
    hands_off_accompaniment_nonzero: result.hands_off.capture.pcm.accompaniment.nonzero_samples > 0,
    empty_tap_no_solo: result.miss.note_results.length === 0 && result.miss.voice_starts.length === 0 && result.miss.solo_signal_events.length === 0,
    exact_pairs: result.pieces.every((row) => row.accepted_pair.length === 2 && row.distinct_pair_pointer_ids.length === 2),
    public_solo_pcm_nonzero: result.pieces.every((row) => row.capture.pcm.soloDry.nonzero_samples > 0),
    hold_release: result.pieces[0].hold?.accepted && result.pieces[0].hold.release_requests.length > 0,
    zero_fetch_decode_after_input: result.pieces.every((row) => row.post_input_fetches_before_qa_decode.length === 0 && row.post_input_decodes_before_qa_decode.length === 0 && row.post_input_runtime_resource_or_decode.length === 0 && row.post_input_network_requests.length === 0),
    no_browser_errors: result.console_errors.length === 0 && result.page_errors.length === 0 && result.failed_responses.length === 0,
    https_only_same_host: result.request_summary.non_https.length === 0 && result.request_summary.outside_host.length === 0,
    no_pcm_clipping: result.pieces.every((row) => row.capture.pcm.mix.clipped_samples_at_0_999 === 0 && row.capture.pcm.soloDry.clipped_samples_at_0_999 === 0),
  };
  result.verdict = Object.values(result.verdict_checks).every(Boolean) ? "PASS" : "FAIL";
  await saveJson("public-browser-audio.json", result);
  return {
    verdict: result.verdict,
    checks: result.verdict_checks,
    responsive: result.responsive_loads.map((row) => `${row.piece}:${row.metrics.viewport.width}x${row.metrics.viewport.height}:${row.metrics.tiles}`),
    hands_off_peaks: result.hands_off.capture.peaks,
    pairs: result.pieces.map((row) => ({ piece: row.piece, pair: row.accepted_pair, pointer_ids: row.distinct_pair_pointer_ids, solo_pcm_peak: row.capture.pcm.soloDry.peak, post_input_fetches: row.post_input_fetches_before_qa_decode.length, post_input_decodes: row.post_input_decodes_before_qa_decode.length })),
    errors: { console: result.console_errors.length, page: result.page_errors.length, failed_responses: result.failed_responses.length },
  };
}
