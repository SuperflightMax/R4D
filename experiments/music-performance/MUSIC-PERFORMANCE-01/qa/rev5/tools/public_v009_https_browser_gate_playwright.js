async (page) => {
  const candidate = process.env.QA_CANDIDATE;
  const runtimeTree = process.env.QA_RUNTIME_TREE;
  const packageId = process.env.QA_PACKAGE_ID;
  const mode = process.env.QA_MODE || "spot";
  const evidence = process.env.QA_EVIDENCE_DIR;
  const profile = process.env.QA_PROFILE || "390x844";
  const [width, height] = profile.split("x").map(Number);
  const probePath = process.env.QA_PROBE_PATH;
  const base = new URL(process.env.QA_BASE_URL);
  base.searchParams.set("qa", "1");
  base.searchParams.set("qa_candidate", candidate);
  base.searchParams.set("qa_tree_sha256", runtimeTree);
  base.searchParams.set("qa_public_v009", `${Date.now()}-${mode}-${packageId}`);
  const expectedOrigin = "https://superflight.space";
  const expectedPrefix = "/review/r4d/music-performance-01/v009/";
  const requests = [];
  const errors = { console: [], page: [], request: [], http: [] };
  page.on("request", (request) => {
    const parsed = new URL(request.url());
    requests.push({ url: request.url(), scheme: parsed.protocol, origin: parsed.origin, path: parsed.pathname, type: request.resourceType() });
  });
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

  async function rawTapPoint(x, y, id) {
    const before = (await probe()).length;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y, radiusX: 7, radiusY: 7, force: 1 }] });
    await sleep(50);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(50);
    return (await probe()).slice(before).filter((item) => ["pointerdown", "pointerup", "pointercancel"].includes(item.event));
  }

  async function rawTap(selector, id) {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`missing box for ${selector}`);
    return rawTapPoint(box.x + box.width / 2, box.y + Math.min(box.height / 2, 26), id);
  }

  async function rawSwipe(id) {
    const x = width / 2;
    const fromY = height - 75;
    const toY = Math.max(120, height * 0.32);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y: fromY, radiusX: 8, radiusY: 8, force: 1 }] });
    for (let step = 1; step <= 8; step += 1) {
      const y = fromY + ((toY - fromY) * step) / 8;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id, x, y, radiusX: 8, radiusY: 8, force: 1 }] });
      await sleep(18);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(120);
    return { from_y: fromY, to_y: toY };
  }

  async function naturallyReach(selector) {
    const swipes = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const box = await page.locator(selector).boundingBox();
      if (box && box.y >= 0 && box.y + box.height <= height) return { visible: true, box, swipes };
      swipes.push(await rawSwipe(800 + attempt));
    }
    const box = await page.locator(selector).boundingBox();
    return { visible: Boolean(box && box.y >= 0 && box.y + box.height <= height), box, swipes };
  }

  async function waitHittable(selector = '.note-tile[data-state="pending"]', timeout = 30000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const count = await page.locator(selector).count();
      for (let index = 0; index < count; index += 1) {
        const tile = page.locator(selector).nth(index);
        const box = await tile.boundingBox();
        if (!box) continue;
        const point = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 24) };
        const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest?.(".note-tile")?.dataset?.actionId ?? null, point);
        const actionId = await tile.getAttribute("data-action-id");
        if (hit === actionId) return { selector: `.note-tile[data-action-id="${actionId}"]`, actionId };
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

  await page.goto(base.href, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator("#setup-view").waitFor({ state: "visible" });
  await page.waitForFunction(() => document.querySelectorAll("#package-select option").length === 9, null, { timeout: 45000 });
  const options = await page.locator("#package-select option").evaluateAll((items) => items.map((item) => ({ value: item.value, text: item.textContent })));
  const defaultPackage = await page.locator("#package-select").inputValue();
  await page.locator("#package-select").selectOption(packageId);
  const reach = await naturallyReach("#start-button");
  if (!reach.visible) throw new Error("Start is not naturally reachable");
  if (mode === "interactive" || packageId.endsWith("western-rev5-01")) await page.screenshot({ path: `${evidence}/${profile}-setup.png`, fullPage: true });

  const preparationTraceAt = (await trace()).length;
  const preparationRequestsAt = requests.length;
  const startPointer = await rawTap("#start-button", 10);
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 240000 });
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.status === "running", null, { timeout: 45000 });
  const preparedRuntime = await runtime();
  const preparationTrace = (await trace()).slice(preparationTraceAt);
  const prepared = {
    selected_package: packageId,
    runtime_song_id: preparationTrace.find((item) => item.event === "transport_start")?.data?.song_id ?? null,
    start_pointer: startPointer,
    requests: requests.length - preparationRequestsAt,
    resource_ready: preparationTrace.filter((item) => item.event === "resource_ready").length,
    decode_start: preparationTrace.filter((item) => item.event === "decode_start").length,
    session_status: preparedRuntime.session?.status,
  };
  if (mode === "interactive" || packageId.endsWith("western-rev5-01")) await page.screenshot({ path: `${evidence}/${profile}-performance.png` });

  const result = {
    schema: "r4d.music-performance.rev5.public-v009-browser.v1",
    candidate_commit: candidate,
    runtime_tree: runtimeTree,
    mode,
    profile,
    package_id: packageId,
    url: base.href,
    setup: { option_count: options.length, option_ids: options.map((item) => item.value), default_package: defaultPackage, start_reachability: reach },
    prepared,
    interactive: null,
    requests: null,
    errors,
    assertions: {},
    limitations: [
      "Headed desktop Chromium touch emulation is not a physical Android phone.",
      "Browser graph PCM is upstream of the OS mixer, wired headphones, DAC and acoustic path.",
    ],
  };

  if (mode === "interactive") {
    const postInputBaseline = { requests: requests.length, trace: (await trace()).length };
    const tapTarget = await waitHittable();
    const tapTraceAt = (await trace()).length;
    const tapProbeAt = (await probe()).length;
    await captureStart("public-v009-tap");
    const tapPointer = await rawTap(tapTarget.selector, 20);
    await sleep(550);
    const tapCapture = await captureStop("public-v009-tap");
    const tapTrace = (await trace()).slice(tapTraceAt);
    const tapProbe = (await probe()).slice(tapProbeAt);
    const pointer = tapProbe.find((item) => item.event === "pointerdown");
    const onset = tapProbe.find((item) => item.event === "solo_signal_onset" && (!pointer || item.audio_s >= pointer.audio_s));

    const holdAction = (await runtime()).layout?.actions?.find((item) => item.kind === "hold");
    if (!holdAction) throw new Error("interactive package has no hold action");
    const holdTarget = await waitHittable(`.note-tile[data-action-id="${holdAction.actionId}"]`, 30000);
    const holdTraceAt = (await trace()).length;
    const holdProbeAt = (await probe()).length;
    const holdBox = await page.locator(holdTarget.selector).boundingBox();
    if (!holdBox) throw new Error("hold tile has no box");
    const holdPoint = { x: holdBox.x + holdBox.width / 2, y: holdBox.y + Math.min(holdBox.height / 2, 24) };
    await captureStart("public-v009-hold");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 30, ...holdPoint, radiusX: 7, radiusY: 7, force: 1 }] });
    await sleep(450);
    const duringHoldTrace = (await trace()).slice(holdTraceAt);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await sleep(120);
    const holdCapture = await captureStop("public-v009-hold");
    const holdTrace = (await trace()).slice(holdTraceAt);
    const holdPointer = (await probe()).slice(holdProbeAt).filter((item) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(item.event));

    const missTraceAt = (await trace()).length;
    await page.waitForFunction((offset) => window.__MPQA__.trace().slice(offset).some((item) => item.event === "action_missed"), missTraceAt, { timeout: 30000 });
    const missEvent = (await trace()).slice(missTraceAt).find((item) => item.event === "action_missed") ?? null;
    await captureStart("public-v009-after-miss");
    await sleep(650);
    const missCapture = await captureStop("public-v009-after-miss");
    const afterMissTrace = (await trace()).slice(missTraceAt);
    const postInputTrace = (await trace()).slice(postInputBaseline.trace);
    result.interactive = {
      tap: {
        action_id: tapTarget.actionId,
        pointer: tapPointer,
        hit: tapTrace.find((item) => item.event === "hit_resolved") ?? null,
        voice_starts: tapTrace.filter((item) => item.event === "voice_start_request"),
        capture: tapCapture,
        browser_pcm_onset: onset ?? null,
        same_clock_pointer_to_pcm_ms: pointer && onset ? Number(((onset.audio_s - pointer.audio_s) * 1000).toFixed(3)) : null,
      },
      hold: {
        action_id: holdAction.actionId,
        pointer: holdPointer,
        during_has_start: duringHoldTrace.some((item) => item.event === "voice_start_request"),
        during_has_release: duringHoldTrace.some((item) => item.event === "voice_release_request"),
        release: holdTrace.find((item) => item.event === "voice_release_request") ?? null,
        capture: holdCapture,
      },
      miss: {
        event: missEvent,
        capture_after: missCapture,
        voice_starts_after: afterMissTrace.filter((item) => item.event === "voice_start_request"),
      },
      post_input_requests: requests.length - postInputBaseline.requests,
      post_input_fetch_decode: postInputTrace.filter((item) => ["resource_request_start", "fetch_start", "decode_start", "tempo_stretch_start"].includes(item.event)),
    };
  }

  const externalRequests = requests.filter((item) => item.scheme === "http:" || item.scheme === "https:");
  const unexpectedRequests = externalRequests.filter((item) => item.scheme !== "https:" || item.origin !== expectedOrigin || !item.path.startsWith(expectedPrefix));
  const forbiddenRequestUrls = requests.filter((item) => /localhost|127\.0\.0\.1|__private-astra__|privateAstraOverlay|file:/i.test(item.url));
  result.requests = {
    total: requests.length,
    external: externalRequests.length,
    schemes: [...new Set(requests.map((item) => item.scheme))].sort(),
    unexpected: unexpectedRequests,
    forbidden: forbiddenRequestUrls,
  };
  result.assertions = {
    nine_options_default_shchedryk: result.setup.option_count === 9 && result.setup.default_package === "r4d-music-shchedryk-industrial-rev5-01",
    package_selected_and_loaded: prepared.runtime_song_id === packageId && prepared.session_status === "running" && prepared.resource_ready > 0 && prepared.decode_start > 0,
    natural_start_trusted_touch: reach.visible && startPointer.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch"),
    requests_expected_https_origin: unexpectedRequests.length === 0 && forbiddenRequestUrls.length === 0,
    clean_errors: Object.values(errors).every((items) => items.length === 0),
    ...(mode === "interactive" ? {
      moving_plaque_trusted_hit_pcm: result.interactive.tap.pointer.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch") && result.interactive.tap.hit?.data?.result === "note" && result.interactive.tap.capture.peaks.soloDry > 0 && result.interactive.tap.capture.sizes.soloDry > 0,
      hold_active_until_cancel_release: result.interactive.hold.during_has_start && !result.interactive.hold.during_has_release && result.interactive.hold.pointer.some((item) => item.event === "pointercancel") && Boolean(result.interactive.hold.release),
      miss_silent_solo_backing_live: Boolean(result.interactive.miss.event) && result.interactive.miss.capture_after.peaks.soloDry < 0.0001 && result.interactive.miss.capture_after.peaks.accompaniment > 0 && result.interactive.miss.voice_starts_after.length === 0,
      post_input_zero_request_fetch_decode: result.interactive.post_input_requests === 0 && result.interactive.post_input_fetch_decode.length === 0,
    } : {}),
  };
  return result;
}
