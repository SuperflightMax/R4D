async (page) => {
  const fs = process.getBuiltinModule("fs/promises");
  const candidate = process.env.QA_CANDIDATE;
  const stagedTree = process.env.QA_STAGED_TREE;
  const probePath = process.env.QA_PROBE_PATH;
  const evidence = process.env.QA_EVIDENCE_DIR;
  const output = process.env.QA_OUTPUT;
  const profile = process.env.QA_PROFILE || "320x700";
  const mode = process.env.QA_MODE || "interactive";
  const [width, height] = profile.split("x").map(Number);
  const target = new URL(process.env.QA_BASE_URL || "http://127.0.0.1:8876/");
  target.searchParams.set("qa", "1");
  target.searchParams.set("qa_candidate", candidate);
  target.searchParams.set("qa_tree_sha256", stagedTree);
  target.searchParams.set("qa_scenario", `rev6-${mode}-${profile}`);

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
    await sleep(60);
    return (await probe()).slice(before).filter((item) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(item.event));
  }

  async function rawTap(selector, id, holdMs = 45, cancel = false) {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`missing box for ${selector}`);
    return rawTapPoint(box.x + box.width / 2, box.y + Math.min(box.height / 2, 26), id, holdMs, cancel);
  }

  async function rawSwipe(id) {
    const x = width / 2;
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
    return { fromY, toY };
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

  async function waitHittable(selector = '.note-tile[data-state="pending"]', timeout = 45000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const tiles = page.locator(selector);
      const count = await tiles.count();
      for (let index = 0; index < count; index += 1) {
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

  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator("#setup-view").waitFor({ state: "visible" });
  await page.waitForFunction(() => document.querySelectorAll("#package-select option").length === 9, null, { timeout: 45000 });
  const optionIds = await page.locator("#package-select option").evaluateAll((items) => items.map((item) => item.value));
  const defaultPackage = await page.locator("#package-select").inputValue();
  const initialDifficulty = await difficultyState("setup");
  const setupGeometry = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));

  const setupFrequency = page.locator('[data-difficulty-scope="setup"] [data-difficulty-axis="frequency"]');
  await setupFrequency.focus();
  await page.keyboard.press("ArrowRight");
  const linkedChanged = await difficultyState("setup");
  await page.locator('[data-difficulty-scope="setup"] [data-difficulty-link]').uncheck();
  const setupFinger = page.locator('[data-difficulty-scope="setup"] [data-difficulty-axis="fingerWork"]');
  await setupFinger.focus();
  await page.keyboard.press("ArrowRight");
  const unlinkedChanged = await difficultyState("setup");
  await page.locator('[data-difficulty-scope="setup"] [data-difficulty-link]').check();
  const relinked = await difficultyState("setup");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#package-select option").length === 9, null, { timeout: 45000 });
  const reloadDraft = await difficultyState("setup");

  const reach = await naturallyReach("#start-button");
  if (!reach.visible) throw new Error("Start is not naturally reachable");
  await page.screenshot({ path: `${evidence}/${profile}-setup.png`, fullPage: true });
  const prepareAt = { requests: requests.length, trace: (await trace()).length };
  const startPointer = await rawTap("#start-button", 10);
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 240000 });
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.status === "running", null, { timeout: 45000 });
  const preparedRuntime = await runtime();
  const prepareTrace = (await trace()).slice(prepareAt.trace);
  const prepared = {
    requests: requests.length - prepareAt.requests,
    resourceReady: prepareTrace.filter((item) => item.event === "resource_ready").length,
    decodeStart: prepareTrace.filter((item) => item.event === "decode_start").length,
    startPointer,
    layoutActions: preparedRuntime.layout?.actions?.length ?? 0,
    layoutSourceAttacks: preparedRuntime.layout?.sourceAttackCount ?? 0,
    difficulty: preparedRuntime.difficulty,
  };
  await page.screenshot({ path: `${evidence}/${profile}-performance.png` });

  const result = {
    schema: "r4d.music-performance.rev6.exact-candidate-browser.v1",
    candidate_commit: candidate,
    staged_tree_sha256: stagedTree,
    profile,
    mode,
    url: target.href,
    setup: {
      option_ids: optionIds,
      default_package: defaultPackage,
      initial_difficulty: initialDifficulty,
      linked_changed: linkedChanged,
      unlinked_changed: unlinkedChanged,
      relinked,
      reload_draft: reloadDraft,
      reachability: reach,
      geometry: setupGeometry,
    },
    prepared,
    interactive: null,
    errors,
    assertions: {},
    limitations: [
      "Headed desktop Chromium touch emulation is not a physical phone or human two-thumb evidence.",
      "Browser graph PCM is upstream of the OS mixer, wired headphones, DAC and acoustic path.",
    ],
  };

  if (mode === "interactive") {
    const postInputBaseline = { requests: requests.length, trace: (await trace()).length };
    const tapTarget = await waitHittable();
    const tapAt = { trace: (await trace()).length, probe: (await probe()).length };
    await captureStart(`rev6-tap-${profile}`);
    const tapPointer = await rawTap(tapTarget.selector, 20);
    await sleep(600);
    const tapCapture = await captureStop(`rev6-tap-${profile}`);
    const tapTrace = (await trace()).slice(tapAt.trace);
    const tapProbe = (await probe()).slice(tapAt.probe);
    const pointer = tapProbe.find((item) => item.event === "pointerdown");
    const onset = tapProbe.find((item) => item.event === "solo_signal_onset" && (!pointer || item.audio_s >= pointer.audio_s));

    const holdAction = (await runtime()).layout?.actions?.find((item) => item.kind === "hold");
    if (!holdAction) throw new Error("default rev6 layout has no hold action");
    const holdTarget = await waitHittable(`.note-tile[data-action-id="${holdAction.actionId}"]`, 90000);
    const holdAt = { trace: (await trace()).length, probe: (await probe()).length };
    const holdBox = await page.locator(holdTarget.selector).boundingBox();
    const holdPoint = { x: holdBox.x + holdBox.width / 2, y: holdBox.y + Math.min(holdBox.height / 2, 24) };
    await captureStart(`rev6-hold-${profile}`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 30, ...holdPoint, radiusX: 7, radiusY: 7, force: 1 }] });
    await sleep(500);
    const holdDuring = (await trace()).slice(holdAt.trace);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await sleep(180);
    const holdCapture = await captureStop(`rev6-hold-${profile}`);
    const holdTrace = (await trace()).slice(holdAt.trace);
    const holdPointer = (await probe()).slice(holdAt.probe).filter((item) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(item.event));

    const missAt = (await trace()).length;
    await page.waitForFunction((offset) => window.__MPQA__.trace().slice(offset).some((item) => item.event === "action_missed"), missAt, { timeout: 45000 });
    const missEvent = (await trace()).slice(missAt).find((item) => item.event === "action_missed") ?? null;
    await captureStart(`rev6-after-miss-${profile}`);
    await sleep(650);
    const missCapture = await captureStop(`rev6-after-miss-${profile}`);
    const missTrace = (await trace()).slice(missAt);

    const pausePointer = await rawTap("#control-launcher", 40);
    await page.locator("#control-overlay").waitFor({ state: "visible" });
    const pausedA = await runtime();
    await sleep(650);
    const pausedB = await runtime();
    const controlInitial = await difficultyState("control");
    const controlLink = page.locator('[data-difficulty-scope="control"] [data-difficulty-link]');
    if (await controlLink.isChecked()) await controlLink.uncheck();
    const tempoSlider = page.locator('[data-difficulty-scope="control"] [data-difficulty-axis="tempo"]');
    await tempoSlider.focus();
    await page.keyboard.press("ArrowRight");
    const tempoDraft = await difficultyState("control");
    const applyTraceAt = (await trace()).length;
    await rawTap("#difficulty-apply-button", 41);
    await page.waitForFunction(() => !document.querySelector("#continue-button")?.disabled, null, { timeout: 240000 });
    const tempoApplyTrace = (await trace()).slice(applyTraceAt);
    const afterTempoApply = await runtime();
    const continuePointer = await rawTap("#continue-button", 42);
    await page.locator("#control-overlay").waitFor({ state: "hidden" });
    const continued = await runtime();

    const postInputTrace = (await trace()).slice(postInputBaseline.trace);
    result.interactive = {
      tap: {
        action_id: tapTarget.actionId,
        pointer: tapPointer,
        hit: tapTrace.find((item) => item.event === "hit_resolved") ?? null,
        voice_starts: tapTrace.filter((item) => item.event === "voice_start_request"),
        capture: tapCapture,
        onset: onset ?? null,
        same_clock_pointer_to_pcm_ms: pointer && onset ? Number(((onset.audio_s - pointer.audio_s) * 1000).toFixed(3)) : null,
      },
      hold: {
        action_id: holdAction.actionId,
        pointer: holdPointer,
        during_start: holdDuring.some((item) => item.event === "voice_start_request"),
        during_release: holdDuring.some((item) => item.event === "voice_release_request"),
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
        control_initial: controlInitial,
        tempo_draft: tempoDraft,
        after_apply: afterTempoApply.difficulty,
        apply_events: tempoApplyTrace.filter((item) => ["difficulty_applied", "tempo_stretch_start", "tempo_stretch_end", "transport_restart"].includes(item.event)),
        continue_pointer: continuePointer,
        continued: { status: continued.session?.status, beat: continued.session?.beat, logical_s: continued.session?.logicalSeconds },
      },
      post_input_requests: requests.length - postInputBaseline.requests,
      post_input_fetch_decode_stretch: postInputTrace.filter((item) => ["resource_request_start", "fetch_start", "decode_start", "tempo_stretch_start"].includes(item.event)),
    };
    await page.screenshot({ path: `${evidence}/${profile}-after-continue.png` });
  } else {
    const pausePointer = await rawTap("#control-launcher", 50);
    await page.locator("#control-overlay").waitFor({ state: "visible" });
    const pausedA = await runtime();
    await sleep(500);
    const pausedB = await runtime();
    const continuePointer = await rawTap("#continue-button", 51);
    await page.locator("#control-overlay").waitFor({ state: "hidden" });
    result.interactive = {
      pause: {
        pointer: pausePointer,
        before: { beat: pausedA.session?.beat, logical_s: pausedA.session?.logicalSeconds },
        after: { beat: pausedB.session?.beat, logical_s: pausedB.session?.logicalSeconds },
        continue_pointer: continuePointer,
      },
    };
  }

  result.assertions = {
    nine_songs_default_shchedryk: optionIds.length === 9 && defaultPackage === "r4d-music-shchedryk-industrial-rev5-01",
    viewport_no_horizontal_overflow: setupGeometry.scrollWidth === setupGeometry.clientWidth,
    linked_changes_all_axes: Object.values(linkedChanged.values).every((value) => value === 6),
    unlinked_changes_one_axis: unlinkedChanged.values.frequency === 6 && unlinkedChanged.values.fingerWork === 7 && unlinkedChanged.values.tempo === 6,
    relink_uses_last_manual: Object.values(relinked.values).every((value) => value === 7),
    draft_persists_reload: Object.values(reloadDraft.values).every((value) => value === 7),
    natural_start_trusted_touch: reach.visible && startPointer.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch"),
    layout_has_real_actions: prepared.layoutActions > 0 && prepared.layoutSourceAttacks >= prepared.layoutActions,
    pause_frozen: result.interactive.pause.before.beat === result.interactive.pause.after.beat && result.interactive.pause.before.logical_s === result.interactive.pause.after.logical_s,
    clean_errors: Object.values(errors).every((items) => items.length === 0),
    ...(mode === "interactive" ? {
      moving_plaque_trusted_hit_pcm: result.interactive.tap.pointer.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch") && result.interactive.tap.hit?.data?.result === "note" && result.interactive.tap.capture.peaks.soloDry > 0 && result.interactive.tap.capture.sizes.soloDry > 0,
      hold_active_until_cancel_release: result.interactive.hold.during_start && !result.interactive.hold.during_release && result.interactive.hold.pointer.some((item) => item.event === "pointercancel") && Boolean(result.interactive.hold.release),
      miss_silent_solo_backing_live: Boolean(result.interactive.miss.event) && result.interactive.miss.capture.peaks.soloDry < 0.0001 && result.interactive.miss.capture.peaks.accompaniment > 0 && result.interactive.miss.voice_starts_after.length === 0,
      tempo_only_apply_no_restart: result.interactive.pause.apply_events.some((item) => item.event === "difficulty_applied" && item.data?.change_kind === "tempo-only" && item.data?.restart_count === 0 && item.data?.pitch_preserved === true) && !result.interactive.pause.apply_events.some((item) => item.event === "transport_restart"),
      continue_running: result.interactive.pause.continued.status === "running",
      post_input_no_request_fetch_decode_stretch: result.interactive.post_input_requests === 0 && result.interactive.post_input_fetch_decode_stretch.length === 0,
    } : {}),
  };
  await fs.writeFile(output, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  return result;
}
