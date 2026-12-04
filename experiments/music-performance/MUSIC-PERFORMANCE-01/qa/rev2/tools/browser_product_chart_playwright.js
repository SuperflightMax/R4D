async (page) => {
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/evidence/1dd0681a3ce406f97a57c838b6e34da85917ffc2";
  const specs = [
    {
      piece: "mountain",
      id: "r4d-music-mountain-king-rev2-slice-01",
      bpm: 72,
      tempoLevel: "slow",
      repeatTransfer: ["mk-action-01", "mk-action-02", "mk-action-03"],
      burstPrefix: ["mk-action-04"],
      double: ["mk-action-05", "mk-action-06"],
      burstSuffix: ["mk-action-07"],
      hold: "mk-action-08",
      holdMode: "cancel",
    },
    {
      piece: "rondo",
      id: "r4d-music-rondo-alla-turca-rev2-01",
      bpm: 108,
      tempoLevel: "default",
      repeatTransfer: ["rondo-action-001", "rondo-action-002", "rondo-action-003"],
      burstPrefix: ["rondo-action-007", "rondo-action-008"],
      double: ["rondo-action-009", "rondo-action-010"],
      burstSuffix: ["rondo-action-011", "rondo-action-012"],
      hold: "rondo-action-016",
      independent: "rondo-action-017",
      holdMode: "independent-release",
    },
    {
      piece: "wellerman",
      id: "r4d-music-wellerman-rev2-01",
      bpm: 120,
      tempoLevel: "fast",
      repeatTransfer: ["wellerman-action-001", "wellerman-action-002", "wellerman-action-003"],
      burstPrefix: ["wellerman-action-006", "wellerman-action-007"],
      double: ["wellerman-action-008", "wellerman-action-009"],
      burstSuffix: ["wellerman-action-010", "wellerman-action-011"],
      hold: "wellerman-action-016",
      holdMode: "leave-release",
    },
  ];

  const results = {
    schema: "music-performance.rev2.browser-product-chart.v1",
    candidate_commit: "1dd0681a3ce406f97a57c838b6e34da85917ffc2",
    first_gesture: null,
    cases: [],
    page_errors: [],
    console_errors: [],
    limitations: [
      "Trusted automated mouse and CDP touch input is not human two-thumb playability evidence.",
      "MediaStreamDestination capture ends before the operating-system, DAC and wired-headphone path.",
      "The three representative tempo levels are distributed across the three complete charts; the 18-run matrix separately covers every min/default/max point.",
    ],
  };
  page.on("pageerror", (error) => results.page_errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") results.console_errors.push(message.text()); });
  const sleep = (ms) => page.waitForTimeout(ms);

  async function saveJson(filename, payload) {
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(([name, value]) => {
      const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, [filename, payload]);
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${filename}`);
  }

  async function configure(spec) {
    await page.locator("#setup-view").waitFor({ state: "visible" });
    await page.locator("#package-select").selectOption(spec.id);
    await page.locator("#manual-tempo-input").fill(String(spec.bpm));
    await page.locator("#timbre-select").selectOption("vsco2ce-solo-violin-rev2");
    await page.locator("#release-select").selectOption("natural");
    await page.locator("#spatial-fx-input").setChecked(true);
  }

  async function headPoint(actionId, timeout = 30000) {
    const locator = page.locator(`[data-action-id="${actionId}"][data-state="pending"]`);
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const field = await page.locator("#playfield").boundingBox();
      const head = locator.locator(".note-head");
      const box = await head.boundingBox().catch(() => null);
      if (field && box) {
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        if (point.x > field.x + 8 && point.x < field.x + field.width - 8 && point.y > field.y + 48 && point.y < field.y + field.height - 48) {
          return { locator, field, point };
        }
      }
      await sleep(12);
    }
    throw new Error(`${actionId} did not enter the playable field`);
  }

  async function mouseTap(actionId) {
    const target = await headPoint(actionId);
    await target.locator.locator(".note-head").click({ force: true, delay: 24 });
    return actionId;
  }

  async function touchPoint(actionId, timeout = 30000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const target = await headPoint(actionId, Math.max(1000, deadline - Date.now()));
      const hitAction = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest?.(".note-tile")?.dataset?.actionId ?? null, target.point);
      if (hitAction === actionId) return target;
      await sleep(8);
    }
    throw new Error(`${actionId} had no stable trusted-touch point`);
  }

  async function saveCapture(label, track) {
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(([captureLabel, trackName]) => window.__MPQACapture.downloadCapture(captureLabel, trackName), [label, track]);
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${label}-${track}.webm`);
  }

  {
    const fresh = await page.context().newPage();
    await fresh.goto(page.url());
    await fresh.locator("#setup-view").waitFor({ state: "visible" });
    const before = await fresh.evaluate(() => window.__MPQACapture.context?.state ?? "not-created");
    const probeStart = await fresh.evaluate(() => window.__MPQACapture.events.length);
    await fresh.locator("#start-button").click();
    await fresh.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    const afterStart = await fresh.evaluate(() => window.__MPQACapture.context.state);
    const field = await fresh.locator("#playfield").boundingBox();
    const firstTile = fresh.locator('.note-tile:not([hidden])[data-state="pending"]').first();
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      const box = await firstTile.locator(".note-head").boundingBox().catch(() => null);
      if (box && field && box.y + box.height / 2 > field.y + 48 && box.y + box.height / 2 < field.y + field.height - 48) break;
      await fresh.waitForTimeout(12);
    }
    const playfieldInputStart = await fresh.evaluate(() => window.__MPQACapture.events.length);
    await firstTile.locator(".note-head").click({ force: true, delay: 24 });
    await fresh.waitForTimeout(500);
    const afterTap = await fresh.evaluate(() => window.__MPQACapture.context.state);
    const probe = await fresh.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart);
    const postPlayfieldInput = await fresh.evaluate((start) => window.__MPQACapture.events.slice(start), playfieldInputStart);
    results.first_gesture = {
      context_state_before_start: before,
      context_state_after_trusted_start: afterStart,
      context_state_after_first_tile: afterTap,
      trusted_start_pointer: probe.some((event) => event.event === "pointerdown" && event.trusted && event.target === "start-button"),
      trusted_tile_pointer: postPlayfieldInput.some((event) => event.event === "pointerdown" && event.trusted && event.target === "note-head"),
      post_tile_input_fetches: postPlayfieldInput.filter((event) => event.event === "fetch"),
      post_tile_input_decodes: postPlayfieldInput.filter((event) => event.event === "decode_start"),
    };
    await fresh.locator("#stop-button").click();
    await fresh.close();
  }

  for (let specIndex = 0; specIndex < specs.length; specIndex += 1) {
    const spec = specs[specIndex];
    await configure(spec);
    const preStartContextState = await page.evaluate(() => window.__MPQACapture.context?.state ?? "not-created");
    const probeStart = await page.evaluate(() => window.__MPQACapture.events.length);
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    const afterStartContextState = await page.evaluate(() => window.__MPQACapture.context.state);
    const playfieldProbeStart = await page.evaluate(() => window.__MPQACapture.events.length);
    const traceStart = await page.evaluate(() => window.__MPQA__.trace().length);
    const label = `product-${spec.piece}-${spec.tempoLevel}-${spec.bpm}`;
    await page.evaluate((captureLabel) => {
      for (const key of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[key] = 0;
      window.__MPQACapture.startCapture(captureLabel);
    }, label);

    const played = [];
    for (const actionId of spec.repeatTransfer) played.push(await mouseTap(actionId));
    for (const actionId of spec.burstPrefix) played.push(await mouseTap(actionId));

    const doubleTargets = await Promise.all(spec.double.map((actionId) => touchPoint(actionId)));
    const cdp = await page.context().newCDPSession(page);
    const doubleTouchIds = [100 + specIndex * 10 + 1, 100 + specIndex * 10 + 2];
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: doubleTargets.map((target, index) => ({
        x: target.point.x,
        y: target.point.y,
        radiusX: 6,
        radiusY: 6,
        force: 1,
        id: doubleTouchIds[index],
      })),
    });
    await sleep(120);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    played.push(...spec.double);

    for (const actionId of spec.burstSuffix) played.push(await mouseTap(actionId));

    const releaseTraceBefore = await page.evaluate(() => window.__MPQA__.trace());
    if (spec.holdMode === "cancel") {
      const hold = await touchPoint(spec.hold);
      const touchId = 100 + specIndex * 10 + 3;
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ ...hold.point, radiusX: 6, radiusY: 6, force: 1, id: touchId }],
      });
      await sleep(320);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    } else if (spec.holdMode === "independent-release") {
      const hold = await touchPoint(spec.hold);
      const touchId = 100 + specIndex * 10 + 3;
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ ...hold.point, radiusX: 6, radiusY: 6, force: 1, id: touchId }],
      });
      await sleep(120);
      played.push(await mouseTap(spec.independent));
      await sleep(180);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      const hold = await headPoint(spec.hold);
      await hold.locator.locator(".note-head").hover({ force: true });
      await page.mouse.down();
      await sleep(260);
      await page.mouse.move(hold.field.x - 12, hold.field.y + hold.field.height / 2);
      await sleep(360);
      await page.mouse.up();
    }
    played.push(spec.hold);
    await sleep(1200);

    const sizes = await page.evaluate((captureLabel) => window.__MPQACapture.stopCapture(captureLabel), label);
    const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
    for (const track of ["mix", "soloDry", "wet"]) await saveCapture(label, track);
    await page.evaluate((captureLabel) => window.__MPQACapture.captures.delete(captureLabel), label);
    const trace = await page.evaluate((start) => window.__MPQA__.trace().slice(start), traceStart);
    const probe = await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart);
    const playfieldProbe = await page.evaluate((start) => window.__MPQACapture.events.slice(start), playfieldProbeStart);
    const firstTrustedPointerIndex = playfieldProbe.findIndex((event) => event.event === "pointerdown" && event.trusted);
    const postFirstPointer = firstTrustedPointerIndex >= 0 ? playfieldProbe.slice(firstTrustedPointerIndex) : [];
    const accepted = trace.filter((event) => event.event === "hit_resolved" && event.data.result === "note");
    const releases = trace.filter((event) => event.event === "voice_release_request");
    const doubleAccepted = accepted.filter((event) => spec.double.includes(event.data.action_id));
    const firstPointer = postFirstPointer.find((event) => event.event === "pointerdown");
    const firstVoice = postFirstPointer.find((event) => event.event === "buffer_source_start" && event.role === "solo");
    results.cases.push({
      piece: spec.piece,
      package_id: spec.id,
      bpm: spec.bpm,
      tempo_level: spec.tempoLevel,
      context_state_before_start_gesture: preStartContextState,
      context_state_after_start_gesture: afterStartContextState,
      played_action_ids: played,
      repeat_transfer_action_ids: spec.repeatTransfer,
      bounded_burst_action_ids: [...spec.burstPrefix, ...spec.double, ...spec.burstSuffix],
      exact_double_action_ids: spec.double,
      exact_double_accepted: doubleAccepted.map((event) => ({ action_id: event.data.action_id, pointer_id: event.data.pointer_id })),
      distinct_double_pointer_ids: [...new Set(doubleAccepted.map((event) => String(event.data.pointer_id)))],
      accepted_action_ids: accepted.map((event) => event.data.action_id),
      hold_action_id: spec.hold,
      hold_mode: spec.holdMode,
      release_requests_before_hold_case: releaseTraceBefore.filter((event) => event.event === "voice_release_request").length,
      hold_release_requests: releases.filter((event) => event.data.action_id === spec.hold),
      post_input_fetches: postFirstPointer.filter((event) => event.event === "fetch"),
      post_input_decodes: postFirstPointer.filter((event) => event.event === "decode_start"),
      pointer_to_first_solo_schedule_ms: firstPointer && firstVoice ? (firstVoice.when - firstPointer.audio_time) * 1000 : null,
      capture: { sizes, peaks },
      pointer_events: probe.filter((event) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(event.event)),
    });
    await page.locator("#stop-button").click();
  }

  await saveJson("browser-product-chart.json", results);
  return results.cases.map((row) => ({
    piece: row.piece,
    bpm: row.bpm,
    accepted: row.accepted_action_ids.length,
    double: row.exact_double_accepted,
    pointer_ids: row.distinct_double_pointer_ids,
    hold_release_reasons: row.hold_release_requests.map((event) => event.data.reason),
    post_input_fetches: row.post_input_fetches.length,
    post_input_decodes: row.post_input_decodes.length,
    peaks: row.capture.peaks,
  }));
}
