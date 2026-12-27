async (page) => {
  const fs = process.getBuiltinModule("fs/promises");
  const candidate = "85df24186a757120337520798ba2a65723ce6de4";
  const stagedTree = "175b0e345b04bce693a762d7c1406edf56f05957a17a226ea78999652ff021be";
  const profile = process.env.QA_PROFILE;
  const [width, height] = profile.split("x").map(Number);
  const evidence = process.env.QA_EVIDENCE_DIR;
  const output = process.env.QA_OUTPUT;
  const probePath = process.env.QA_PROBE_PATH;
  const preparationTimeoutMs = Number(process.env.QA_PREPARATION_TIMEOUT_MS || 600000);
  const target = new URL("https://superflight.space/review/r4d/music-performance-01/v010/");
  target.searchParams.set("qa", "1");
  target.searchParams.set("qa_candidate", candidate);
  target.searchParams.set("qa_tree_sha256", stagedTree);
  target.searchParams.set("qa_public_v010", `${Date.now()}-${profile}`);

  const requests = [];
  const errors = { console: [], page: [], request: [], http: [] };
  page.on("request", (request) => requests.push({ url: request.url(), type: request.resourceType() }));
  page.on("requestfailed", (request) => errors.request.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" }));
  page.on("pageerror", (error) => errors.page.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.console.push(message.text()); });
  page.on("response", (response) => { if (response.status() >= 400) errors.http.push({ status: response.status(), url: response.url() }); });

  await page.addInitScript({ path: probePath });
  await page.setViewportSize({ width, height });
  const cdp = await page.context().newCDPSession(page);
  const sleep = (ms) => page.waitForTimeout(ms);
  const trace = () => page.evaluate(() => window.__MPQA__.trace());
  const probe = () => page.evaluate(() => window.__MPQACapture.events);
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));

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
    const toY = Math.max(115, height * 0.29);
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
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const box = await page.locator(selector).boundingBox();
      if (box && box.y >= 0 && box.y + box.height <= height) return { visible: true, box, swipes };
      swipes.push(await rawSwipe(700 + attempt));
    }
    const box = await page.locator(selector).boundingBox();
    return { visible: Boolean(box && box.y >= 0 && box.y + box.height <= height), box, swipes };
  }

  async function difficultyState(scope) {
    return page.evaluate((wanted) => {
      const block = document.querySelector(`[data-difficulty-scope="${wanted}"]`);
      return {
        linked: block.querySelector("[data-difficulty-link]").checked,
        values: Object.fromEntries([...block.querySelectorAll("[data-difficulty-axis]")].map((input) => [input.dataset.difficultyAxis, Number(input.value)])),
        metrics: Object.fromEntries([...block.querySelectorAll("[data-difficulty-metrics]")].map((node) => [node.dataset.difficultyMetrics, node.textContent.trim()])),
        state: block.querySelector("[data-difficulty-state]")?.textContent.trim() ?? null,
      };
    }, scope);
  }

  async function waitHittable(selector = '.note-tile[data-state="pending"]', timeout = 90000) {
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

  async function captureStart(label) {
    await resetPeaks();
    await page.evaluate((name) => window.__MPQACapture.startCapture(name), label);
  }

  async function captureStop(label) {
    const sizes = await page.evaluate((name) => window.__MPQACapture.stopCapture(name), label);
    const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
    await page.evaluate((name) => window.__MPQACapture.captures.delete(name), label);
    return { sizes, peaks };
  }

  const loadStarted = Date.now();
  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 180000 });
  const domContentLoadedSeconds = (Date.now() - loadStarted) / 1000;
  await page.locator("#setup-view").waitFor({ state: "visible", timeout: 60000 });
  await page.waitForFunction(() => document.querySelectorAll("#package-select option").length === 9, null, { timeout: 60000 });
  const optionIds = await page.locator("#package-select option").evaluateAll((items) => items.map((item) => item.value));
  const defaultPackage = await page.locator("#package-select").inputValue();
  const initial = await difficultyState("setup");
  const geometry = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));

  const frequency = page.locator('[data-difficulty-scope="setup"] [data-difficulty-axis="frequency"]');
  await frequency.focus();
  await page.keyboard.press("ArrowRight");
  const linked = await difficultyState("setup");
  await rawTap('[data-difficulty-scope="setup"] [data-difficulty-link]', 1);
  const finger = page.locator('[data-difficulty-scope="setup"] [data-difficulty-axis="fingerWork"]');
  await finger.focus();
  await page.keyboard.press("ArrowRight");
  const unlinked = await difficultyState("setup");
  await rawTap('[data-difficulty-scope="setup"] [data-difficulty-link]', 2);
  const relinked = await difficultyState("setup");

  const reach = await naturallyReach("#start-button");
  if (!reach.visible) throw new Error("Start not naturally reachable");
  await page.screenshot({ path: `${evidence}/${profile}-setup.png`, fullPage: true });
  const prepareAt = { requests: requests.length, trace: (await trace()).length, time: Date.now() };
  const startPointer = await rawTap("#start-button", 10);
  try {
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: preparationTimeoutMs });
  } catch (error) {
    const partialTrace = (await trace()).slice(prepareAt.trace);
    const failure = {
      schema: "r4d.music-performance.qa.rev6.public-v010-browser-preparation-failure.v1",
      candidate_commit: candidate,
      public_tree_sha256: stagedTree,
      profile,
      url: target.href,
      preparation_timeout_ms: preparationTimeoutMs,
      preparation_elapsed_s: (Date.now() - prepareAt.time) / 1000,
      preparation_requests: requests.length - prepareAt.requests,
      preparation_resource_ready: partialTrace.filter((item) => item.event === "resource_ready").length,
      preparation_decode_start: partialTrace.filter((item) => item.event === "decode_start").length,
      start_pointer: startPointer,
      errors,
      error: String(error),
      verdict: "PREPARATION_TIMEOUT",
    };
    await page.screenshot({ path: `${evidence}/${profile}-preparation-timeout.png`, fullPage: true });
    await fs.writeFile(output, `${JSON.stringify(failure, null, 2)}\n`, "utf8");
    throw error;
  }
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.status === "running", null, { timeout: 60000 });
  const preparationSeconds = (Date.now() - prepareAt.time) / 1000;
  const preparedRuntime = await runtime();
  const preparationTrace = (await trace()).slice(prepareAt.trace);
  await page.screenshot({ path: `${evidence}/${profile}-performance.png` });

  const baseline = { requests: requests.length, trace: (await trace()).length };
  const tapTarget = await waitHittable();
  const tapAt = { trace: (await trace()).length, probe: (await probe()).length };
  await captureStart(`v010-tap-${profile}`);
  const tapPointer = await rawTap(tapTarget.selector, 20);
  await sleep(600);
  const tapCapture = await captureStop(`v010-tap-${profile}`);
  const tapTrace = (await trace()).slice(tapAt.trace);
  const tapProbe = (await probe()).slice(tapAt.probe);
  const pointer = tapProbe.find((item) => item.event === "pointerdown");
  const onset = tapProbe.find((item) => item.event === "solo_signal_onset" && (!pointer || item.audio_s >= pointer.audio_s));

  const holdAction = (await runtime()).layout?.actions?.find((item) => item.kind === "hold");
  if (!holdAction) throw new Error("default layout has no hold action");
  const holdTarget = await waitHittable(`.note-tile[data-action-id="${holdAction.actionId}"]`, 120000);
  const holdAt = { trace: (await trace()).length, probe: (await probe()).length };
  const holdBox = await page.locator(holdTarget.selector).boundingBox();
  const holdPoint = { x: holdBox.x + holdBox.width / 2, y: holdBox.y + Math.min(holdBox.height / 2, 24) };
  await captureStart(`v010-hold-${profile}`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 30, ...holdPoint, radiusX: 7, radiusY: 7, force: 1 }] });
  await sleep(500);
  const duringHold = (await trace()).slice(holdAt.trace);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(180);
  const holdCapture = await captureStop(`v010-hold-${profile}`);
  const holdTrace = (await trace()).slice(holdAt.trace);
  const holdPointer = (await probe()).slice(holdAt.probe).filter((item) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(item.event));

  const missAt = (await trace()).length;
  await page.waitForFunction((offset) => window.__MPQA__.trace().slice(offset).some((item) => item.event === "action_missed"), missAt, { timeout: 60000 });
  const missEvent = (await trace()).slice(missAt).find((item) => item.event === "action_missed") ?? null;
  await captureStart(`v010-miss-${profile}`);
  await sleep(650);
  const missCapture = await captureStop(`v010-miss-${profile}`);
  const missTrace = (await trace()).slice(missAt);

  const pausePointer = await rawTap("#control-launcher", 40);
  await page.locator("#control-overlay").waitFor({ state: "visible" });
  const pausedA = await runtime();
  await sleep(650);
  const pausedB = await runtime();
  const continuePointer = await rawTap("#continue-button", 41);
  await page.locator("#control-overlay").waitFor({ state: "hidden" });
  const continued = await runtime();
  await page.screenshot({ path: `${evidence}/${profile}-after-continue.png` });

  const postInputTrace = (await trace()).slice(baseline.trace);
  const unexpectedOrigins = requests.filter((item) => {
    const parsed = new URL(item.url);
    return ["http:", "https:"].includes(parsed.protocol) && (parsed.protocol !== "https:" || parsed.hostname !== "superflight.space");
  });
  const result = {
    schema: "r4d.music-performance.qa.rev6.public-v010-browser.v1",
    candidate_commit: candidate,
    public_tree_sha256: stagedTree,
    profile,
    url: target.href,
    load: {
      dom_content_loaded_s: domContentLoadedSeconds,
      preparation_s: preparationSeconds,
      preparation_requests: requests.length - prepareAt.requests,
      preparation_resource_ready: preparationTrace.filter((item) => item.event === "resource_ready").length,
      preparation_decode_start: preparationTrace.filter((item) => item.event === "decode_start").length,
    },
    setup: { option_ids: optionIds, default_package: defaultPackage, initial, linked, unlinked, relinked, geometry, reach, start_pointer: startPointer },
    prepared: {
      package_id: preparedRuntime.packageId,
      applied: preparedRuntime.difficulty?.applied,
      actions: preparedRuntime.layout?.actions?.length,
      source_attacks: preparedRuntime.layout?.sourceAttackCount,
      achieved_facts: preparedRuntime.layout?.achievedFacts,
    },
    tap: {
      action_id: tapTarget.actionId,
      pointer: tapPointer,
      hit: tapTrace.find((item) => item.event === "hit_resolved") ?? null,
      capture: tapCapture,
      onset: onset ?? null,
      same_clock_pointer_to_pcm_ms: pointer && onset ? Number(((onset.audio_s - pointer.audio_s) * 1000).toFixed(3)) : null,
    },
    hold: {
      action_id: holdAction.actionId,
      pointer: holdPointer,
      during_start: duringHold.some((item) => item.event === "voice_start_request"),
      during_release: duringHold.some((item) => item.event === "voice_release_request"),
      release: holdTrace.find((item) => item.event === "voice_release_request") ?? null,
      capture: holdCapture,
    },
    miss: {
      event: missEvent,
      capture: missCapture,
      voice_starts_after: missTrace.filter((item) => item.event === "voice_start_request"),
    },
    pause: {
      pointer: pausePointer,
      before: { beat: pausedA.session?.beat, logical_s: pausedA.session?.logicalSeconds },
      after: { beat: pausedB.session?.beat, logical_s: pausedB.session?.logicalSeconds },
      continue_pointer: continuePointer,
      continued_status: continued.session?.status,
    },
    post_input_requests: requests.length - baseline.requests,
    post_input_fetch_decode: postInputTrace.filter((item) => ["resource_request_start", "fetch_start", "decode_start", "tempo_stretch_start"].includes(item.event)),
    unexpected_origins: unexpectedOrigins,
    errors,
    assertions: {},
    limitations: [
      "Headed desktop Chromium touch emulation is not a physical phone or human two-thumb test.",
      "Browser graph PCM is upstream of the OS mixer, wired headphones, DAC and acoustic path.",
      "Preparation duration is recorded separately and is not itself a byte or functional failure.",
    ],
  };
  result.assertions = {
    nine_default_shchedryk: optionIds.length === 9 && defaultPackage === "r4d-music-shchedryk-industrial-rev5-01",
    no_horizontal_overflow: geometry.scrollWidth === geometry.clientWidth,
    linked_axis_change_real: Object.values(linked.values).every((value) => value === 6) && linked.metrics.frequency !== initial.metrics.frequency && linked.metrics.fingerWork !== initial.metrics.fingerWork && linked.metrics.tempo !== initial.metrics.tempo,
    unlinked_axis_change_real: unlinked.values.frequency === 6 && unlinked.values.fingerWork === 7 && unlinked.values.tempo === 6 && unlinked.metrics.fingerWork !== linked.metrics.fingerWork,
    relink_last_manual: Object.values(relinked.values).every((value) => value === 7),
    start_trusted_touch: reach.visible && startPointer.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch"),
    applied_achieved_real: preparedRuntime.difficulty?.applied?.values?.frequency > 5 && preparedRuntime.layout?.actions?.length > 0 && preparedRuntime.layout?.achievedFacts != null,
    trusted_plaque_pcm: tapPointer.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch") && result.tap.hit?.data?.result === "note" && tapCapture.peaks.soloDry > 0 && tapCapture.sizes.soloDry > 0,
    hold_until_pointerup_release: duringHold.some((item) => item.event === "voice_start_request") && !duringHold.some((item) => item.event === "voice_release_request") && holdPointer.some((item) => item.event === "pointerup") && Boolean(result.hold.release),
    miss_silent_backing_live: Boolean(missEvent) && missCapture.peaks.soloDry < 0.0001 && missCapture.peaks.accompaniment > 0 && result.miss.voice_starts_after.length === 0,
    pause_frozen_continue: result.pause.before.beat === result.pause.after.beat && result.pause.before.logical_s === result.pause.after.logical_s && result.pause.continued_status === "running",
    post_input_zero_request_fetch_decode: result.post_input_requests === 0 && result.post_input_fetch_decode.length === 0,
    expected_https_origin_only: unexpectedOrigins.length === 0,
    clean_errors: Object.values(errors).every((items) => items.length === 0),
  };
  await fs.writeFile(output, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  return result;
}
