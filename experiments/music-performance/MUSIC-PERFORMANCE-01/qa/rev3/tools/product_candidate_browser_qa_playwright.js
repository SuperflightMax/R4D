async (page) => {
  const candidate = "089fbda617b62453b50b8a1ba4561bafc30b6800";
  const evidence = `E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/${candidate}`;
  const probePath = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/browser-probe-rev1.js";
  const url = `http://127.0.0.1:8877/runtime/?qa=1&qa_candidate=${candidate}&qa_tree_sha256=a5135b7ac835ab90eb4bcec6428342bfe790cff396c6c809c6b2bc9d173dd0bf`;
  const packages = [
    "r4d-music-mountain-king-rev2-slice-01",
    "r4d-music-rondo-alla-turca-rev2-01",
    "r4d-music-wellerman-rev2-01",
  ];
  const result = {
    schema: "r4d.music-performance.rev3.product-browser-qa.v1",
    candidate_commit: candidate,
    url,
    browser: null,
    viewport_smoke: [],
    first_gesture: null,
    hands_off: null,
    trusted_tap: null,
    intentional_pause_motif: null,
    intentional_pause_hold: null,
    settings_and_snapshot: null,
    package_layouts: [],
    manual_step: null,
    reset: null,
    page_errors: [],
    console_errors: [],
    limitations: [
      "Desktop headed Chromium and emulated viewports are not a physical phone or wired-headphone test.",
      "MediaStreamDestination/analyser evidence is browser-graph PCM before the OS mixer, DAC and acoustic path.",
      "Analyser onset uses a 2 ms polling interval and is not hardware latency.",
    ],
  };

  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") result.console_errors.push(message.text());
  });
  const sleep = (ms) => page.waitForTimeout(ms);
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const trace = () => page.evaluate(() => window.__MPQA__.trace());

  async function saveJson(filename, value) {
    await page.evaluate(([name, payload]) => {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(blob);
      anchor.download = name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
    }, [filename, value]);
    const download = await page.waitForEvent("download").catch(() => null);
    if (download) await download.saveAs(`${evidence}/${filename}`);
  }

  async function saveCapture(label, tracks) {
    for (const track of tracks) {
      const downloadPromise = page.waitForEvent("download");
      await page.evaluate(([captureLabel, trackName]) => window.__MPQACapture.downloadCapture(captureLabel, trackName), [label, track]);
      const download = await downloadPromise;
      await download.saveAs(`${evidence}/${label}-${track}.webm`);
    }
    await page.evaluate((captureLabel) => window.__MPQACapture.captures.delete(captureLabel), label);
  }

  async function beginCapture(label) {
    await page.evaluate((captureLabel) => {
      for (const name of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[name] = 0;
      window.__MPQACapture.startCapture(captureLabel);
    }, label);
  }

  async function endCapture(label, tracks) {
    const sizes = await page.evaluate((captureLabel) => window.__MPQACapture.stopCapture(captureLabel), label);
    const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
    await saveCapture(label, tracks);
    return { sizes, peaks };
  }

  async function openControl() {
    await page.locator("#control-launcher").click({ force: true });
    await page.locator("#control-overlay").waitFor({ state: "visible" });
  }

  async function chooseTab(name) {
    await page.locator(`[data-control-tab="${name}"]`).click();
    await page.locator(`[data-control-panel="${name}"]`).waitFor({ state: "visible" });
  }

  async function firstVisibleTile(timeout = 10000) {
    const field = await page.locator("#playfield").boundingBox();
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const tiles = page.locator('.note-tile:not([hidden])[data-state="pending"]');
      const count = await tiles.count();
      for (let index = 0; index < count; index += 1) {
        const tile = tiles.nth(index);
        const box = await tile.boundingBox();
        if (!box) continue;
        const point = { x: box.x + box.width / 2, y: box.y + Math.min(28, box.height / 2) };
        if (point.y > field.y + 4 && point.y < field.y + field.height - 4) {
          return { tile, point, actionId: await tile.getAttribute("data-action-id") };
        }
      }
      await sleep(16);
    }
    throw new Error("no visible pending tile");
  }

  await page.addInitScript({ path: probePath });
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator("#setup-view").waitFor({ state: "visible" });
  result.browser = {
    user_agent: await page.evaluate(() => navigator.userAgent),
    secure_context: await page.evaluate(() => isSecureContext),
    diagnostics_providers: await page.evaluate(() => window.__MPQA__.providers()),
  };

  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 700 }]) {
    await page.setViewportSize(viewport);
    const metrics = await page.evaluate(() => ({
      body_scroll_width: document.body.scrollWidth,
      body_client_width: document.body.clientWidth,
      setup_rect: document.querySelector("#setup-view").getBoundingClientRect().toJSON(),
    }));
    await page.screenshot({ path: `${evidence}/setup-${viewport.width}x${viewport.height}.png`, fullPage: true });
    result.viewport_smoke.push({ ...viewport, ...metrics, horizontal_overflow: metrics.body_scroll_width > metrics.body_client_width });
  }
  await page.setViewportSize({ width: 390, height: 844 });

  const firstTraceAt = (await trace()).length;
  const gestureStarted = Date.now();
  await page.locator("#start-button").click();
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
  result.first_gesture = {
    ready_ms: Date.now() - gestureStarted,
    context_state: await page.evaluate(() => window.__MPQACapture.context?.state ?? null),
    trace: (await trace()).slice(firstTraceAt).filter((item) => ["audio_context_created", "resource_request_start", "decode_start", "resource_ready", "transport_start"].includes(item.event)),
  };

  await beginCapture("rev3-hands-off");
  const handsOffTraceAt = (await trace()).length;
  const probeHandsOffAt = await page.evaluate(() => window.__MPQACapture.events.length);
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.logicalSeconds >= 0, null, { timeout: 10000 });
  await sleep(1200);
  const handsOffCapture = await endCapture("rev3-hands-off", ["accompaniment", "soloDry"]);
  const handsOffTrace = (await trace()).slice(handsOffTraceAt);
  const handsOffProbe = await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeHandsOffAt);
  result.hands_off = {
    capture: handsOffCapture,
    solo_voice_starts: handsOffTrace.filter((item) => item.event === "voice_start_request"),
    solo_signal_events: handsOffProbe.filter((item) => item.event.startsWith("solo_signal")),
    accompaniment_transport_samples: handsOffTrace.filter((item) => item.event === "transport_sample").slice(0, 3),
  };

  await beginCapture("rev3-trusted-tap-pause");
  const tapTraceAt = (await trace()).length;
  const tapProbeAt = await page.evaluate(() => window.__MPQACapture.events.length);
  const moving = await firstVisibleTile();
  await page.mouse.click(moving.point.x, moving.point.y, { delay: 24 });
  await sleep(120);
  await openControl();
  const pausedBefore = await runtime();
  const pausedTraceBeforeWait = (await trace()).length;
  await sleep(700);
  const pausedAfter = await runtime();
  const pauseWaitTrace = (await trace()).slice(pausedTraceBeforeWait);
  await page.locator("#continue-button").click();
  await sleep(900);
  const tapCapture = await endCapture("rev3-trusted-tap-pause", ["mix", "soloDry"]);
  const tapTrace = (await trace()).slice(tapTraceAt);
  const tapProbe = await page.evaluate((start) => window.__MPQACapture.events.slice(start), tapProbeAt);
  const pointer = tapProbe.find((item) => item.event === "pointerdown" && String(item.target).includes("note"));
  const onset = tapProbe.find((item) => item.event === "solo_signal_onset" && (!pointer || item.audio_s >= pointer.audio_s));
  result.trusted_tap = {
    action_id: moving.actionId,
    pointer,
    hit: tapTrace.find((item) => item.event === "hit_resolved"),
    voice_starts: tapTrace.filter((item) => item.event === "voice_start_request"),
    rendered_solo_onset: onset,
    pointer_to_browser_pcm_ms: pointer && onset ? Math.round((onset.audio_s - pointer.audio_s) * 1000000) / 1000 : null,
    post_input_fetches: pointer ? tapProbe.filter((item) => item.perf_ms >= pointer.perf_ms && item.event === "fetch_start") : [],
    post_input_decodes: pointer ? tapProbe.filter((item) => item.perf_ms >= pointer.perf_ms && item.event === "decode_start") : [],
    capture: tapCapture,
  };
  const actionPrefix = moving.actionId;
  const motifVoices = tapTrace.filter((item) => item.event === "voice_start_request" && String(item.data?.event_id ?? item.data?.eventId ?? "").includes(actionPrefix));
  result.intentional_pause_motif = {
    beat_before_wall_wait: pausedBefore.session?.beat,
    beat_after_wall_wait: pausedAfter.session?.beat,
    logical_before_wall_wait: pausedBefore.session?.logicalSeconds,
    logical_after_wall_wait: pausedAfter.session?.logicalSeconds,
    wall_wait_ms: 700,
    pause_wait_voice_starts: pauseWaitTrace.filter((item) => item.event === "voice_start_request"),
    motif_voice_starts: motifVoices,
    pause_continue_events: tapTrace.filter((item) => ["intentional_pause", "intentional_continue", "logical_accompaniment_start"].includes(item.event)),
  };

  const holdTile = page.locator('[data-action-id="mk-action-08"] .note-head');
  const holdDeadline = Date.now() + 12000;
  let holdBox = null;
  let holdTargetAtPoint = null;
  while (Date.now() < holdDeadline && !holdTargetAtPoint) {
    if (await holdTile.count()) {
      const candidateBox = await holdTile.boundingBox();
      const field = await page.locator("#playfield").boundingBox();
      if (candidateBox && field) {
        const candidatePoint = { x: candidateBox.x + candidateBox.width / 2, y: candidateBox.y + candidateBox.height / 2 };
        if (candidatePoint.y > field.y + 4 && candidatePoint.y < field.y + field.height - 4) {
          const target = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest?.(".note-tile")?.dataset?.actionId ?? null, candidatePoint);
          if (target === "mk-action-08") {
            holdBox = candidateBox;
            holdTargetAtPoint = target;
          }
        }
      }
    }
    if (!holdTargetAtPoint) await sleep(20);
  }
  if (!holdBox || !holdTargetAtPoint) throw new Error("hold tile mk-action-08 did not become a hit-test target");
  const holdPoint = { x: holdBox.x + holdBox.width / 2, y: holdBox.y + holdBox.height / 2 };
  const holdTraceAt = (await trace()).length;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 41, x: holdPoint.x, y: holdPoint.y, radiusX: 6, radiusY: 6, force: 1 }] });
  await sleep(180);
  await page.locator("#control-launcher").dispatchEvent("pointerdown", { pointerId: 99, pointerType: "mouse", button: 0, buttons: 1, isPrimary: true });
  await page.locator("#control-overlay").waitFor({ state: "visible" });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  const holdPaused = await runtime();
  const holdTrace = (await trace()).slice(holdTraceAt);
  result.intentional_pause_hold = {
    trusted_hold_pointerdown: holdTrace.find((item) => item.event === "pointerdown"),
    hit: holdTrace.find((item) => item.event === "hit_resolved"),
    release: holdTrace.find((item) => item.event === "voice_release_request"),
    interrupted_hold_count: holdPaused.session?.interruptedHoldCount,
    active_pointer_count: holdPaused.session?.activePointerCount,
    target_at_point: holdTargetAtPoint,
    pause_launcher_note: "hold input was trusted CDP touch; pause launcher dispatch was diagnostic/untrusted",
  };

  await chooseTab("game");
  const beforeSettings = await runtime();
  await page.locator("#control-bpm").fill("100");
  await page.locator("#control-bpm").dispatchEvent("input");
  await page.locator("#warning-seconds").fill("2.6");
  await page.locator("#warning-seconds").dispatchEvent("input");
  await page.locator("#hit-line-percent").fill("68");
  await page.locator("#hit-line-percent").dispatchEvent("input");
  const afterSettings = await runtime();
  await chooseTab("layout");
  await page.locator("#snapshot-copy-button").click();
  const validSnapshotText = await page.locator("#snapshot-import").inputValue();
  const validSnapshot = JSON.parse(validSnapshotText);
  const tampered = { ...validSnapshot, settings: { ...validSnapshot.settings, bpm: validSnapshot.settings.bpm + 1 } };
  await page.locator("#snapshot-import").fill(JSON.stringify(tampered));
  await page.locator("#snapshot-validate-button").click();
  const tamperFeedback = await page.locator("#snapshot-feedback").textContent();
  result.settings_and_snapshot = {
    before: { global: beforeSettings.globalSettings, package: beforeSettings.packageSettings, beat: beforeSettings.session?.beat },
    after: { global: afterSettings.globalSettings, package: afterSettings.packageSettings, beat: afterSettings.session?.beat },
    snapshot_identity: validSnapshot.identity,
    tampered_feedback: tamperFeedback,
    tampered_apply_disabled: await page.locator("#snapshot-apply-button").isDisabled(),
  };

  await chooseTab("qa");
  await page.locator("#qa-enter-button").click();
  await page.locator("#qa-reset-button").click();
  await page.locator("#qa-delta-input").fill("5000");
  await page.locator("#qa-delta-button").click();
  const stepBeforeContacts = await runtime();
  const lane0 = page.locator('[data-qa-lane="0"]');
  const lane2 = page.locator('[data-qa-lane="2"]');
  const lane0Box = await lane0.boundingBox();
  const lane2Box = await lane2.boundingBox();
  const qaPoint0 = { id: 61, x: lane0Box.x + lane0Box.width / 2, y: lane0Box.y + lane0Box.height / 2, radiusX: 5, radiusY: 5, force: 1 };
  const qaPoint2 = { id: 62, x: lane2Box.x + lane2Box.width / 2, y: lane2Box.y + lane2Box.height / 2, radiusX: 5, radiusY: 5, force: 1 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [qaPoint0] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [qaPoint0, qaPoint2] });
  const stepTwoHeld = await runtime();
  await page.locator("#qa-frame-button").click();
  await page.locator("#qa-delta-input").fill("250");
  await page.locator("#qa-delta-button").click();
  const stepAfterAdvance = await runtime();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [qaPoint2] });
  const stepOneHeld = await runtime();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  const stepReleased = await runtime();
  result.manual_step = {
    before_contacts: stepBeforeContacts.manualStep,
    two_held: stepTwoHeld.manualStep,
    after_frame_and_delta: stepAfterAdvance.manualStep,
    one_held: stepOneHeld.manualStep,
    released: stepReleased.manualStep,
    note: "manual-step diagnostic inputs are synthetic by design and are not counted as human playability evidence",
  };
  await page.locator("#qa-reset-button").click();
  const resetSnapshot = await runtime();
  result.reset = {
    status: resetSnapshot.session?.status,
    active_pointer_count: resetSnapshot.session?.activePointerCount,
    active_voice_ids: resetSnapshot.session?.activeVoiceIds,
    beat: resetSnapshot.session?.beat,
  };
  await page.locator("#qa-exit-button").click();
  await chooseTab("game");
  await page.locator("#end-attempt-button").click();
  await page.locator("#setup-view").waitFor({ state: "visible" });

  for (const packageId of packages) {
    await page.locator("#package-select").selectOption(packageId);
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    const applied = await runtime();
    await openControl();
    await chooseTab("layout");
    const laneChecks = page.locator("[data-layout-lane]");
    for (let index = 0; index < await laneChecks.count(); index += 1) await laneChecks.nth(index).setChecked(false);
    const conflict = await page.locator("#layout-conflict").textContent();
    const conflictSnapshot = await runtime();
    result.package_layouts.push({
      package_id: packageId,
      v002_identity: applied.appliedLayoutIdentity,
      source_attack_count: applied.layout?.sourceAttackCount,
      action_count: applied.layout?.actions?.length,
      hidden_solo_count: applied.layout?.actions?.filter((action) => action.hiddenSolo).length,
      conflict,
      applied_identity_after_conflict: conflictSnapshot.appliedLayoutIdentity,
      pending_identity_after_conflict: conflictSnapshot.pendingLayoutIdentity,
    });
    await page.locator("#layout-revert-button").click();
    await chooseTab("game");
    await page.locator("#end-attempt-button").click();
    await page.locator("#setup-view").waitFor({ state: "visible" });
  }

  await page.locator("#package-select").selectOption(packages[0]);
  const persistedA = await page.locator("#manual-tempo-input").inputValue();
  await page.locator("#package-select").selectOption(packages[1]);
  await page.locator("#manual-tempo-input").fill("120");
  await page.locator("#manual-tempo-input").dispatchEvent("input");
  await page.locator("#package-select").selectOption(packages[0]);
  const restoredA = await page.locator("#manual-tempo-input").inputValue();
  await page.reload();
  await page.locator("#setup-view").waitFor({ state: "visible" });
  const afterReload = {
    selected_package: await page.locator("#package-select").inputValue(),
    bpm: await page.locator("#manual-tempo-input").inputValue(),
  };
  result.settings_and_snapshot.autosave = { persistedA, restoredA, afterReload };

  await page.setViewportSize({ width: 320, height: 700 });
  const setup320 = await page.evaluate(() => ({ body: document.body.scrollWidth, client: document.body.clientWidth }));
  result.viewport_smoke.push({ width: 320, height: 700, post_reload: true, horizontal_overflow: setup320.body > setup320.client });

  const downloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    anchor.download = "product-browser-qa.json";
    anchor.click();
  }, result);
  const download = await downloadPromise;
  await download.saveAs(`${evidence}/product-browser-qa.json`);
  return {
    first_gesture: result.first_gesture.ready_ms,
    hands_off_solo_peak: result.hands_off.capture.peaks.soloDry,
    hands_off_accompaniment_peak: result.hands_off.capture.peaks.accompaniment,
    tap_solo_peak: result.trusted_tap.capture.peaks.soloDry,
    pointer_to_browser_pcm_ms: result.trusted_tap.pointer_to_browser_pcm_ms,
    package_layouts: result.package_layouts.length,
    page_errors: result.page_errors.length,
    console_errors: result.console_errors.length,
  };
}
