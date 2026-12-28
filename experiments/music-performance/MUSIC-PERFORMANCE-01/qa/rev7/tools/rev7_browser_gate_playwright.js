async (page) => {
  const fs = process.getBuiltinModule("fs/promises");
  const scenario = process.env.QA_SCENARIO || "cold";
  const publicEntryOnly = scenario === "public-entry-only";
  const profile = process.env.QA_PROFILE || "320x700";
  const [width, height] = profile.split("x").map(Number);
  const output = process.env.QA_OUTPUT;
  const evidenceDir = process.env.QA_EVIDENCE_DIR;
  const onlySong = process.env.QA_SONG_ID;
  const probePath = process.env.QA_PROBE_PATH;
  const expectedKind = process.env.QA_EXPECTED_KIND || "candidate";
  const baseUrl = process.env.QA_BASE_URL;
  const label = process.env.QA_LABEL || `${expectedKind}-${scenario}-${profile}`;
  const startTimeoutMs = Number(process.env.QA_START_TIMEOUT_MS || 300000);
  const throttleBytesPerSecond = 625000;
  const target = new URL(baseUrl);
  target.searchParams.set("qa", "1");
  target.searchParams.set("qa_rev7", label);
  target.searchParams.set("cache_bust", `${Date.now()}-${Math.random().toString(16).slice(2)}`);

  await fs.mkdir(evidenceDir, { recursive: true });
  const errors = { console: [], page: [], request: [], http: [] };
  const requests = [];
  page.on("request", (request) => requests.push({ at_ms: performance.now(), url: request.url(), type: request.resourceType() }));
  page.on("requestfailed", (request) => errors.request.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" }));
  page.on("pageerror", (error) => errors.page.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.console.push(message.text()); });
  page.on("response", (response) => { if (response.status() >= 400) errors.http.push({ status: response.status(), url: response.url() }); });

  await page.addInitScript({ path: probePath });
  await page.setViewportSize({ width, height });
  const context = page.context();
  const blockedPublicRequests = [];
  if (publicEntryOnly) {
    const manifest = JSON.parse(await fs.readFile(process.env.QA_PUBLIC_MANIFEST, "utf8"));
    const allowedMime = /^(text\/(html|css|javascript)|application\/(javascript|json)|image\/png)$/;
    const allowed = new Set(manifest.files.filter((row) => allowedMime.test(row.mime)).map((row) => row.path));
    if (target.protocol !== "https:" || target.pathname !== "/review/r4d/music-performance-01/v011/" || target.hostname !== "superflight.space") {
      throw new Error("Public entry mode requires the exact v011 HTTPS origin and route");
    }
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      const relative = url.pathname === target.pathname ? "index.html" : url.pathname.slice(target.pathname.length);
      if (url.origin === target.origin && url.pathname.startsWith(target.pathname) && allowed.has(relative) && route.request().resourceType() !== "media") {
        return route.continue();
      }
      blockedPublicRequests.push({ url: url.origin + url.pathname, type: route.request().resourceType() });
      await route.abort("blockedbyclient");
    });
  }
  const cdp = await context.newCDPSession(page);
  const network = { encoded_bytes: 0, loading_finished: [], loading_failed: [], responses: [] };
  cdp.on("Network.loadingFinished", (event) => {
    network.encoded_bytes += event.encodedDataLength;
    network.loading_finished.push({ request_id: event.requestId, encoded_bytes: event.encodedDataLength, timestamp: event.timestamp });
  });
  cdp.on("Network.loadingFailed", (event) => network.loading_failed.push({ request_id: event.requestId, error: event.errorText, canceled: event.canceled ?? false }));
  cdp.on("Network.responseReceived", (event) => network.responses.push({ request_id: event.requestId, url: event.response.url, status: event.response.status, mime: event.response.mimeType }));
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: throttleBytesPerSecond,
    uploadThroughput: throttleBytesPerSecond,
  });

  const sleep = (ms) => page.waitForTimeout(ms);
  const trace = () => page.evaluate(() => window.__MPQA__.trace());
  const probe = () => page.evaluate(() => window.__MPQACapture.events);
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const browserVersion = context.browser().version();
  const fault = {
    mode: scenario === "fault-transient" ? "transient" : scenario === "fault-permanent" ? "permanent" : null,
    target_url: null,
    delayed_attempts: 0,
    restored: false,
    route_events: [],
  };

  if (fault.mode) {
    await context.route("**/*", async (route) => {
      const url = route.request().url();
      const isRev6Audio = /\/assets\/audio\/rev6-difficulty\/.*\.wav(?:\?|$)/i.test(url);
      if (!fault.target_url && isRev6Audio) fault.target_url = url;
      const shouldDelay = url === fault.target_url && !fault.restored
        && (fault.mode === "permanent" || fault.delayed_attempts === 0);
      if (!shouldDelay) {
        await route.continue();
        return;
      }
      fault.delayed_attempts += 1;
      const event = { attempt: fault.delayed_attempts, started_ms: performance.now(), delay_ms: 30500, outcome: null };
      fault.route_events.push(event);
      await new Promise((resolve) => setTimeout(resolve, event.delay_ms));
      try {
        await route.abort("timedout");
        event.outcome = "route_aborted_after_delay";
      } catch (error) {
        event.outcome = `application_abort_observed:${String(error)}`;
      }
      event.finished_ms = performance.now();
    });
  }

  async function rawTapPoint(x, y, id, holdMs = 45, cancel = false) {
    const before = (await probe()).length;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y, radiusX: 7, radiusY: 7, force: 1 }] });
    await sleep(holdMs);
    await cdp.send("Input.dispatchTouchEvent", { type: cancel ? "touchCancel" : "touchEnd", touchPoints: [] });
    await sleep(70);
    return (await probe()).slice(before).filter((item) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(item.event));
  }

  async function rawTap(selector, id, holdMs = 45, cancel = false) {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`missing box ${selector}`);
    return rawTapPoint(box.x + box.width / 2, box.y + Math.min(box.height / 2, 26), id, holdMs, cancel);
  }

  async function rawSwipe(id) {
    const x = 10;
    const fromY = height - 72;
    const toY = Math.max(105, height * 0.25);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y: fromY, radiusX: 8, radiusY: 8, force: 1 }] });
    for (let step = 1; step <= 8; step += 1) {
      const y = fromY + ((toY - fromY) * step) / 8;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id, x, y, radiusX: 8, radiusY: 8, force: 1 }] });
      await sleep(18);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(120);
    return { x, fromY, toY };
  }

  async function naturallyReach(selector) {
    const swipes = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const box = await page.locator(selector).boundingBox();
      if (box && box.y >= 0 && box.y + box.height <= height) return { visible: true, box, swipes };
      swipes.push(await rawSwipe(700 + attempt));
    }
    const box = await page.locator(selector).boundingBox();
    return { visible: Boolean(box && box.y >= 0 && box.y + box.height <= height), box, swipes };
  }

  async function difficultyState(scope = "setup") {
    return page.evaluate((wanted) => {
      const block = document.querySelector(`[data-difficulty-scope="${wanted}"]`);
      if (!block) return null;
      return {
        linked: block.querySelector("[data-difficulty-link]").checked,
        values: Object.fromEntries([...block.querySelectorAll("[data-difficulty-axis]")].map((input) => [input.dataset.difficultyAxis, Number(input.value)])),
        metrics: Object.fromEntries([...block.querySelectorAll("[data-difficulty-metrics]")].map((node) => [node.dataset.difficultyMetrics, node.textContent.trim()])),
        state: block.querySelector("[data-difficulty-state]")?.textContent.trim() ?? null,
      };
    }, scope);
  }

  async function set777(scope = "setup") {
    const link = page.locator(`[data-difficulty-scope="${scope}"] [data-difficulty-link]`);
    if (!(await link.isChecked())) await link.check();
    const slider = page.locator(`[data-difficulty-scope="${scope}"] [data-difficulty-axis="frequency"]`);
    await slider.focus();
    for (let guard = 0; guard < 12; guard += 1) {
      const value = Number(await slider.inputValue());
      if (value === 7) break;
      await page.keyboard.press(value < 7 ? "ArrowRight" : "ArrowLeft");
    }
    const state = await difficultyState(scope);
    if (!state || !state.linked || Object.values(state.values).some((value) => value !== 7)) throw new Error(`failed to set linked 7/7/7 in ${scope}`);
    return state;
  }

  async function waitHittable(selector = '.note-tile[data-state="pending"]', timeout = 120000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const tiles = page.locator(selector);
      for (let index = 0; index < await tiles.count(); index += 1) {
        const tile = tiles.nth(index);
        const box = await tile.boundingBox();
        if (!box) continue;
        const point = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 24) };
        const actionId = await tile.getAttribute("data-action-id");
        const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest?.(".note-tile")?.dataset?.actionId ?? null, point);
        if (hit === actionId) return { selector: `.note-tile[data-action-id="${actionId}"]`, actionId, point };
      }
      await sleep(20);
    }
    throw new Error(`no hittable tile for ${selector}`);
  }

  async function resetPeaks() {
    await page.evaluate(() => { for (const key of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[key] = 0; });
  }

  async function captureStart(name) {
    await resetPeaks();
    await page.evaluate((labelName) => window.__MPQACapture.startCapture(labelName), name);
  }

  async function captureStop(name) {
    const sizes = await page.evaluate((labelName) => window.__MPQACapture.stopCapture(labelName), name);
    const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
    await page.evaluate((labelName) => window.__MPQACapture.captures.delete(labelName), name);
    return { sizes, peaks };
  }

  async function setupSnapshot() {
    return {
      package_id: await page.locator("#package-select").inputValue(),
      difficulty: await difficultyState("setup"),
      manual_bpm: await page.locator("#manual-tempo-input").inputValue(),
      navigation_count: await page.evaluate(() => performance.getEntriesByType("navigation").length),
    };
  }

  async function openSetup() {
    const openedAt = performance.now();
    await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.locator("#setup-view").waitFor({ state: "visible", timeout: 60000 });
    await page.waitForFunction(() => document.querySelectorAll("#package-select option").length === 9, null, { timeout: 60000 });
    await page.locator("#start-button:not([disabled])").waitFor({ state: "visible", timeout: 60000 });
    return { opened_at_ms: openedAt, options: await page.locator("#package-select option").evaluateAll((items) => items.map((item) => item.value)) };
  }

  async function waitPerformanceAndConfirm(startPointer, captureLabel) {
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: startTimeoutMs });
    await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.status === "running", null, { timeout: 60000 });
    const readyPerfMs = await page.evaluate(() => performance.now());
    const readyRuntime = await runtime();
    const gameplayBaseline = { requests: requests.length, trace: (await trace()).length };
    await captureStart(captureLabel);
    const tapAt = { trace: (await trace()).length, probe: (await probe()).length, bytes: network.encoded_bytes };
    // Pick a point freshly hit-tested inside the moving plaque, then dispatch
    // it directly. No extra selector/layout round trip before touching.
    const tapTarget = await waitHittable();
    const { x, y } = tapTarget.point;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 20, x, y, radiusX: 7, radiusY: 7, force: 1 }] });
    await sleep(45);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const tapPointer = (await probe()).slice(tapAt.probe).filter((item) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(item.event));
    // Keep the actual hit and PCM data even when an onset is absent.
    await page.waitForFunction((offset) => window.__MPQACapture.events.slice(offset).some((event) => event.event === "solo_signal_onset"), tapAt.probe, { timeout: 10000 }).catch(() => {});
    await sleep(450);
    const capture = await captureStop(captureLabel);
    const tapTrace = (await trace()).slice(tapAt.trace);
    const tapProbe = (await probe()).slice(tapAt.probe);
    const pointer = tapProbe.find((item) => item.event === "pointerdown");
    const onset = tapProbe.find((item) => item.event === "solo_signal_onset" && (!pointer || item.audio_s >= pointer.audio_s));
    const startDown = startPointer.find((item) => item.event === "pointerdown");
    return {
      runtime: readyRuntime,
      ready_perf_ms: readyPerfMs,
      gameplay_baseline: gameplayBaseline,
      tap: {
        action_id: tapTarget.actionId,
        point: tapTarget.point,
        pointer: tapPointer,
        hit: tapTrace.find((item) => item.event === "hit_resolved") ?? null,
        onset: onset ?? null,
        capture,
        pointer_to_pcm_ms: pointer && onset ? Number(((onset.audio_s - pointer.audio_s) * 1000).toFixed(3)) : null,
        start_to_pcm_s: startDown && onset ? Number(((onset.perf_ms - startDown.perf_ms) / 1000).toFixed(3)) : null,
        encoded_bytes_page_open_to_pcm: network.encoded_bytes,
        encoded_bytes_tap_interval: network.encoded_bytes - tapAt.bytes,
      },
    };
  }

  async function startAndConfirm(captureLabel) {
    const reach = await naturallyReach("#start-button");
    if (!reach.visible) throw new Error("Start is not naturally reachable");
    const before = { trace: (await trace()).length, requests: requests.length, bytes: network.encoded_bytes, at_ms: performance.now() };
    const startPointer = await rawTap("#start-button", 10);
    const confirmed = await waitPerformanceAndConfirm(startPointer, captureLabel);
    // Start begins a new diagnostics session: the pre-Start array offset is not valid in it.
    const preparationTrace = (await trace()).slice(0, confirmed.gameplay_baseline.trace);
    return {
      reach,
      start_pointer: startPointer,
      preparation_s: Number(((performance.now() - before.at_ms) / 1000).toFixed(3)),
      preparation_requests: confirmed.gameplay_baseline.requests - before.requests,
      preparation_encoded_bytes: confirmed.tap.encoded_bytes_page_open_to_pcm - before.bytes,
      closure: preparationTrace.findLast((item) => item.event === "preparation_closure_ready") ?? null,
      configuration: preparationTrace.findLast((item) => item.event === "difficulty_configuration_prepared") ?? null,
      attempts: preparationTrace.filter((item) => item.event === "preparation_attempt"),
      retries: preparationTrace.filter((item) => item.event === "preparation_retry"),
      ...confirmed,
    };
  }

  async function runInteractive(primary) {
    const interactiveBaseline = primary.gameplay_baseline;
    const holdAction = (await runtime()).layout?.actions?.find((item) => item.kind === "hold");
    if (!holdAction) throw new Error("7/7/7 layout has no hold action");
    const holdTarget = await waitHittable(`.note-tile[data-action-id="${holdAction.actionId}"]`, 120000);
    const holdAt = { trace: (await trace()).length, probe: (await probe()).length };
    const box = await page.locator(holdTarget.selector).boundingBox();
    const point = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 24) };
    await captureStart(`${label}-hold`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 30, ...point, radiusX: 7, radiusY: 7, force: 1 }] });
    await sleep(500);
    const during = (await trace()).slice(holdAt.trace);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await sleep(900);
    const holdCapture = await captureStop(`${label}-hold`);
    const holdTrace = (await trace()).slice(holdAt.trace);
    const holdPointer = (await probe()).slice(holdAt.probe).filter((item) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(item.event));

    const missAt = { trace: (await trace()).length };
    await captureStart(`${label}-miss`);
    await page.waitForFunction((offset) => window.__MPQA__.trace().slice(offset).some((item) => item.event === "action_missed"), missAt.trace, { timeout: 60000 });
    await sleep(350);
    const missCapture = await captureStop(`${label}-miss`);
    const missTrace = (await trace()).slice(missAt.trace);

    const pausePointer = await rawTap("#control-launcher", 40);
    await page.locator("#control-overlay").waitFor({ state: "visible" });
    const pausedA = await runtime();
    await sleep(650);
    const pausedB = await runtime();
    const continuePointer = await rawTap("#continue-button", 41);
    await page.locator("#control-overlay").waitFor({ state: "hidden" });
    const continued = await runtime();
    const beforeDeltaInputTrace = (await trace()).slice(interactiveBaseline.trace);
    const beforeDelta = {
      requests: requests.length - interactiveBaseline.requests,
      fetch_decode_stretch: beforeDeltaInputTrace.filter((item) => ["resource_request_start", "fetch_start", "decode_start", "tempo_stretch_start"].includes(item.event)),
    };

    await rawTap("#control-launcher", 42);
    await page.locator("#control-overlay").waitFor({ state: "visible" });
    const link = page.locator('[data-difficulty-scope="control"] [data-difficulty-link]');
    if (await link.isChecked()) await link.uncheck();
    const frequency = page.locator('[data-difficulty-scope="control"] [data-difficulty-axis="frequency"]');
    await frequency.focus();
    await page.keyboard.press("ArrowRight");
    const deltaDraft = await difficultyState("control");
    const deltaAt = { trace: (await trace()).length, requests: requests.length };
    await rawTap("#difficulty-apply-button", 43);
    await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.status === "running", null, { timeout: 300000 });
    await page.locator("#control-overlay").waitFor({ state: "hidden", timeout: 60000 });
    const deltaTrace = (await trace()).slice(deltaAt.trace);
    const deltaRuntime = await runtime();
    const afterDeltaBaseline = { trace: (await trace()).length, requests: requests.length };
    const deltaTarget = await waitHittable();
    await captureStart(`${label}-after-delta`);
    const deltaPointer = await rawTap(deltaTarget.selector, 44);
    await sleep(500);
    const deltaCapture = await captureStop(`${label}-after-delta`);
    const afterDeltaTrace = (await trace()).slice(afterDeltaBaseline.trace);
    return {
      hold: {
        action_id: holdAction.actionId,
        pointer: holdPointer,
        started: during.some((item) => item.event === "voice_start_request"),
        released_during_hold: during.some((item) => item.event === "voice_release_request"),
        release: holdTrace.find((item) => item.event === "voice_release_request") ?? null,
        capture: holdCapture,
      },
      miss: {
        event: missTrace.find((item) => item.event === "action_missed") ?? null,
        voice_starts: missTrace.filter((item) => item.event === "voice_start_request"),
        capture: missCapture,
      },
      pause: {
        pointer: pausePointer,
        before: { beat: pausedA.session?.beat, logical_s: pausedA.session?.logicalSeconds },
        after: { beat: pausedB.session?.beat, logical_s: pausedB.session?.logicalSeconds },
        continue_pointer: continuePointer,
        continued_status: continued.session?.status,
      },
      pre_delta_gameplay: beforeDelta,
      delta: {
        draft: deltaDraft,
        requests: requests.length - deltaAt.requests,
        closure: deltaTrace.findLast((item) => item.event === "preparation_closure_ready") ?? null,
        applied: deltaTrace.find((item) => item.event === "difficulty_applied") ?? null,
        request_events: deltaTrace.filter((item) => item.event === "resource_request_start"),
        decode_events: deltaTrace.filter((item) => item.event === "decode_start"),
        runtime_difficulty: deltaRuntime.difficulty,
        tap: { pointer: deltaPointer, capture: deltaCapture },
        post_ready_requests: requests.length - afterDeltaBaseline.requests,
        post_ready_fetch_decode_stretch: afterDeltaTrace.filter((item) => ["resource_request_start", "fetch_start", "decode_start", "tempo_stretch_start"].includes(item.event)),
      },
    };
  }

  async function runAllNine(optionIds, result) {
    for (let index = 0; index < optionIds.length; index += 1) {
      const packageId = optionIds[index];
      const row = { package_id: packageId };
      result.all_nine.push(row);
      try {
      if (index > 0) {
          // Normal entry and a new JS/audio graph; no setup scroll from the previous song.
          target.searchParams.set("cache_bust", `${Date.now()}-song-${index}`);
          const setup = await openSetup();
          if (JSON.stringify(setup.options) !== JSON.stringify(result.setup.options)) throw new Error("catalog options changed");
        }
        await page.locator("#package-select").selectOption(packageId);
        row.setup = await set777("setup");
        row.url = page.url();
        const song = await startAndConfirm(`${label}-song-${index}`);
        const probeSinceReady = (await probe()).filter((event) => event.perf_ms >= song.ready_perf_ms);
        const transportTrace = (await trace()).slice(song.gameplay_baseline.trace);
        Object.assign(row, {
          runtime_package_id: song.runtime.packageId,
          status: song.runtime.session?.status,
          applied: song.runtime.difficulty?.applied?.values,
          preparation_s: song.preparation_s,
          preparation_requests: song.preparation_requests,
          closure: song.closure,
          start_pointer: song.start_pointer,
          tap: song.tap,
          gameplay_requests: requests.slice(song.gameplay_baseline.requests),
          gameplay_fetch_decode_stretch: transportTrace.filter((event) => ["resource_request_start", "fetch_start", "decode_start", "tempo_stretch_start"].includes(event.event)),
          gameplay_observed_audio_decodes: probeSinceReady.filter((event) => event.event === "decode_start"),
        });
      } catch (error) {
        row.error = String(error);
        row.setup_status = await page.locator("#setup-status").textContent({ timeout: 2000 }).catch(() => null);
        await page.screenshot({ path: `${evidenceDir}/${label}-song-${index}-error.png` }).catch(() => {});
      }
      await fs.writeFile(output, `${JSON.stringify(result, null, 2)}\n`, "utf8");
      process.stderr.write(`all-nine ${index + 1}/${optionIds.length} ${packageId}: ${row.error || `running / soloDry=${row.tap.capture.peaks.soloDry}`}\n`);
    }
  }

  const result = {
    schema: "r4d.music-performance.qa.rev7.browser.v1",
    identity: {
      candidate_commit: "b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df",
      staged_tree: "8895d259cd5e11fcefe51c3e88706792c0713b93e2d1415f4a507a06511fc8f1",
      expected_kind: expectedKind,
    },
    scenario,
    profile,
    url: target.href,
    browser: browserVersion,
    network_profile: {
      aggregate_download_bits_per_second: 5000000,
      download_bytes_per_second: throttleBytesPerSecond,
      added_latency_ms: 0,
      injected_packet_loss: 0,
      cache_disabled: true,
    },
    setup: null,
    primary: null,
    interactive: null,
    fault: fault.mode ? fault : null,
    all_nine: null,
    network,
    errors,
    assertions: {},
    verdict: "RUNNING",
    limitations: [
      "Headed desktop Chromium touch emulation is not a physical phone or human two-thumb test.",
      "Browser graph PCM is upstream of the OS mixer, wired headphones, DAC and acoustic path.",
      "The candidate is served from immutable local staging; public HTTPS QA is a separate gate.",
    ],
  };
  if (publicEntryOnly) {
    result.identity = {
      product_commit: "b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df",
      release_commit: "d209adbe48c875ce5af56533aacd5e84f8ec09de",
      public_tree: "13a24fc7b512366087cd89681132b64584abfce90cf0dc44d0bf4c18211f2dc1",
      kind: "public-v011-entry-only",
    };
    result.limitations = [
      "Public HTTPS setup only. Start was not activated; only allowlisted non-media requests may exit the browser.",
      "Closure, PCM, gameplay and post-input network/decode are NOT_RUN. No physical device or acoustic evidence.",
    ];
    result.blocked_public_requests = blockedPublicRequests;
  }

  try {
    const opened = await openSetup();
    const defaultPackage = await page.locator("#package-select").inputValue();
    const initial = await difficultyState("setup");
    const applied777 = await set777("setup");
    const geometry = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    result.setup = { ...opened, default_package: defaultPackage, initial, applied_777: applied777, geometry };

    if (publicEntryOnly) {
      const reach = await naturallyReach("#start-button");
      const changed777 = await difficultyState("setup");
      result.setup.entry = { reach, selected_777_after_swipe: changed777, start_activated: false };
      result.assertions = {
        exact_https_entry: new URL(page.url()).origin === target.origin && new URL(page.url()).pathname === target.pathname,
        nine_distinct_packages_shchedryk_default: new Set(opened.options).size === 9 && defaultPackage === "r4d-music-shchedryk-industrial-rev5-01",
        setup_draft_only_linked_777: changed777.linked && Object.values(changed777.values).every((value) => value === 7),
        natural_start_reach_no_horizontal_overflow: reach.visible && reach.box.width >= 44 && reach.box.height >= 44 && geometry.scrollWidth === geometry.clientWidth,
        no_unexpected_setup_traffic: blockedPublicRequests.every((request) => request.url === `${target.origin}/favicon.ico`),
        no_setup_http_or_page_errors: errors.http.length === 0 && errors.page.length === 0 && errors.console.every((item) => blockedPublicRequests.some((request) => request.url === `${target.origin}/favicon.ico`) && /ERR_BLOCKED_BY_CLIENT/.test(item)) && errors.request.every((item) => item.url === `${target.origin}/favicon.ico` && /ERR_BLOCKED_BY_CLIENT/.test(item.error)),
      };
    } else if (scenario === "all-nine" || scenario === "one-song") {
      const trustedTouch = (events) => events?.some((event) => event.event === "pointerdown" && event.trusted && event.pointer_type === "touch");
      if (scenario === "one-song" && !opened.options.includes(onlySong)) throw new Error("QA_SONG_ID must identify a catalog entry");
      result.all_nine = [];
      const songsToRun = scenario === "one-song" ? [onlySong] : opened.options;
      await runAllNine(songsToRun, result);
      result.assertions = {
        exact_package_coverage: opened.options.length === 9 && result.all_nine.length === songsToRun.length && new Set(result.all_nine.map((item) => item.runtime_package_id)).size === songsToRun.length && result.all_nine.every((item) => item.package_id === item.runtime_package_id),
        every_song_running_pcm: result.all_nine.every((item) => item.status === "running" && item.tap?.capture.peaks.soloDry >= 0.0001 && item.tap.capture.sizes.soloDry > 0 && item.tap.hit?.data?.result === "note" && item.tap.hit?.data?.action_id === item.tap.action_id && item.tap.onset != null),
        every_start_and_tap_trusted: result.all_nine.every((item) => trustedTouch(item.start_pointer) && trustedTouch(item.tap?.pointer)),
        every_song_applied_777: result.all_nine.every((item) => item.applied && Object.values(item.applied).join("/") === "7/7/7"),
        every_song_gameplay_offline: result.all_nine.every((item) => item.gameplay_requests?.length === 0 && item.gameplay_fetch_decode_stretch?.length === 0 && item.gameplay_observed_audio_decodes?.length === 0),
        clean_errors: Object.values(errors).every((items) => items.length === 0),
      };
    } else if (fault.mode === "permanent") {
      const preFault = await setupSnapshot();
      const reach = await naturallyReach("#start-button");
      if (!reach.visible) throw new Error("Start is not naturally reachable");
      const faultTraceAt = (await trace()).length;
      const startPointer = await rawTap("#start-button", 10);
      await page.locator("#preparation-retry").waitFor({ state: "visible", timeout: 140000 });
      const errorElapsedTrace = (await trace()).slice(faultTraceAt);
      const afterError = await setupSnapshot();
      const errorText = await page.locator("#setup-status").textContent();
      fault.restored = true;
      const retryAt = { requests: requests.length, bytes: network.encoded_bytes, time: performance.now() };
      const retryPointer = await rawTap("#preparation-retry", 11);
      const confirmed = await waitPerformanceAndConfirm(retryPointer, `${label}-recovery`);
      const retryTrace = await trace();
      result.primary = {
        start_pointer: startPointer,
        retry_pointer: retryPointer,
        pre_fault_settings: preFault,
        after_error_settings: afterError,
        error_text: errorText,
        pre_retry_attempts: errorElapsedTrace.filter((item) => item.event === "resource_request_start" && item.data?.resource_id === fault.target_url),
        pre_retry_retry_events: errorElapsedTrace.filter((item) => ["preparation_retry", "preparation_exhausted"].includes(item.event)),
        recovery_s: Number(((performance.now() - retryAt.time) / 1000).toFixed(3)),
        recovery_requests: requests.length - retryAt.requests,
        recovery_encoded_bytes: network.encoded_bytes - retryAt.bytes,
        recovery_closure: retryTrace.findLast((item) => item.event === "preparation_closure_ready") ?? null,
        recovery_request_events: retryTrace.filter((item) => item.event === "resource_request_start"),
        recovery_decode_events: retryTrace.filter((item) => item.event === "decode_start"),
        confirmed,
      };
      const expectedFailures = errors.request.filter((item) => item.url === fault.target_url);
      const unexpectedFailures = errors.request.filter((item) => item.url !== fault.target_url);
      result.assertions = {
        exact_three_attempts_before_error: fault.delayed_attempts === 3 && result.primary.pre_retry_attempts.length === 3,
        explicit_retry_after_bounded_failure: /Не удалось подготовить|Подготовка остановлена/i.test(errorText ?? "") && result.primary.retry_pointer.some((event) => event.event === "pointerdown" && event.trusted),
        settings_preserved_without_reload: JSON.stringify(preFault) === JSON.stringify(afterError) && afterError.navigation_count === 1,
        recovery_only_missing_delta: result.primary.recovery_requests === 1 && result.primary.recovery_request_events.length === 1 && result.primary.recovery_decode_events.length === 1 && result.primary.recovery_closure?.data?.reused === 146,
        recovery_running_pcm: result.primary.confirmed.tap.capture.peaks.soloDry > 0 && result.primary.confirmed.tap.hit?.data?.result === "note",
        expected_fault_only: expectedFailures.length >= 3 && unexpectedFailures.length === 0 && errors.console.length === 0 && errors.page.length === 0 && errors.http.length === 0,
      };
    } else {
      const primary = await startAndConfirm(`${label}-tap`);
      result.primary = primary;
      if (scenario === "interactive") result.interactive = await runInteractive(primary);
      const closureData = primary.closure?.data ?? {};
      const unexpectedFailures = errors.request.filter((item) => item.url !== fault.target_url);
      result.assertions = {
        nine_default_shchedryk: result.setup.options.length === 9 && result.setup.default_package === "r4d-music-shchedryk-industrial-rev5-01",
        linked_777: result.setup.applied_777.linked && Object.values(result.setup.applied_777.values).every((value) => value === 7),
        no_horizontal_overflow: geometry.scrollWidth === geometry.clientWidth,
        natural_trusted_start: primary.reach.visible && primary.start_pointer.some((event) => event.event === "pointerdown" && event.trusted && event.pointer_type === "touch"),
        trusted_tap_nonzero_pcm: primary.tap.pointer.some((event) => event.event === "pointerdown" && event.trusted && event.pointer_type === "touch") && primary.tap.hit?.data?.result === "note" && primary.tap.capture.peaks.soloDry > 0,
        page_open_bytes_recorded: primary.tap.encoded_bytes_page_open_to_pcm > 0,
        exact_candidate_closure: expectedKind !== "candidate" || (closureData.total === 147 && closureData.total_bytes === 33493700 && closureData.fetch_concurrency === 4 && closureData.decode_concurrency === 2),
        transient_retry_exact: scenario !== "fault-transient" || (fault.delayed_attempts === 1 && primary.retries.length === 1 && primary.attempts.filter((item) => item.data?.attempt === 2).length >= 1),
        clean_errors: unexpectedFailures.length === 0 && errors.console.length === 0 && errors.page.length === 0 && errors.http.length === 0,
      };
      if (scenario === "interactive") {
        const item = result.interactive;
        result.assertions = {
          ...result.assertions,
          hold_until_cancel_release: item.hold.started && !item.hold.released_during_hold && item.hold.pointer.some((event) => event.event === "pointercancel") && Boolean(item.hold.release),
          miss_silent_backing_live: Boolean(item.miss.event) && item.miss.capture.peaks.soloDry < 0.0001 && item.miss.capture.peaks.accompaniment > 0 && item.miss.voice_starts.length === 0,
          pause_frozen_continue: item.pause.before.beat === item.pause.after.beat && item.pause.before.logical_s === item.pause.after.logical_s && item.pause.continued_status === "running",
          gameplay_zero_network_decode: item.pre_delta_gameplay.requests === 0 && item.pre_delta_gameplay.fetch_decode_stretch.length === 0,
          difficulty_only_delta: item.delta.applied?.data?.change_kind === "rebuild" && item.delta.closure?.data?.reused > 0 && item.delta.request_events.length < item.delta.closure?.data?.total,
          after_delta_gameplay_zero: item.delta.tap.capture.peaks.soloDry > 0 && item.delta.post_ready_requests === 0 && item.delta.post_ready_fetch_decode_stretch.length === 0,
        };
      }
    }
    result.verdict = Object.values(result.assertions).every(Boolean)
      ? (publicEntryOnly ? "PUBLIC_ENTRY_ONLY_PASS" : expectedKind === "control" ? "CONTROL_OBSERVATION_PASS" : "SCENARIO_PASS")
      : "SCENARIO_FAIL";
  } catch (error) {
    result.error = String(error?.stack || error);
    result.verdict = expectedKind === "control" ? "CONTROL_TIMEOUT_OR_FAILURE" : "SCENARIO_FAIL";
  }

  result.network.encoded_bytes = network.encoded_bytes;
  result.fault = fault.mode ? fault : null;
  await page.screenshot({ path: `${evidenceDir}/${label}-final.png`, fullPage: true }).catch(() => {});
  await fs.writeFile(output, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  return result;
}
