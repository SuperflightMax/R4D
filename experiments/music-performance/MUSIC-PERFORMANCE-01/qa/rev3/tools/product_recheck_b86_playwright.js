async (page) => {
  const candidate = "b86ec81716bea9d7f46e003980ec440f57aae97c";
  const treeSha256 = "7c6a90965f893e6f13fabd53bc5387829076ccd64a96cca72b02813c9e69eae1";
  const evidence = `E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/${candidate}`;
  const url = `http://127.0.0.1:8877/runtime/?qa=1&qa_candidate=${candidate}&qa_tree_sha256=${treeSha256}`;
  const packages = [
    { id: "r4d-music-mountain-king-rev2-slice-01", sourceAttacks: 76, actions: 24 },
    { id: "r4d-music-rondo-alla-turca-rev2-01", sourceAttacks: 128, actions: 53 },
    { id: "r4d-music-wellerman-rev2-01", sourceAttacks: 51, actions: 23 },
  ];
  const result = {
    schema: "r4d.music-performance.rev3.corrected-candidate-browser-recheck.v1",
    candidate_commit: candidate,
    runtime_tree_sha256: treeSha256,
    url,
    audio_guard: null,
    zero_lane: [],
    responsive_layout: [],
    manual_step: null,
    page_errors: [],
    console_errors: [],
    limitations: [
      "Headed desktop Chromium viewports are not a physical phone or human two-thumb playability evidence.",
      "Browser graph PCM is observed before the OS mixer, DAC and wired headphones.",
    ],
  };
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  const sleep = (ms) => page.waitForTimeout(ms);
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const trace = () => page.evaluate(() => window.__MPQA__.trace());

  async function chooseTab(name) {
    await page.locator(`[data-control-tab="${name}"]`).click();
    await page.locator(`[data-control-panel="${name}"]`).waitFor({ state: "visible" });
  }
  async function openControl() {
    await page.locator("#control-launcher").click({ force: true });
    await page.locator("#control-overlay").waitFor({ state: "visible" });
  }
  async function startPackage(packageId) {
    await page.locator("#setup-view").waitFor({ state: "visible", timeout: 20000 });
    await page.locator("#package-select").selectOption(packageId);
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
  }
  async function endAttempt() {
    await chooseTab("game");
    await page.locator("#end-attempt-button").click();
    await page.locator("#setup-view").waitFor({ state: "visible" });
  }
  async function firstVisibleTile(timeout = 10000) {
    const field = await page.locator("#playfield").boundingBox();
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const tiles = page.locator('.note-tile:not([hidden])[data-state="pending"]');
      for (let index = 0; index < await tiles.count(); index += 1) {
        const tile = tiles.nth(index);
        const head = tile.locator(".note-head");
        const box = await head.boundingBox();
        if (!box) continue;
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        if (point.y > field.y + 4 && point.y < field.y + field.height - 4) {
          return { point, actionId: await tile.getAttribute("data-action-id") };
        }
      }
      await sleep(16);
    }
    throw new Error("no pending tile entered the playfield");
  }
  async function waitForActionHead(actionId, timeout = 15000) {
    const head = page.locator(`[data-action-id="${actionId}"] .note-head`);
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const box = await head.boundingBox().catch(() => null);
      const field = await page.locator("#playfield").boundingBox();
      if (box && field) {
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        const target = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest?.(".note-tile")?.dataset?.actionId ?? null, point);
        if (target === actionId && point.y > field.y + 4 && point.y < field.y + field.height - 4) return point;
      }
      await sleep(20);
    }
    throw new Error(`${actionId} did not become a hit target`);
  }
  async function layoutMetrics(viewport, phase, packageId) {
    await page.setViewportSize(viewport);
    await sleep(80);
    const metrics = await page.evaluate(() => {
      const shell = document.querySelector("#control-shell");
      const body = shell.querySelector(".control-scroll");
      const state = document.querySelector("#layout-state");
      const conflict = document.querySelector("#layout-conflict");
      const facts = document.querySelector("#layout-facts");
      const snap = document.querySelector("#snapshot-identity");
      const rect = shell.getBoundingClientRect();
      return {
        body_scroll_width: document.body.scrollWidth,
        body_client_width: document.body.clientWidth,
        shell_left: rect.left,
        shell_right: rect.right,
        viewport_width: innerWidth,
        shell_scroll_width: shell.scrollWidth,
        shell_client_width: shell.clientWidth,
        control_body_scroll_width: body.scrollWidth,
        control_body_client_width: body.clientWidth,
        state_scroll_width: state.scrollWidth,
        state_client_width: state.clientWidth,
        conflict_scroll_width: conflict.scrollWidth,
        conflict_client_width: conflict.clientWidth,
        facts_scroll_width: facts.scrollWidth,
        facts_client_width: facts.clientWidth,
        snapshot_scroll_width: snap.scrollWidth,
        snapshot_client_width: snap.clientWidth,
        overflow_wrap: getComputedStyle(facts).overflowWrap,
        state_text: state.textContent,
        conflict_text: conflict.textContent,
        facts_text: facts.textContent,
        snapshot_text: snap.textContent,
      };
    });
    result.responsive_layout.push({ package_id: packageId, phase, ...viewport, ...metrics });
    return metrics;
  }

  await page.addInitScript({ path: "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/browser-probe-rev1.js" });
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });

  // Trusted tap, rendered solo PCM, intentional motif pause/continue and hold interruption.
  await startPackage(packages[0].id);
  const audioTraceAt = (await trace()).length;
  const probeAt = await page.evaluate(() => window.__MPQACapture.events.length);
  await page.evaluate(() => {
    for (const name of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[name] = 0;
    window.__MPQACapture.startCapture("b86-tap-pause");
  });
  const moving = await firstVisibleTile();
  await page.mouse.click(moving.point.x, moving.point.y, { delay: 24 });
  await sleep(120);
  await openControl();
  const pausedBefore = await runtime();
  const pauseTraceAt = (await trace()).length;
  await sleep(700);
  const pausedAfter = await runtime();
  const duringPause = (await trace()).slice(pauseTraceAt);
  await page.locator("#continue-button").click();
  await sleep(900);
  const captureSizes = await page.evaluate(() => window.__MPQACapture.stopCapture("b86-tap-pause"));
  const capturePeaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
  for (const track of ["mix", "soloDry"]) {
    const promise = page.waitForEvent("download");
    await page.evaluate((name) => window.__MPQACapture.downloadCapture("b86-tap-pause", name), track);
    const download = await promise;
    await download.saveAs(`${evidence}/b86-tap-pause-${track}.webm`);
  }
  const audioTrace = (await trace()).slice(audioTraceAt);
  const probe = await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeAt);
  const pointer = probe.find((item) => item.event === "pointerdown" && String(item.target).includes("note"));
  const onset = probe.find((item) => item.event === "solo_signal_onset" && (!pointer || item.audio_s >= pointer.audio_s));
  const voices = audioTrace.filter((item) => item.event === "voice_start_request" && item.data.action_id === moving.actionId);
  const postInputProbe = pointer ? probe.filter((item) => item.perf_ms >= pointer.perf_ms) : [];
  const postInputRuntime = pointer ? audioTrace.filter((item) => item.perf_ms >= pointer.perf_ms) : [];

  const holdPoint = await waitForActionHead("mk-action-08");
  const holdTraceAt = (await trace()).length;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 41, x: holdPoint.x, y: holdPoint.y, radiusX: 6, radiusY: 6, force: 1 }] });
  await sleep(180);
  await page.locator("#control-launcher").dispatchEvent("pointerdown", { pointerId: 99, pointerType: "mouse", button: 0, buttons: 1, isPrimary: true });
  await page.locator("#control-overlay").waitFor({ state: "visible" });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  const holdSnapshot = await runtime();
  const holdTrace = (await trace()).slice(holdTraceAt);
  result.audio_guard = {
    tapped_action_id: moving.actionId,
    pointer,
    hit: audioTrace.find((item) => item.event === "hit_resolved" && item.data.action_id === moving.actionId),
    rendered_onset: onset,
    pointer_to_browser_pcm_ms: pointer && onset ? Math.round((onset.audio_s - pointer.audio_s) * 1e6) / 1000 : null,
    capture_sizes: captureSizes,
    capture_peaks: capturePeaks,
    post_input_fetches: postInputProbe.filter((item) => item.event === "fetch_start"),
    post_input_decodes: postInputProbe.filter((item) => item.event === "decode_start"),
    post_input_runtime_fetch_decode: postInputRuntime.filter((item) => ["resource_request_start", "decode_start"].includes(item.event)),
    pause: {
      beat_before: pausedBefore.session.beat,
      beat_after: pausedAfter.session.beat,
      logical_before: pausedBefore.session.logicalSeconds,
      logical_after: pausedAfter.session.logicalSeconds,
      wall_wait_ms: 700,
      starts_during_wall_wait: duringPause.filter((item) => item.event === "voice_start_request"),
      voice_starts: voices,
      first_note_attack_count: voices.filter((item) => !String(item.data.pointer_id).startsWith("resume:") && item.data.note_id.endsWith("note-01")).length,
      resume_voice_count: voices.filter((item) => String(item.data.pointer_id).startsWith("resume:")).length,
    },
    hold: {
      pointerdown: holdTrace.find((item) => item.event === "pointerdown"),
      hit: holdTrace.find((item) => item.event === "hit_resolved"),
      release: holdTrace.find((item) => item.event === "voice_release_request"),
      interrupted_hold_count: holdSnapshot.session.interruptedHoldCount,
      active_pointer_count: holdSnapshot.session.activePointerCount,
    },
  };
  await endAttempt();

  // Managed zero-lane conflict and readable pending/conflict identities on both narrow viewports.
  for (const spec of packages) {
    await startPackage(spec.id);
    const applied = await runtime();
    await openControl();
    await chooseTab("layout");
    await page.locator("#layout-preset").selectOption("custom");
    const pending = await runtime();
    const pending390 = await layoutMetrics({ width: 390, height: 844 }, "pending", spec.id);
    const pending320 = await layoutMetrics({ width: 320, height: 700 }, "pending", spec.id);
    if (spec.id === packages[0].id) {
      await page.screenshot({ path: `${evidence}/pending-320x700.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: `${evidence}/pending-390x844.png`, fullPage: true });
      await page.locator("#layout-facts").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${evidence}/pending-identity-390x844.png`, fullPage: true });
      await page.setViewportSize({ width: 320, height: 700 });
      await page.locator("#layout-facts").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${evidence}/pending-identity-320x700.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
    }
    const errorsBefore = result.page_errors.length;
    const lanes = page.locator("[data-layout-lane]");
    for (let index = 0; index < await lanes.count(); index += 1) await lanes.nth(index).setChecked(false);
    await sleep(100);
    const conflict = await runtime();
    const conflict390 = await layoutMetrics({ width: 390, height: 844 }, "conflict", spec.id);
    const conflict320 = await layoutMetrics({ width: 320, height: 700 }, "conflict", spec.id);
    if (spec.id === packages[0].id) {
      await page.screenshot({ path: `${evidence}/conflict-320x700.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: `${evidence}/conflict-390x844.png`, fullPage: true });
      await page.locator("#layout-facts").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${evidence}/conflict-identity-390x844.png`, fullPage: true });
      await page.setViewportSize({ width: 320, height: 700 });
      await page.locator("#layout-facts").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${evidence}/conflict-identity-320x700.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
    }
    result.zero_lane.push({
      package_id: spec.id,
      applied_identity_before: applied.appliedLayoutIdentity,
      pending_identity: pending.pendingLayoutIdentity,
      pending_requires_rebuild: pending.pendingRequiresRebuild,
      source_attack_count: applied.layout.sourceAttackCount,
      action_count: applied.layout.actions.length,
      expected_source_attack_count: spec.sourceAttacks,
      expected_action_count: spec.actions,
      state: conflict390.state_text,
      conflict_text: conflict390.conflict_text,
      rebuild_disabled: await page.locator("#layout-rebuild-button").isDisabled(),
      applied_identity_after: conflict.appliedLayoutIdentity,
      pending_identity_after: conflict.pendingLayoutIdentity,
      page_errors_delta: result.page_errors.slice(errorsBefore),
      pending_metrics: { at_390: pending390, at_320: pending320 },
      conflict_metrics: { at_390: conflict390, at_320: conflict320 },
    });
    await page.locator("#layout-revert-button").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await endAttempt();
  }

  // Real current plaques and two trusted lane-local touches across every stepping command.
  await startPackage(packages[0].id);
  await openControl();
  await chooseTab("qa");
  await page.locator("#qa-enter-button").click();
  await page.locator("#qa-reset-button").click();
  await page.locator("#qa-delta-input").fill("5000");
  await page.locator("#qa-delta-button").click();
  const beforeTouch = await runtime();
  const plaquesBefore = await page.locator(".qa-mini-plaque").evaluateAll((items) => items.map((item) => ({
    action_id: item.dataset.actionId,
    lane: Number(item.dataset.lane),
    state: item.dataset.state,
    kind: item.dataset.kind,
    y: getComputedStyle(item).getPropertyValue("--qa-note-y"),
  })));
  const lane0 = await page.locator('[data-qa-lane="0"]').boundingBox();
  const lane2 = await page.locator('[data-qa-lane="2"]').boundingBox();
  const point0 = { id: 61, x: lane0.x + lane0.width / 2, y: lane0.y + lane0.height / 2, radiusX: 5, radiusY: 5, force: 1 };
  const point2 = { id: 62, x: lane2.x + lane2.width / 2, y: lane2.y + lane2.height / 2, radiusX: 5, radiusY: 5, force: 1 };
  const probeTouchAt = await page.evaluate(() => window.__MPQACapture.events.length);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point0] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point0, point2] });
  const twoHeld = await runtime();
  const contactsTwo = await page.locator(".qa-mini-contact").evaluateAll((items) => items.map((item) => ({ action_id: item.dataset.actionId, pointer_id: item.dataset.pointerId, lane: Number(item.dataset.lane) })));
  await page.locator("#qa-frame-button").click();
  const afterFrame = await runtime();
  const plaquesAfterFrame = await page.locator(".qa-mini-plaque").evaluateAll((items) => items.map((item) => ({ action_id: item.dataset.actionId, y: getComputedStyle(item).getPropertyValue("--qa-note-y") })));
  await page.locator("#qa-delta-input").fill("250");
  await page.locator("#qa-delta-button").click();
  const afterDelta = await runtime();
  await page.locator("#qa-next-button").click();
  const afterNext = await runtime();
  const contactsAfterNext = await page.locator(".qa-mini-contact").count();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.screenshot({ path: `${evidence}/manual-two-contacts-320x700.png`, fullPage: true });
  const manualOverflow = await page.evaluate(() => ({
    body: document.body.scrollWidth > document.body.clientWidth,
    shell: document.querySelector("#control-shell").scrollWidth > document.querySelector("#control-shell").clientWidth,
    field: document.querySelector("#qa-mini-field").scrollWidth > document.querySelector("#qa-mini-field").clientWidth,
  }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [point2] });
  const oneHeld = await runtime();
  const contactsOne = await page.locator(".qa-mini-contact").count();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  const released = await runtime();
  const contactsZero = await page.locator(".qa-mini-contact").count();
  const trustedTouchEvents = await page.evaluate((start) => window.__MPQACapture.events.slice(start).filter((item) => ["pointerdown", "pointerup", "pointercancel"].includes(item.event)), probeTouchAt);
  result.manual_step = {
    before_touch: { beat: beforeTouch.session.beat, plaques: plaquesBefore },
    two_held: { beat: twoHeld.session.beat, active_pointers: twoHeld.session.activePointerCount, contacts: contactsTwo },
    after_frame: { beat: afterFrame.session.beat, active_pointers: afterFrame.session.activePointerCount, plaques: plaquesAfterFrame },
    after_delta: { beat: afterDelta.session.beat, active_pointers: afterDelta.session.activePointerCount },
    after_next: { beat: afterNext.session.beat, active_pointers: afterNext.session.activePointerCount, contacts: contactsAfterNext },
    one_held: { active_pointers: oneHeld.session.activePointerCount, contacts: contactsOne },
    released: { active_pointers: released.session.activePointerCount, contacts: contactsZero },
    trusted_touch_events: trustedTouchEvents,
    overflow_320x700: manualOverflow,
  };

  const downloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    anchor.download = "browser-recheck.json";
    anchor.click();
  }, result);
  const download = await downloadPromise;
  await download.saveAs(`${evidence}/browser-recheck.json`);
  return {
    zero_lane_cases: result.zero_lane.length,
    zero_lane_page_errors: result.zero_lane.reduce((sum, item) => sum + item.page_errors_delta.length, 0),
    tap_solo_peak: result.audio_guard.capture_peaks.soloDry,
    pointer_to_pcm_ms: result.audio_guard.pointer_to_browser_pcm_ms,
    post_input_fetches: result.audio_guard.post_input_fetches.length,
    post_input_decodes: result.audio_guard.post_input_decodes.length,
    manual_contacts: [result.manual_step.two_held.active_pointers, result.manual_step.after_frame.active_pointers, result.manual_step.after_delta.active_pointers, result.manual_step.after_next.active_pointers, result.manual_step.one_held.active_pointers, result.manual_step.released.active_pointers],
    page_errors: result.page_errors.length,
    console_errors: result.console_errors.length,
  };
}
