async (page) => {
  const qaVariant = process.env.COMPOSITE_QA_VARIANT || "v003";
  const rootUrl = process.env.COMPOSITE_ROOT_URL || "http://127.0.0.1:8879/";
  const candidate = "44e98524a6e1fb685378338b520bcc2792df0fa3";
  const tree = process.env.COMPOSITE_TREE_SHA256 || "293f75f02d8aa7405df058a2ad6208675fb7d0968e784f6d4a1e9490cf1f520f";
  const evidence = process.env.COMPOSITE_EVIDENCE_DIR || "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/composite-v003-293f75f0";
  const buildIdentitySha256 = process.env.COMPOSITE_BUILD_IDENTITY_SHA256 || "5d177750756c189d93e14efd4ef924ad94d3d71220e7aab6986f241d70366787";
  const buildIdentityBytes = Number(process.env.COMPOSITE_BUILD_IDENTITY_BYTES || "111580");
  const listenerMode = process.env.COMPOSITE_LISTENER_MODE || "iframe";
  const packages = [
    { id: "r4d-music-mountain-king-rev2-slice-01", actions: 24 },
    { id: "r4d-music-rondo-alla-turca-rev2-01", actions: 53 },
    { id: "r4d-music-wellerman-rev2-01", actions: 23 },
  ];
  const result = {
    schema: `r4d.music-performance.rev3.composite-${qaVariant}-browser-qa.v1`,
    candidate_commit: candidate,
    public_tree_sha256: tree,
    console_errors: [],
    page_errors: [],
    request_failures: [],
    response_errors: [],
    navigation: {},
    responsive: [],
    http_sweep: null,
    game: { packages: [], control: null, audio: null },
    listener: { references: null, path_a: null, path_b: null },
    capture_pcm: [],
  };
  const requests = [];
  const responses = [];
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  page.setDefaultTimeout(30000);
  page.on("console", (message) => {
    if (message.type() === "error") result.console_errors.push(message.text());
  });
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method(), type: request.resourceType() }));
  page.on("requestfailed", (request) => result.request_failures.push({ url: request.url(), error: request.failure()?.errorText ?? null }));
  page.on("response", (response) => {
    responses.push({ url: response.url(), status: response.status(), type: response.request().resourceType() });
    if (response.status() >= 400) result.response_errors.push({ url: response.url(), status: response.status() });
  });

  async function runtime() {
    return page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  }
  async function overflow(surface, phase) {
    const metrics = await page.evaluate(() => ({
      url: location.href,
      width: innerWidth,
      height: innerHeight,
      document_scroll_width: document.documentElement.scrollWidth,
      document_client_width: document.documentElement.clientWidth,
      body_scroll_width: document.body.scrollWidth,
      body_client_width: document.body.clientWidth,
    }));
    result.responsive.push({ surface, phase, ...metrics });
    return metrics;
  }
  async function waitForVisibleTile(timeout = 15000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const found = await page.evaluate(() => {
        const field = document.querySelector("#playfield")?.getBoundingClientRect();
        if (!field) return null;
        for (const tile of document.querySelectorAll(".note-tile")) {
          const head = tile.querySelector(".note-head");
          const rect = head?.getBoundingClientRect();
          if (!rect || rect.width <= 0 || rect.height <= 0) continue;
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          const target = document.elementFromPoint(x, y)?.closest?.(".note-tile");
          if (target === tile && y > field.top + 24 && y < field.bottom - 24) {
            return { x, y, action_id: tile.dataset.actionId };
          }
        }
        return null;
      });
      if (found) return found;
      await sleep(20);
    }
    throw new Error("No playable tile became visible");
  }
  async function saveProbeCapture(label, track, filename) {
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(({ label, track }) => window.__MPQACapture.downloadCapture(label, track), { label, track });
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${filename}`);
  }
  async function saveFrameBlob(frame, key, filename) {
    const downloadPromise = page.waitForEvent("download");
    await frame.evaluate(({ key, filename }) => {
      const blob = window.__qaOutputCaptures[key].blob;
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(blob);
      anchor.download = filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
    }, { key, filename });
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${filename}`);
  }
  async function startFrameCapture(frame, key) {
    await frame.evaluate((key) => {
      const state = window.__rev3TestState;
      window.__qaOutputCaptures ??= {};
      const destination = state.context.createMediaStreamDestination();
      state.output.connect(destination);
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const chunks = [];
      const recorder = new MediaRecorder(destination.stream, { mimeType });
      recorder.addEventListener("dataavailable", (event) => { if (event.data.size) chunks.push(event.data); });
      recorder.start(100);
      window.__qaOutputCaptures[key] = { destination, recorder, chunks, blob: null, mimeType };
    }, key);
  }
  async function stopFrameCapture(frame, key) {
    return frame.evaluate(async (key) => {
      const capture = window.__qaOutputCaptures[key];
      await new Promise((resolve) => {
        capture.recorder.addEventListener("stop", resolve, { once: true });
        capture.recorder.stop();
      });
      capture.blob = new Blob(capture.chunks, { type: capture.mimeType });
      window.__rev3TestState.output.disconnect(capture.destination);
      const bytes = await capture.blob.arrayBuffer();
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0;
      let sumSquares = 0;
      let samples = 0;
      let nonzeroSamples = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        for (const value of buffer.getChannelData(channel)) {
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
        bytes: capture.blob.size,
        sha256: hash,
        duration_s: buffer.duration,
        sample_rate_hz: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        frames: buffer.length,
        peak,
        rms: Math.sqrt(sumSquares / Math.max(samples, 1)),
        nonzero_samples: nonzeroSamples,
        sample_count: samples,
      };
    }, key);
  }

  await page.addInitScript({ path: "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/browser-probe-rev1.js" });
  await page.goto(`${rootUrl}?qa=1&qa_candidate=${candidate}&qa_tree_sha256=${tree}`, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").waitFor({ state: "visible" });
  await page.locator("#start-button").waitFor({ state: "attached" });
  await page.waitForFunction(() => !document.querySelector("#start-button").disabled);

  // Root at both required viewports and exact relative navigation.
  await page.setViewportSize({ width: 390, height: 844 });
  const root390 = await overflow("root", "setup");
  await page.screenshot({ path: `${evidence}/root-390x844.png`, fullPage: true });
  await page.setViewportSize({ width: 320, height: 700 });
  const root320 = await overflow("root", "setup");
  await page.screenshot({ path: `${evidence}/root-320x700.png`, fullPage: true });
  const rootLink = await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').first().evaluate((anchor) => ({
    href_attribute: anchor.getAttribute("href"),
    resolved_href: anchor.href,
    target: anchor.getAttribute("target"),
    visible: Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length),
  }));
  const rootCalloutText = await page.locator(".setup-comparison-card").textContent();
  const popupPromise = page.waitForEvent("popup");
  await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').first().click();
  const popup = await popupPromise;
  await popup.waitForLoadState("domcontentloaded");
  const popupBack = await popup.locator('.public-back, a[href="../"], a[href="../../"]').first().evaluate((anchor) => ({ href_attribute: anchor.getAttribute("href"), resolved_href: anchor.href }));
  result.navigation.root_to_listener = { root_link: rootLink, callout_text: rootCalloutText, popup_url: popup.url(), listener_back: popupBack };
  await popup.close();

  // Fetch, hash, size and MIME check every public resource through HTTP.
  result.http_sweep = await page.evaluate(async ({ buildIdentitySha256, buildIdentityBytes }) => {
    const identityResponse = await fetch("./build-identity.json", { cache: "no-store" });
    const identity = await identityResponse.json();
    const rows = [...identity.resources_before_identity, {
      path: "build-identity.json",
      url: "build-identity.json",
      bytes: buildIdentityBytes,
      sha256: buildIdentitySha256,
      mime: "application/json",
    }];
    const compatibleMime = (expected, actual) => {
      const bare = String(actual ?? "").split(";")[0].trim().toLowerCase();
      if (bare === expected) return true;
      return expected === "application/javascript" && bare === "text/javascript";
    };
    const inspect = async (row) => {
      const response = await fetch(new URL(row.url, location.href), { cache: "no-store" });
      const buffer = await response.arrayBuffer();
      const sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buffer))]
        .map((value) => value.toString(16).padStart(2, "0")).join("");
      const contentType = response.headers.get("content-type");
      return {
        path: row.path,
        status: response.status,
        bytes: buffer.byteLength,
        expected_bytes: row.bytes,
        sha256,
        expected_sha256: row.sha256,
        content_type: contentType,
        expected_mime: row.mime,
        pass: response.status === 200 && buffer.byteLength === row.bytes && sha256 === row.sha256 && compatibleMime(row.mime, contentType),
      };
    };
    const checked = [];
    for (let index = 0; index < rows.length; index += 12) {
      checked.push(...await Promise.all(rows.slice(index, index + 12).map(inspect)));
    }
    return {
      count: checked.length,
      passed: checked.filter((item) => item.pass).length,
      failures: checked.filter((item) => !item.pass),
      rows: checked,
    };
  }, { buildIdentitySha256, buildIdentityBytes });

  // Game entry point: all three works; first work also covers pause/continue, autosave, manual step and PCM.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [index, spec] of packages.entries()) {
    await page.locator("#package-select").selectOption(spec.id);
    const setupLinksVisible = await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').evaluateAll((anchors) => anchors.filter((anchor) => Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length)).length);
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 30000 });
    const active = await runtime();
    const packageObservation = {
      package_id: spec.id,
      expected_actions: spec.actions,
      title: await page.locator("#performance-title").textContent(),
      action_count: active.layout.actions.length,
      tile_count: await page.locator(".note-tile").count(),
      session_status: active.session.status,
      setup_links_visible: setupLinksVisible,
      active_links_visible: await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').evaluateAll((anchors) => anchors.filter((anchor) => Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length)).length),
    };

    if (index === 0) {
      const beforePause = await runtime();
      await page.locator("#control-launcher").click();
      await page.locator("#control-overlay").waitFor({ state: "visible" });
      const paused = await runtime();
      await sleep(400);
      const pausedLater = await runtime();
      const controlLinksVisible = await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').evaluateAll((anchors) => anchors.filter((anchor) => Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length)).length);
      await page.screenshot({ path: `${evidence}/game-control-390x844.png`, fullPage: true });

      await page.locator("#control-bpm").evaluate((input) => {
        input.value = "72";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await sleep(150);
      const autosave = await page.evaluate(() => ({
        status: document.querySelector("#autosave-status").textContent,
        local_storage: Object.fromEntries(Array.from({ length: localStorage.length }, (_, index) => {
          const key = localStorage.key(index);
          return [key, localStorage.getItem(key)];
        })),
      }));
      await page.locator("#continue-button").click();
      await page.locator("#control-overlay").waitFor({ state: "hidden" });

      const tile = await waitForVisibleTile();
      const requestAtTap = requests.length;
      const probeAtTap = await page.evaluate(() => window.__MPQACapture.events.length);
      await page.evaluate(() => window.__MPQACapture.startCapture("composite-game"));
      await page.locator(`.note-tile[data-action-id="${tile.action_id}"] .note-head`).click({ force: true });
      await sleep(1200);
      const captureSizes = await page.evaluate(() => window.__MPQACapture.stopCapture("composite-game"));
      const gameProbe = await page.evaluate((at) => ({
        peaks: { ...window.__MPQACapture.peaks },
        events: window.__MPQACapture.events.slice(at),
      }), probeAtTap);
      await saveProbeCapture("composite-game", "mix", "composite-game-mix.webm");
      await saveProbeCapture("composite-game", "soloDry", "composite-game-soloDry.webm");

      await page.locator("#control-launcher").click();
      await page.locator('[data-control-tab="qa"]').click();
      await page.locator("#qa-enter-button").click();
      await page.locator("#qa-step-workspace").waitFor({ state: "visible" });
      const manualBefore = await runtime();
      await page.locator("#qa-frame-button").click();
      await page.locator("#qa-delta-input").fill("250");
      await page.locator("#qa-delta-button").click();
      await page.locator("#qa-next-button").click();
      const manualAfter = await runtime();
      const manual = {
        status_before: manualBefore.session.status,
        status_after: manualAfter.session.status,
        beat_before: manualBefore.manualStep.beat,
        beat_after: manualAfter.manualStep.beat,
        plaque_count: await page.locator(".qa-mini-plaque").count(),
        logical_text: await page.locator("#qa-logical-time").textContent(),
        musical_text: await page.locator("#qa-musical-position").textContent(),
        next_text: await page.locator("#qa-next-event").textContent(),
      };
      await page.locator("#qa-exit-button").click();

      result.game.control = {
        before_pause: { status: beforePause.session.status, beat: beforePause.session.beat, logical_s: beforePause.session.logicalSeconds },
        paused: { status: paused.session.status, beat: paused.session.beat, logical_s: paused.session.logicalSeconds },
        paused_later: { status: pausedLater.session.status, beat: pausedLater.session.beat, logical_s: pausedLater.session.logicalSeconds },
        control_links_visible: controlLinksVisible,
        autosave,
        manual,
      };
      result.game.audio = {
        action_id: tile.action_id,
        capture_sizes: captureSizes,
        probe_peaks: gameProbe.peaks,
        trace: gameProbe.events,
        requests_after_tap: requests.slice(requestAtTap),
      };
    }

    if (await page.locator("#control-overlay").isHidden()) await page.locator("#control-launcher").click();
    await page.locator('[data-control-tab="game"]').click();
    await page.locator("#end-attempt-button").click();
    await page.locator("#setup-view").waitFor({ state: "visible" });
    result.game.packages.push(packageObservation);
  }

  // Listener wrapper at both widths and real listener -> root navigation.
  await page.goto(`${rootUrl}listen/`, { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 390, height: 844 });
  const listen390 = await overflow("listener", "wrapper");
  await page.screenshot({ path: `${evidence}/listener-390x844.png`, fullPage: true });
  await page.setViewportSize({ width: 320, height: 700 });
  const listen320 = await overflow("listener", "wrapper");
  await page.screenshot({ path: `${evidence}/listener-320x700.png`, fullPage: true });
  const listenerBackLocator = page.locator('.public-back, a[href="../"], a[href="../../"]').first();
  const listenerBack = await listenerBackLocator.evaluate((anchor) => ({
    href_attribute: anchor.getAttribute("href"),
    resolved_href: anchor.href,
    visible: Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length),
  }));
  await listenerBackLocator.click();
  await page.waitForURL(rootUrl);
  result.navigation.listener_to_root = { listener_back: listenerBack, destination: page.url() };
  await page.goto(`${rootUrl}listen/`, { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 390, height: 844 });
  const iframeCount = await page.locator("iframe").count();
  const frame = listenerMode === "direct" ? page.mainFrame() : page.frames().find((item) => /\/listen\/comparison\/$/.test(item.url()));
  if (!frame) throw new Error("Listener comparison surface did not load");
  await frame.locator("#start").waitFor({ state: "visible" });
  result.listener.entry = {
    mode: listenerMode,
    iframe_count: iframeCount,
    surface_url: frame.url(),
    base_href: await frame.locator("base").getAttribute("href"),
    back_href: await frame.locator(".public-back").getAttribute("href"),
    direct_controls_visible: await frame.locator("#start").isVisible(),
  };
  await page.setViewportSize({ width: 390, height: 844 });
  const frame390 = await frame.evaluate(() => ({
    width: innerWidth,
    document_scroll_width: document.documentElement.scrollWidth,
    document_client_width: document.documentElement.clientWidth,
    body_scroll_width: document.body.scrollWidth,
    body_client_width: document.body.clientWidth,
  }));
  await page.setViewportSize({ width: 320, height: 700 });
  const frame320 = await frame.evaluate(() => ({
    width: innerWidth,
    document_scroll_width: document.documentElement.scrollWidth,
    document_client_width: document.documentElement.clientWidth,
    body_scroll_width: document.body.scrollWidth,
    body_client_width: document.body.clientWidth,
  }));
  await page.setViewportSize({ width: 390, height: 844 });

  // All nine current/A/B reference controls: HTTP, decode to non-zero PCM, and trusted play advancement.
  const decodedReferences = await frame.evaluate(async () => {
    const context = new AudioContext();
    const rows = [];
    for (const audio of document.querySelectorAll("audio")) {
      const response = await fetch(audio.src, { cache: "no-store" });
      const bytes = await response.arrayBuffer();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0;
      let nonzero = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        for (const value of buffer.getChannelData(channel)) {
          const absolute = Math.abs(value);
          peak = Math.max(peak, absolute);
          if (absolute > 1e-7) nonzero += 1;
        }
      }
      rows.push({ src: audio.getAttribute("src"), resolved_src: audio.src, status: response.status, bytes: bytes.byteLength, duration_s: buffer.duration, sample_rate_hz: buffer.sampleRate, channels: buffer.numberOfChannels, peak, nonzero_samples: nonzero });
    }
    await context.close();
    return rows;
  });
  const playback = [];
  for (let index = 0; index < decodedReferences.length; index += 1) {
    await frame.evaluate((index) => {
      const audio = document.querySelectorAll("audio")[index];
      const status = document.querySelector("#status");
      window.__qaMediaPlay = { index, resolved: false, error: null };
      status.addEventListener("pointerdown", () => {
        audio.currentTime = 0;
        audio.volume = 0.02;
        audio.play().then(() => { window.__qaMediaPlay.resolved = true; }).catch((error) => { window.__qaMediaPlay.error = String(error); });
      }, { once: true });
    }, index);
    await frame.locator("#status").click({ force: true });
    await sleep(180);
    playback.push(await frame.evaluate((index) => {
      const audio = document.querySelectorAll("audio")[index];
      const observation = { ...window.__qaMediaPlay, current_time_s: audio.currentTime, paused: audio.paused };
      audio.pause();
      audio.currentTime = 0;
      return observation;
    }, index));
  }
  result.listener.references = { frame_overflow: { at_390x844: frame390, at_320x700: frame320 }, decoded: decodedReferences, playback };

  // Interactive A path: sampled accompaniment, responsive solo, PCM, pause freeze and resume.
  await frame.locator("#path-select").selectOption("a");
  await frame.locator("#bpm").evaluate((input) => { input.value = "96"; input.dispatchEvent(new Event("input", { bubbles: true })); });
  await frame.locator("#start").click();
  await frame.locator("#status").filter({ hasText: "A играет" }).waitFor();
  await startFrameCapture(frame, "a");
  const requestsBeforeATap = requests.length;
  await frame.locator("#tap").click();
  await sleep(1200);
  const aPcm = await stopFrameCapture(frame, "a");
  await saveFrameBlob(frame, "a", "composite-listener-a-mix.webm");
  const aAfterTap = await frame.evaluate(() => ({
    status: document.querySelector("#status").textContent,
    last_tap_peak: window.__rev3TestState.lastTapPeak,
    source_count: window.__rev3TestState.sources.size,
    context_state: window.__rev3TestState.context.state,
    current_time: window.__rev3TestState.context.currentTime,
  }));
  await frame.locator("#pause").click();
  await sleep(100);
  const aPauseOne = await frame.evaluate(() => ({ state: window.__rev3TestState.context.state, time: window.__rev3TestState.context.currentTime, paused: window.__rev3TestState.paused }));
  await sleep(400);
  const aPauseTwo = await frame.evaluate(() => ({ state: window.__rev3TestState.context.state, time: window.__rev3TestState.context.currentTime, paused: window.__rev3TestState.paused }));
  await frame.locator("#resume").click();
  await sleep(120);
  const aResume = await frame.evaluate(() => ({ state: window.__rev3TestState.context.state, time: window.__rev3TestState.context.currentTime, paused: window.__rev3TestState.paused, resume_count: window.__rev3TestState.resumeCount }));
  await frame.locator("#stop").click();
  result.listener.path_a = {
    pcm: aPcm,
    after_tap: aAfterTap,
    pause_one: aPauseOne,
    pause_two: aPauseTwo,
    resume: aResume,
    requests_after_tap: requests.slice(requestsBeforeATap),
  };

  // Interactive B path: AudioWorklet position, responsive solo, PCM, pause freeze and resume.
  await frame.locator("#path-select").selectOption("b");
  await frame.locator("#start").click();
  await frame.locator("#status").filter({ hasText: "B играет" }).waitFor();
  if (listenerMode === "direct") {
    await page.waitForFunction(() => window.__rev3TestState?.workletPosition > 0);
  } else {
    await page.waitForFunction(() => {
      const iframe = document.querySelector("iframe");
      return iframe?.contentWindow?.__rev3TestState?.workletPosition > 0;
    });
  }
  await startFrameCapture(frame, "b");
  const requestsBeforeBTap = requests.length;
  await frame.locator("#tap").click();
  await sleep(1200);
  const bPcm = await stopFrameCapture(frame, "b");
  await saveFrameBlob(frame, "b", "composite-listener-b-mix.webm");
  const bAfterTap = await frame.evaluate(() => ({
    status: document.querySelector("#status").textContent,
    last_tap_peak: window.__rev3TestState.lastTapPeak,
    worklet_position: window.__rev3TestState.workletPosition,
    worklet_active: Boolean(window.__rev3TestState.worklet),
    context_state: window.__rev3TestState.context.state,
  }));
  await frame.locator("#pause").click();
  await sleep(180);
  const bPauseOne = await frame.evaluate(() => ({ position: window.__rev3TestState.workletPosition, paused: window.__rev3TestState.paused }));
  await sleep(400);
  const bPauseTwo = await frame.evaluate(() => ({ position: window.__rev3TestState.workletPosition, paused: window.__rev3TestState.paused }));
  await frame.locator("#resume").click();
  await sleep(450);
  const bResume = await frame.evaluate(() => ({ position: window.__rev3TestState.workletPosition, paused: window.__rev3TestState.paused, resume_count: window.__rev3TestState.resumeCount }));
  await frame.locator("#stop").click();
  result.listener.path_b = {
    pcm: bPcm,
    after_tap: bAfterTap,
    pause_one: bPauseOne,
    pause_two: bPauseTwo,
    resume: bResume,
    requests_after_tap: requests.slice(requestsBeforeBTap),
  };

  // Independently decode all saved captures from disk through Chromium.
  await page.goto(rootUrl, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "qa-capture-input";
    input.hidden = true;
    document.body.append(input);
  });
  for (const filename of ["composite-game-mix.webm", "composite-game-soloDry.webm", "composite-listener-a-mix.webm", "composite-listener-b-mix.webm"]) {
    await page.locator("#qa-capture-input").setInputFiles(`${evidence}/${filename}`);
    const decoded = await page.evaluate(async () => {
      const file = document.querySelector("#qa-capture-input").files[0];
      const bytes = await file.arrayBuffer();
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0;
      let sumSquares = 0;
      let sampleCount = 0;
      let nonzeroSamples = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        for (const value of buffer.getChannelData(channel)) {
          const absolute = Math.abs(value);
          peak = Math.max(peak, absolute);
          sumSquares += value * value;
          sampleCount += 1;
          if (absolute > 1e-7) nonzeroSamples += 1;
        }
      }
      await context.close();
      return {
        bytes: file.size,
        sha256: [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((value) => value.toString(16).padStart(2, "0")).join(""),
        duration_s: buffer.duration,
        sample_rate_hz: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        frames: buffer.length,
        peak,
        rms: Math.sqrt(sumSquares / Math.max(sampleCount, 1)),
        nonzero_samples: nonzeroSamples,
        sample_count: sampleCount,
      };
    });
    result.capture_pcm.push({ filename, ...decoded });
  }

  result.navigation.root_responsive = { root390, root320 };
  result.navigation.listener_responsive = { listen390, listen320 };
  const expectedMediaAborts = result.request_failures.filter((item) => item.error === "net::ERR_ABORTED" && /\/listen\/audio\/[^/]+\.mp3$/.test(item.url));
  const unexpectedRequestFailures = result.request_failures.filter((item) => !expectedMediaAborts.includes(item));
  result.network = {
    request_count: requests.length,
    response_count: responses.length,
    raw_request_failures: result.request_failures.length,
    expected_media_aborts: expectedMediaAborts,
    unexpected_request_failures: unexpectedRequestFailures,
    response_errors: result.response_errors.length,
  };

  const downloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    anchor.download = "composite-browser-qa.json";
    anchor.click();
  }, result);
  const download = await downloadPromise;
  await download.saveAs(`${evidence}/composite-browser-qa.json`);

  return {
    http: { count: result.http_sweep.count, passed: result.http_sweep.passed, failures: result.http_sweep.failures.length },
    navigation: result.navigation,
    game_packages: result.game.packages.map((item) => ({ package_id: item.package_id, actions: item.action_count, tiles: item.tile_count })),
    game_pcm_peak: result.game.audio.probe_peaks.soloDry,
    listener_reference_decode_peaks: result.listener.references.decoded.map((item) => item.peak),
    listener_reference_played: result.listener.references.playback.filter((item) => item.resolved && item.current_time_s > 0).length,
    path_a: result.listener.path_a,
    path_b: result.listener.path_b,
    captures: result.capture_pcm,
    page_errors: result.page_errors.length,
    console_errors: result.console_errors.length,
    raw_request_failures: result.request_failures.length,
    expected_media_aborts: expectedMediaAborts.length,
    unexpected_request_failures: unexpectedRequestFailures.length,
    response_errors: result.response_errors.length,
  };
}
