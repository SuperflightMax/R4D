async (page) => {
  const specs = {
    "r4d-music-shchedryk-industrial-rev5-01": { actions: 67, holds: 2, min: 86, def: 108, max: 130, duration: 84.871293 },
    "r4d-music-jingle-western-rev5-01": { actions: 85, holds: 0, min: 98, def: 122, max: 146, duration: 64.354218 },
    "r4d-music-mozart-power-rev5-01": { actions: 128, holds: 0, min: 124, def: 155, max: 186, duration: 101.128367 },
    "r4d-music-mozart-orchestra-rev5-01": { actions: 128, holds: 0, min: 101, def: 126, max: 151, duration: 124.433787 },
    "r4d-music-jingle-swing-rev5-01": { actions: 64, holds: 1, min: 134, def: 168, max: 202, duration: 59.826621 },
    "r4d-music-dog-waltz-polka-rev5-01": { actions: 44, holds: 0, min: 89, def: 111, max: 133, duration: 51.637823 },
  };
  const packageId = process.env.QA_PACKAGE_ID;
  const spec = specs[packageId];
  if (!spec) throw new Error(`unknown QA_PACKAGE_ID ${packageId}`);
  const candidate = process.env.QA_CANDIDATE;
  const runtimeTree = process.env.QA_RUNTIME_TREE;
  if (!/^[a-f0-9]{40}$/.test(candidate ?? "") || !/^[a-f0-9]{40}$/.test(runtimeTree ?? "")) {
    throw new Error("QA_CANDIDATE and QA_RUNTIME_TREE must be exact Git object ids");
  }
  const probePath = process.env.QA_PROBE_PATH;
  if (!probePath) throw new Error("QA_PROBE_PATH must point to qa/tools/browser-probe-rev1.js");
  const evidence = process.env.QA_EVIDENCE_DIR;
  const profile = process.env.QA_PROFILE || "390x844";
  const [width, height] = profile.split("x").map(Number);
  const deliveryMode = process.env.QA_DELIVERY_MODE || "private";
  const target = new URL(process.env.QA_BASE_URL || "http://127.0.0.1:8895/");
  if (deliveryMode === "private") target.searchParams.set("privateAstraOverlay", "1");
  target.searchParams.set("qa", "1");
  target.searchParams.set("qa_candidate", candidate);
  target.searchParams.set("qa_tree_sha256", runtimeTree);
  target.searchParams.set("qa_scenario", `rev5-full-six-${packageId}`);
  const url = target.href;
  const result = {
    schema: "r4d.music-performance.rev5.private-browser-level.v1",
    candidate_commit: candidate,
    runtime_tree: runtimeTree,
    package_id: packageId,
    delivery_mode: deliveryMode,
    profile,
    browser: null,
    setup: null,
    prepared: null,
    layout: null,
    hands_off: null,
    trusted_tap: null,
    pause_bpm_continue: null,
    previews: [],
    empty_and_miss: null,
    holds: [],
    completion: null,
    replay: null,
    assertions: {},
    console_errors: [],
    page_errors: [],
    request_failures: [],
    http_errors: [],
    limitations: [
      "Headed desktop Chromium with trusted CDP touch is not a physical Android phone or a two-thumb comfort test.",
      "Browser graph capture is before the OS mixer, wired headphones, DAC and acoustic path.",
      "No transient browser recording bytes are copied into Git; only PCM peaks, recorder sizes and trace facts are retained.",
    ],
  };

  const requests = [];
  const responses = [];
  page.on("request", (request) => requests.push({ type: request.resourceType(), scheme: new URL(request.url()).protocol }));
  page.on("response", (response) => {
    responses.push({ status: response.status(), type: response.request().resourceType(), scheme: new URL(response.url()).protocol });
    if (response.status() >= 400) result.http_errors.push({ status: response.status(), type: response.request().resourceType() });
  });
  page.on("requestfailed", (request) => result.request_failures.push({ type: request.resourceType(), error: request.failure()?.errorText ?? "unknown" }));
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });

  await page.addInitScript({ path: probePath });
  await page.setViewportSize({ width, height });
  const cdp = await page.context().newCDPSession(page);
  const sleep = (ms) => page.waitForTimeout(ms);
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const trace = () => page.evaluate(() => window.__MPQA__.trace());
  const probe = () => page.evaluate(() => window.__MPQACapture.events);

  async function rawTapPoint(x, y, id) {
    const startAt = await probe().then((items) => items.length);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y, radiusX: 6, radiusY: 6, force: 1 }] });
    await sleep(45);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(30);
    return (await probe()).slice(startAt).filter((item) => ["pointerdown", "pointerup", "pointercancel"].includes(item.event));
  }

  async function rawTap(selector, id) {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`no box for ${selector}`);
    return rawTapPoint(box.x + box.width / 2, box.y + box.height / 2, id);
  }

  async function rawSwipe(x, fromY, toY, id) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y: fromY, radiusX: 8, radiusY: 8, force: 1 }] });
    for (let step = 1; step <= 8; step += 1) {
      const y = fromY + ((toY - fromY) * step) / 8;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id, x, y, radiusX: 8, radiusY: 8, force: 1 }] });
      await sleep(18);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(120);
  }

  async function naturallyReach(selector) {
    const swipes = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const box = await page.locator(selector).boundingBox();
      if (box && box.y >= 0 && box.y + box.height <= height) return { swipes, box, visible: true };
      await rawSwipe(width / 2, height - 80, Math.max(120, height * 0.32), 900 + attempt);
      swipes.push({ from_y: height - 80, to_y: Math.max(120, height * 0.32) });
    }
    const box = await page.locator(selector).boundingBox();
    return { swipes, box, visible: Boolean(box && box.y >= 0 && box.y + box.height <= height) };
  }

  async function rawHold(selector, id, durationMs, cancel = false) {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`no box for hold ${selector}`);
    const x = box.x + box.width / 2;
    const y = box.y + Math.min(box.height / 2, 24);
    const startAt = await probe().then((items) => items.length);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y, radiusX: 6, radiusY: 6, force: 1 }] });
    await sleep(durationMs);
    await cdp.send("Input.dispatchTouchEvent", { type: cancel ? "touchCancel" : "touchEnd", touchPoints: [] });
    await sleep(60);
    return (await probe()).slice(startAt).filter((item) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(item.event));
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
        if (hit === actionId) return { selector: `.note-tile[data-action-id="${actionId}"]`, actionId, point };
      }
      await sleep(20);
    }
    throw new Error(`no hittable tile for ${selector}`);
  }

  async function resetPeaks() {
    await page.evaluate(() => { for (const name of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[name] = 0; });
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

  async function openControl(id) {
    const events = await rawTap("#control-launcher", id);
    await page.locator("#control-overlay").waitFor({ state: "visible", timeout: 10000 });
    return events;
  }

  async function continueFromControl(id) {
    await page.locator("#continue-button").waitFor({ state: "visible" });
    await page.waitForFunction(() => !document.querySelector("#continue-button")?.disabled, null, { timeout: 180000 });
    const events = await rawTap("#continue-button", id);
    await page.locator("#control-overlay").waitFor({ state: "hidden", timeout: 10000 });
    return events;
  }

  async function chooseTab(name) {
    await page.locator(`[data-control-tab="${name}"]`).click();
    await page.locator(`[data-control-panel="${name}"]`).waitFor({ state: "visible" });
  }

  async function setBpm(bpm) {
    const before = (await trace()).length;
    await page.locator("#control-bpm").fill(String(bpm));
    await page.locator("#control-bpm").dispatchEvent("change");
    await page.waitForFunction(() => !document.querySelector("#continue-button")?.disabled, null, { timeout: 240000 });
    const events = (await trace()).slice(before);
    return {
      bpm,
      stretches: events.filter((item) => item.event === "tempo_stretch_start" || item.event === "tempo_stretch_end"),
      fetches: events.filter((item) => item.event === "resource_request_start" || item.event === "fetch_start"),
      decodes: events.filter((item) => item.event === "decode_start"),
      feedback: await page.locator("#snapshot-feedback").textContent(),
    };
  }

  async function preview(kind, id) {
    const reach = await naturallyReach(`[data-preview="${kind}"]`);
    if (!reach.visible) throw new Error(`preview ${kind} is not naturally reachable`);
    await resetPeaks();
    const before = (await trace()).length;
    const label = `${packageId}-${kind}`;
    await page.evaluate((name) => window.__MPQACapture.startCapture(name), label);
    await rawTap(`[data-preview="${kind}"]`, id);
    await sleep(750);
    await rawTap(`[data-preview="${kind}"]`, id + 1000);
    const capture = await captureStop(label);
    const events = (await trace()).slice(before);
    return {
      kind,
      reach,
      capture,
      start: events.find((item) => item.event === "preview_start") ?? null,
      stop: events.find((item) => item.event === "preview_stop") ?? null,
    };
  }

  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.locator("#setup-view").waitFor({ state: "visible" });
  await page.waitForFunction(() => !document.querySelector("#package-select")?.disabled, null, { timeout: 30000 });
  const initialSetupStatus = await page.locator("#setup-status").textContent();
  const options = await page.locator("#package-select option").evaluateAll((items) => items.map((item) => ({ value: item.value, text: item.textContent })));
  await page.locator("#package-select").selectOption(packageId);
  result.browser = { user_agent: await page.evaluate(() => navigator.userAgent), providers: await page.evaluate(() => window.__MPQA__.providers()) };
  result.setup = {
    option_count: options.length,
    selected: await page.locator("#package-select").inputValue(),
    default_before_select: options[0]?.value ?? null,
    initial_status: initialSetupStatus,
    status: await page.locator("#setup-status").textContent(),
    start_reachability: await naturallyReach("#start-button"),
  };
  await page.screenshot({ path: `${evidence}/${profile}-setup.png`, fullPage: true });

  const prepareTraceAt = (await trace()).length;
  const prepareRequestAt = requests.length;
  const startEvents = await rawTap("#start-button", 10);
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 180000 });
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.beat >= 0, null, { timeout: 30000 });
  const startTrace = (await trace()).slice(prepareTraceAt);
  const initial = await runtime();
  result.prepared = {
    start_pointer: startEvents,
    requests: requests.slice(prepareRequestAt).length,
    http_responses: responses.slice(prepareRequestAt).filter((item) => item.status === 200).length,
    resource_ready: startTrace.filter((item) => item.event === "resource_ready").length,
    decode_count: startTrace.filter((item) => item.event === "decode_start").length,
    ui_ready: startTrace.find((item) => item.event === "ui_resources_ready") ?? null,
    transport_start: startTrace.find((item) => item.event === "transport_start") ?? null,
  };
  result.layout = {
    source_attacks: initial.layout?.sourceAttackCount,
    actions: initial.layout?.actions?.length,
    holds: initial.layout?.actions?.filter((item) => item.kind === "hold").length,
    hidden_solo: initial.layout?.actions?.filter((item) => item.hiddenSolo).length,
    hands: initial.layout?.achievedFacts?.hands,
    identity: initial.appliedLayoutIdentity,
    facts: initial.layout?.achievedFacts,
  };
  await page.screenshot({ path: `${evidence}/${profile}-performance.png` });

  await captureStart(`${packageId}-hands-off`);
  await sleep(900);
  result.hands_off = await captureStop(`${packageId}-hands-off`);

  const tile = await waitHittable();
  const tapTraceAt = (await trace()).length;
  const tapProbeAt = (await probe()).length;
  const tapRequestAt = requests.length;
  await captureStart(`${packageId}-tap`);
  // Re-read the moving plaque box immediately before dispatch. Reusing the
  // earlier hit-test point can miss a fast plaque after normal browser work.
  const tapEvents = await rawTap(tile.selector, 20);
  await sleep(500);
  const tapCapture = await captureStop(`${packageId}-tap`);
  const tapTrace = (await trace()).slice(tapTraceAt);
  const tapProbe = (await probe()).slice(tapProbeAt);
  const pointer = tapProbe.find((item) => item.event === "pointerdown");
  const onset = tapProbe.find((item) => item.event === "solo_signal_onset" && (!pointer || item.audio_s >= pointer.audio_s));
  result.trusted_tap = {
    action_id: tile.actionId,
    pointer_events: tapEvents,
    hit: tapTrace.find((item) => item.event === "hit_resolved") ?? null,
    voice_starts: tapTrace.filter((item) => item.event === "voice_start_request"),
    browser_pcm_onset: onset ?? null,
    same_clock_pointer_to_pcm_ms: pointer && onset ? Number(((onset.audio_s - pointer.audio_s) * 1000).toFixed(3)) : null,
    capture: tapCapture,
    requests_after_input: requests.slice(tapRequestAt).length,
    fetch_decode_stretch_after_input: tapTrace.filter((item) => ["resource_request_start", "fetch_start", "decode_start", "tempo_stretch_start"].includes(item.event)),
  };

  const pauseTraceAt = (await trace()).length;
  const pauseEvents = await openControl(30);
  const controlSoundState = await page.locator("#control-sound-state").textContent();
  const pausedA = await runtime();
  await sleep(600);
  const pausedB = await runtime();
  await chooseTab("sound");
  result.previews.push(await preview("reference", 40));
  result.previews.push(await preview("solo", 41));
  result.previews.push(await preview("accompaniment", 42));
  result.previews.push(await preview("together", 43));
  await chooseTab("game");
  const slow = await setBpm(spec.min);
  const slowContinue = await continueFromControl(50);
  await sleep(900);
  const slowRuntime = await runtime();
  await openControl(51);
  const fast = await setBpm(spec.max);
  const fastContinue = await continueFromControl(52);
  const pauseTrace = (await trace()).slice(pauseTraceAt);
  result.pause_bpm_continue = {
    pause_pointer: pauseEvents,
    control_sound_state: controlSoundState,
    frozen: {
      before: { beat: pausedA.session?.beat, logical_s: pausedA.session?.logicalSeconds },
      after: { beat: pausedB.session?.beat, logical_s: pausedB.session?.logicalSeconds },
    },
    slow,
    slow_continue_pointer: slowContinue,
    slow_runtime: { bpm: slowRuntime.session?.bpm, beat: slowRuntime.session?.beat },
    fast,
    fast_continue_pointer: fastContinue,
    resume_events: pauseTrace.filter((item) => ["astra_phrase_resume", "intentional_pause", "intentional_continue", "bpm_replanned"].includes(item.event)),
    resumed_voice_starts: pauseTrace.filter((item) => item.event === "voice_start_request"),
  };

  const postBaseline = { requests: requests.length, trace: (await trace()).length };
  const holdActions = (await runtime()).layout?.actions?.filter((item) => item.kind === "hold") ?? [];
  for (let index = 0; index < holdActions.length; index += 1) {
    const action = holdActions[index];
    const target = await waitHittable(`.note-tile[data-action-id="${action.actionId}"]`, Math.min(120000, Math.max(30000, spec.duration * 1000)));
    const before = (await trace()).length;
    const events = await rawHold(target.selector, 70 + index, 420, index % 2 === 1);
    const holdTrace = (await trace()).slice(before);
    result.holds.push({
      action_id: action.actionId,
      mode: index % 2 === 1 ? "pointercancel" : "pointerup",
      pointer_events: events,
      hit: holdTrace.find((item) => item.event === "hit_resolved") ?? null,
      release: holdTrace.find((item) => item.event === "voice_release_request") ?? null,
    });
  }

  const emptyPoint = await page.locator("#playfield").evaluate((field) => {
    const box = field.getBoundingClientRect();
    // Stay inside the playfield but outside the inset lane plaques. Centered
    // candidates can become occupied while a falling plaque moves between the
    // hit-test and the trusted CDP touch dispatch.
    const candidates = [[0.01, 0.5], [0.99, 0.5], [0.5, 0.01], [0.5, 0.99]];
    for (const [xr, yr] of candidates) {
      const x = box.left + box.width * xr;
      const y = box.top + box.height * yr;
      if (!document.elementFromPoint(x, y)?.closest?.(".note-tile")) return { x, y };
    }
    return null;
  });
  if (!emptyPoint) throw new Error("no empty playfield point");
  await sleep(300);
  const emptyTraceAt = (await trace()).length;
  await captureStart(`${packageId}-empty`);
  const emptyEvents = await rawTapPoint(emptyPoint.x, emptyPoint.y, 60);
  await sleep(500);
  const emptyCapture = await captureStop(`${packageId}-empty`);
  const emptyTrace = (await trace()).slice(emptyTraceAt);
  await sleep(3500);
  await captureStart(`${packageId}-miss`);
  await sleep(800);
  const missCapture = await captureStop(`${packageId}-miss`);
  result.empty_and_miss = {
    empty_pointer: emptyEvents,
    empty_capture: emptyCapture,
    empty_voice_starts: emptyTrace.filter((item) => item.event === "voice_start_request"),
    miss_capture: missCapture,
  };

  await captureStart(`${packageId}-full-tail`);
  await page.locator("#summary-view").waitFor({ state: "visible", timeout: Math.ceil((spec.duration / (spec.max / spec.def) + 35) * 1000) });
  const fullCapture = await captureStop(`${packageId}-full-tail`);
  const finalTrace = await trace();
  result.completion = {
    capture: fullCapture,
    transport_stop: [...finalTrace].reverse().find((item) => item.event === "transport_stop") ?? null,
    run_end: [...finalTrace].reverse().find((item) => item.event === "run_end") ?? null,
    summary: {
      played: await page.locator("#summary-played").textContent(),
      missed: await page.locator("#summary-missed").textContent(),
      timing: await page.locator("#summary-timing").textContent(),
      holds: await page.locator("#summary-holds").textContent(),
    },
  };
  await page.screenshot({ path: `${evidence}/${profile}-summary.png`, fullPage: true });

  const replayRequestAt = requests.length;
  const replayTraceAt = (await trace()).length;
  const replayEvents = await rawTap("#restart-button", 90);
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 180000 });
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.status === "running", null, { timeout: 30000 });
  const replayRuntime = await runtime();
  await openControl(91);
  await page.locator("#end-attempt-button").click();
  await page.locator("#setup-view").waitFor({ state: "visible" });
  result.replay = {
    pointer_events: replayEvents,
    status: replayRuntime.session?.status,
    bpm: replayRuntime.session?.bpm,
    requests: requests.slice(replayRequestAt).length,
    fetch_decode: (await trace()).slice(replayTraceAt).filter((item) => ["resource_request_start", "fetch_start", "decode_start"].includes(item.event)),
  };

  const postInputTrace = (await trace()).slice(postBaseline.trace);
  result.assertions = {
    nine_options: result.setup.option_count === 9,
    default_shchedryk: result.setup.default_before_select === "r4d-music-shchedryk-industrial-rev5-01",
    exact_action_count: result.layout.actions === spec.actions && result.layout.source_attacks === spec.actions,
    exact_hold_count: result.layout.holds === spec.holds,
    no_hidden_solo: result.layout.hidden_solo === 0,
    hands_off_initial_lead_has_no_solo: result.hands_off.peaks.soloDry < 0.0001,
    hands_off_solo_silent: result.hands_off.peaks.soloDry < 0.0001,
    trusted_tap: result.trusted_tap.pointer_events.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch"),
    tap_solo_pcm: result.trusted_tap.capture.peaks.soloDry > 0 && result.trusted_tap.capture.sizes.soloDry > 0,
    tap_no_fetch_decode_stretch: result.trusted_tap.fetch_decode_stretch_after_input.length === 0 && result.trusted_tap.requests_after_input === 0,
    pause_frozen: result.pause_bpm_continue.frozen.before.beat === result.pause_bpm_continue.frozen.after.beat && result.pause_bpm_continue.frozen.before.logical_s === result.pause_bpm_continue.frozen.after.logical_s,
    slow_fast_pitch_preserving: [slow, fast].every((item) => item.stretches.some((event) => event.event === "tempo_stretch_end" && event.data?.pitch_preserved === true && event.data?.stretched_resources > 0) && item.fetches.length === 0 && item.decodes.length === 0),
    playback_rate_one: postInputTrace.filter((item) => item.event === "voice_start_request").every((item) => item.data?.playback_rate === 1 || item.data?.method === "manual-step-logical"),
    preview_four_aligned: result.previews.length === 4 && result.previews.every((item) => item.start?.data?.separate_transport === true && item.start?.data?.playback_rate === 1 && item.capture.peaks.mix > 0),
    empty_no_solo_pcm: result.empty_and_miss.empty_capture.peaks.soloDry < 0.0001 && result.empty_and_miss.empty_voice_starts.length === 0,
    miss_no_solo_backing_continues: result.empty_and_miss.miss_capture.peaks.soloDry < 0.0001 && result.empty_and_miss.miss_capture.peaks.accompaniment > 0,
    hold_contract: result.holds.length === spec.holds && result.holds.every((item) => item.hit && item.release),
    full_tail_complete: result.completion.transport_stop?.data?.reason === "complete" && result.completion.capture.peaks.accompaniment > 0 && result.completion.capture.sizes.mix > 0,
    replay_reuses_prepared: result.replay.status === "running" && result.replay.requests === 0 && result.replay.fetch_decode.length === 0,
    replay_preserves_selected_bpm: result.replay.bpm === spec.max,
    post_input_request_events_zero: requests.slice(postBaseline.requests).length === 0,
    post_input_fetch_decode_zero: !postInputTrace.some((item) => ["resource_request_start", "fetch_start", "decode_start"].includes(item.event)),
    clean_errors: result.console_errors.length === 0 && result.page_errors.length === 0 && result.request_failures.length === 0 && result.http_errors.length === 0,
    delivery_label_honest: deliveryMode !== "public" || (
      result.setup.initial_status.includes("PUBLIC v009 CANDIDATE")
      && result.pause_bpm_continue.control_sound_state.includes("public Review derivative")
      && result.pause_bpm_continue.control_sound_state.includes("слуховая приёмка не заявлена")
    ),
  };
  return result;
}
