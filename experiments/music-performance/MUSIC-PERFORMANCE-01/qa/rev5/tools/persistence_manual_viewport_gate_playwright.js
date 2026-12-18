async (page) => {
  const candidate = process.env.QA_CANDIDATE;
  const runtimeTree = process.env.QA_RUNTIME_TREE;
  const evidence = process.env.QA_EVIDENCE_DIR;
  const probePath = process.env.QA_PROBE_PATH;
  if (!probePath) throw new Error("QA_PROBE_PATH must point to qa/tools/browser-probe-rev1.js");
  if (!/^[a-f0-9]{40}$/.test(candidate ?? "") || !/^[a-f0-9]{40}$/.test(runtimeTree ?? "")) throw new Error("exact candidate identity required");
  const overlayUrl = `http://127.0.0.1:8895/?privateAstraOverlay=1&qa=1&qa_candidate=${candidate}&qa_tree_sha256=${runtimeTree}&qa_scenario=rev5-persistence-manual`;
  const publicUrl = `http://127.0.0.1:8895/?qa=1&qa_candidate=${candidate}&qa_tree_sha256=${runtimeTree}&qa_scenario=rev5-public-boundary`;
  const ids = {
    a: "r4d-music-shchedryk-industrial-rev5-01",
    b: "r4d-music-jingle-western-rev5-01",
  };
  const result = {
    schema: "r4d.music-performance.rev5.persistence-manual-browser.v1",
    candidate_commit: candidate,
    runtime_tree: runtimeTree,
    viewport: { width: 320, height: 700 },
    overlay_catalog: null,
    persistence: null,
    trusted_realtime: null,
    system_background: null,
    manual_step: null,
    public_boundary: null,
    old_controls: [],
    assertions: {},
    console_errors: [],
    page_errors: [],
    request_failures: [],
    http_errors: [],
    limitations: [
      "Desktop headed Chromium touch emulation is not a physical phone or two-thumb comfort evidence.",
      "Manual-step evidence is logical; acoustic output is proved separately by realtime browser PCM.",
    ],
  };
  const requests = [];
  page.on("request", (request) => requests.push({ type: request.resourceType(), scheme: new URL(request.url()).protocol }));
  page.on("requestfailed", (request) => result.request_failures.push({ type: request.resourceType(), error: request.failure()?.errorText ?? "unknown" }));
  page.on("response", (response) => { if (response.status() >= 400) result.http_errors.push({ status: response.status(), type: response.request().resourceType() }); });
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  await page.addInitScript({ path: probePath });
  await page.setViewportSize({ width: 320, height: 700 });
  const cdp = await page.context().newCDPSession(page);
  const sleep = (ms) => page.waitForTimeout(ms);
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const trace = () => page.evaluate(() => window.__MPQA__.trace());

  async function rawTapPoint(x, y, id) {
    const at = await page.evaluate(() => window.__MPQACapture.events.length);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y, radiusX: 6, radiusY: 6, force: 1 }] });
    await sleep(45);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(35);
    return page.evaluate((start) => window.__MPQACapture.events.slice(start).filter((item) => item.event.startsWith("pointer")), at);
  }
  async function rawTap(selector, id) {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`no box ${selector}`);
    return rawTapPoint(box.x + box.width / 2, box.y + box.height / 2, id);
  }
  async function naturallyReach(selector, id) {
    const swipes = [];
    for (let index = 0; index < 3; index += 1) {
      const state = await page.locator(selector).evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, height: rect.height, visible: rect.top >= 0 && rect.bottom <= innerHeight };
      });
      if (state.visible) return { swipes, final: state };
      const x = 160;
      const fromY = 620;
      const toY = 230;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: id + index, x, y: fromY, radiusX: 6, radiusY: 6, force: 1 }] });
      for (let step = 1; step <= 6; step += 1) {
        const y = fromY + ((toY - fromY) * step) / 6;
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id: id + index, x, y, radiusX: 6, radiusY: 6, force: 1 }] });
        await sleep(20);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await sleep(120);
      swipes.push({ fromY, toY });
    }
    throw new Error(`${selector} was not naturally reachable within three swipes`);
  }
  async function waitHittable(timeout = 20000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const tiles = page.locator('.note-tile[data-state="pending"]');
      for (let index = 0; index < await tiles.count(); index += 1) {
        const tile = tiles.nth(index);
        const box = await tile.boundingBox();
        if (!box) continue;
        const point = { x: box.x + box.width / 2, y: box.y + Math.min(24, box.height / 2) };
        const id = await tile.getAttribute("data-action-id");
        const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest?.(".note-tile")?.dataset?.actionId ?? null, point);
        if (hit === id) return { id, point };
      }
      await sleep(20);
    }
    throw new Error("no hittable tile");
  }
  async function openControl(id) {
    await rawTap("#control-launcher", id);
    await page.locator("#control-overlay").waitFor({ state: "visible" });
  }
  async function endAttempt() {
    await page.locator('[data-control-tab="game"]').click();
    await page.locator("#end-attempt-button").click();
    await page.locator("#setup-view").waitFor({ state: "visible" });
  }
  async function setSetupBpm(value) {
    await page.locator("#manual-tempo-input").fill(String(value));
    await page.locator("#manual-tempo-input").dispatchEvent("input");
  }

  await page.goto(overlayUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !document.querySelector("#package-select")?.disabled);
  const overlayOptions = await page.locator("#package-select option").evaluateAll((items) => items.map((item) => item.value));
  const setupMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    startRect: document.querySelector("#start-button").getBoundingClientRect().toJSON(),
    defaultPackage: document.querySelector("#package-select").value,
  }));
  result.overlay_catalog = { options: overlayOptions, setup: setupMetrics };
  await page.screenshot({ path: `${evidence}/320x700-overlay-setup.png`, fullPage: true });

  await page.locator("#package-select").selectOption(ids.a);
  await setSetupBpm(130);
  await page.locator("#package-select").selectOption(ids.b);
  await setSetupBpm(146);
  await page.locator("#package-select").selectOption(ids.a);
  const restoredA = Number(await page.locator("#manual-tempo-input").inputValue());
  await page.locator("#package-select").selectOption(ids.b);
  const restoredB = Number(await page.locator("#manual-tempo-input").inputValue());
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !document.querySelector("#package-select")?.disabled);
  const reloadPackage = await page.locator("#package-select").inputValue();
  const reloadBpm = Number(await page.locator("#manual-tempo-input").inputValue());
  result.persistence = { restored_a_bpm: restoredA, restored_b_bpm: restoredB, reload_package: reloadPackage, reload_bpm: reloadBpm };

  await page.locator("#package-select").selectOption(ids.a);
  result.persistence.start_reachability = await naturallyReach("#start-button", 80);
  const startPointer = await rawTap("#start-button", 100);
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 180000 });
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.beat >= 0, null, { timeout: 30000 });
  const realtimeTarget = await waitHittable();
  const realTraceAt = (await trace()).length;
  const realPointer = await rawTapPoint(realtimeTarget.point.x, realtimeTarget.point.y, 101);
  await sleep(500);
  const realTrace = (await trace()).slice(realTraceAt);
  const realHit = realTrace.find((item) => item.event === "hit_resolved") ?? null;
  result.trusted_realtime = {
    start_pointer: startPointer,
    note_pointer: realPointer,
    action_id: realtimeTarget.id,
    hit: realHit,
    solo_pcm_peak: await page.evaluate(() => window.__MPQACapture.peaks.soloDry),
  };

  const beforeBackground = await runtime();
  const backgroundTraceAt = (await trace()).length;
  const other = await page.context().newPage();
  await other.goto("about:blank");
  await other.bringToFront();
  await sleep(500);
  const hiddenState = await page.evaluate(() => ({ hidden: document.hidden, visibility: document.visibilityState }));
  await other.close();
  await page.bringToFront();
  await sleep(250);
  const afterBackground = await runtime();
  const interruptedVisible = await page.locator("#interrupted-overlay").isVisible();
  let backgroundResume = null;
  if (interruptedVisible) {
    backgroundResume = await rawTap("#interrupt-continue-button", 102);
    await sleep(250);
  }
  result.system_background = {
    before: { status: beforeBackground.session?.status, beat: beforeBackground.session?.beat },
    hidden_state: hiddenState,
    after: { status: afterBackground.session?.status, beat: afterBackground.session?.beat },
    interrupted_visible: interruptedVisible,
    resume_pointer: backgroundResume,
    events: (await trace()).slice(backgroundTraceAt).filter((item) => ["visibility_change", "audio_interruption", "system_continue"].includes(item.event)),
  };

  await openControl(103);
  await page.locator('[data-control-tab="qa"]').click();
  await page.locator("#qa-enter-button").click();
  await page.locator("#qa-reset-button").click();
  await page.locator("#qa-delta-input").fill("300");
  await page.locator("#qa-delta-button").click();
  const stepBase = await runtime();
  const firstTwo = stepBase.layout.actions.slice(0, 2);
  const buttons = firstTwo.map((item) => page.locator(`[data-qa-lane="${item.lane}"]`));
  const boxes = [await buttons[0].boundingBox(), await buttons[1].boundingBox()];
  const points = boxes.map((box, index) => ({ id: 201 + index, x: box.x + box.width / 2, y: box.y + box.height / 2, radiusX: 5, radiusY: 5, force: 1 }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [points[0]] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points });
  const twoHeld = await runtime();
  await page.locator("#qa-frame-button").click();
  await page.locator("#qa-delta-input").fill("250");
  await page.locator("#qa-delta-button").click();
  await page.locator("#qa-next-button").click();
  const advanced = await runtime();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [points[1]] });
  const oneHeld = await runtime();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  const released = await runtime();
  const manualTrace = await trace();
  const manualHits = manualTrace.filter((item) => item.event === "hit_resolved" && String(item.data?.pointer_id ?? "").startsWith("qa:"));
  result.manual_step = {
    base: stepBase.manualStep,
    two_held: twoHeld.manualStep,
    advanced: advanced.manualStep,
    one_held: oneHeld.manualStep,
    released: released.manualStep,
    realtime_action: realHit?.data?.action_id ?? null,
    manual_actions: manualHits.map((item) => item.data?.action_id),
    note: "Manual step advances the same logical session and never claims realtime acoustic playback.",
  };
  await page.screenshot({ path: `${evidence}/320x700-manual-step.png`, fullPage: true });
  await page.locator("#qa-exit-button").click();
  await endAttempt();

  await page.goto(publicUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !document.querySelector("#package-select")?.disabled);
  const publicOptions = await page.locator("#package-select option").evaluateAll((items) => items.map((item) => item.value));
  result.public_boundary = {
    options: publicOptions,
    private_route_not_requested: !requests.some((item) => item.private),
    horizontal_overflow: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
  };
  await page.screenshot({ path: `${evidence}/320x700-ordinary-setup.png`, fullPage: true });

  const controls = [
    ["r4d-music-mountain-king-rev2-slice-01", 24],
    ["r4d-music-rondo-alla-turca-rev2-01", 53],
    ["r4d-music-wellerman-rev2-01", 23],
  ];
  for (const [id, expected] of controls) {
    await page.locator("#package-select").selectOption(id);
    await naturallyReach("#start-button", 300 + expected);
    await rawTap("#start-button", 300 + expected);
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 120000 });
    await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.beat >= 0, null, { timeout: 30000 });
    const snapshot = await runtime();
    const target = await waitHittable();
    const requestAt = requests.length;
    await page.evaluate(() => { for (const name of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[name] = 0; });
    const pointer = await rawTapPoint(target.point.x, target.point.y, 400 + expected);
    await sleep(500);
    result.old_controls.push({
      package_id: id,
      actions: snapshot.layout.actions.length,
      expected_actions: expected,
      pointer,
      solo_pcm_peak: await page.evaluate(() => window.__MPQACapture.peaks.soloDry),
      post_input_requests: requests.slice(requestAt).length,
    });
    await openControl(500 + expected);
    await endAttempt();
  }

  result.assertions = {
    overlay_nine_default_shchedryk: overlayOptions.length === 9 && setupMetrics.defaultPackage === ids.a,
    viewport_no_horizontal_overflow: setupMetrics.scrollWidth === setupMetrics.clientWidth,
    persistence_a_b_a_reload: restoredA === 130 && restoredB === 146 && reloadPackage === ids.b && reloadBpm === 146,
    realtime_trusted_tap_pcm: realPointer.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch") && result.trusted_realtime.solo_pcm_peak > 0,
    system_background_distinct: hiddenState.hidden === true && interruptedVisible && result.system_background.events.some((item) => item.event === "audio_interruption"),
    manual_two_contacts: twoHeld.manualStep?.session?.activePointerCount === 2,
    manual_contacts_survive_steps: advanced.manualStep?.session?.activePointerCount === 2,
    manual_independent_release: oneHeld.manualStep?.session?.activePointerCount === 1 && released.manualStep?.session?.activePointerCount === 0,
    manual_step_does_not_synthesize_extra_hits: manualHits.length === 2,
    ordinary_catalog_exact_three: publicOptions.length === 3 && publicOptions.every((id) => !id.includes("rev5")),
    old_controls_24_53_23_pcm: result.old_controls.length === 3 && result.old_controls.every((item) => item.actions === item.expected_actions && item.solo_pcm_peak > 0 && item.post_input_requests === 0),
    clean_errors: result.console_errors.length === 0 && result.page_errors.length === 0 && result.request_failures.length === 0 && result.http_errors.length === 0,
  };
  return result;
}
