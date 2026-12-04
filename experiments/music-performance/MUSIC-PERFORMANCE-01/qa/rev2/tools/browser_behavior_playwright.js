async (page) => {
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/evidence/1dd0681a3ce406f97a57c838b6e34da85917ffc2";
  const packages = {
    mountain: { id: "r4d-music-mountain-king-rev2-slice-01", bpm: 132, hold: "mk-action-08" },
    rondo: { id: "r4d-music-rondo-alla-turca-rev2-01", bpm: 132, hold: "rondo-action-016" },
    wellerman: { id: "r4d-music-wellerman-rev2-01", bpm: 120, hold: "wellerman-action-016" },
  };
  const results = {
    schema: "music-performance.rev2.browser-behavior.v1",
    candidate_commit: "1dd0681a3ce406f97a57c838b6e34da85917ffc2",
    hands_off: [],
    early_late_short: [],
    holds: [],
    keyboard: [],
    background_restart: null,
    song_change_stop: null,
    summary: null,
    page_errors: [],
    console_errors: [],
  };
  page.on("pageerror", (error) => results.page_errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") results.console_errors.push(message.text());
  });
  const sleep = (milliseconds) => page.waitForTimeout(milliseconds);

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
  async function saveCapture(label, track) {
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(([captureLabel, trackName]) => window.__MPQACapture.downloadCapture(captureLabel, trackName), [label, track]);
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${label}-${track}.webm`);
  }
  async function beginCapture(label) {
    await page.evaluate((captureLabel) => {
      const capture = window.__MPQACapture;
      for (const key of Object.keys(capture.peaks)) capture.peaks[key] = 0;
      capture.startCapture(captureLabel);
    }, label);
  }
  async function finishCapture(label, tracks) {
    const sizes = await page.evaluate((captureLabel) => window.__MPQACapture.stopCapture(captureLabel), label);
    const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
    for (const track of tracks) await saveCapture(label, track);
    await page.evaluate((captureLabel) => window.__MPQACapture.captures.delete(captureLabel), label);
    return { sizes, peaks };
  }
  async function configure(spec, { timbre = "vsco2ce-solo-violin-rev2", release = "natural", spatial = false, bpm = spec.bpm } = {}) {
    await page.locator("#setup-view").waitFor({ state: "visible", timeout: 10000 });
    await page.locator("#package-select").selectOption(spec.id);
    await page.locator("#manual-tempo-input").fill(String(bpm));
    await page.locator("#timbre-select").selectOption(timbre);
    await page.locator("#release-select").selectOption(release);
    await page.locator("#spatial-fx-input").setChecked(spatial);
    await page.waitForFunction(() => !document.querySelector("#start-button").disabled);
  }
  async function startRun() {
    const probeStart = await page.evaluate(() => window.__MPQACapture.events.length);
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    return probeStart;
  }
  async function stopRun() {
    const before = await page.evaluate(() => window.__MPQA__.trace());
    await page.locator("#stop-button").click();
    const after = await page.evaluate(() => window.__MPQA__.trace());
    return { before, after };
  }
  async function boundsInsidePlayfield(locator, timeout = 20000) {
    const field = await page.locator("#playfield").boundingBox();
    if (!field) throw new Error("missing playfield bounds");
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await locator.count()) {
        const box = await locator.boundingBox();
        if (box) {
          const point = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 28) };
          if (point.x >= field.x && point.x <= field.x + field.width && point.y >= field.y + 4 && point.y <= field.y + field.height - 4) {
            return { box, point, field };
          }
        }
      }
      await sleep(16);
    }
    throw new Error(`tile ${await locator.getAttribute("data-action-id")} did not enter the playfield`);
  }
  async function firstMovingTile(timeout = 10000) {
    const field = await page.locator("#playfield").boundingBox();
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const tiles = page.locator(".note-tile:not([hidden])");
      for (let index = 0; index < await tiles.count(); index += 1) {
        const tile = tiles.nth(index);
        const box = await tile.boundingBox();
        if (!box) continue;
        const point = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 28) };
        if (point.x >= field.x && point.x <= field.x + field.width && point.y >= field.y + 4 && point.y <= field.y + field.height - 4) {
          return { tile, point, actionId: await tile.getAttribute("data-action-id") };
        }
      }
      await sleep(16);
    }
    throw new Error("no moving tile found");
  }
  async function emptyPoint() {
    return await page.evaluate(() => {
      const field = document.querySelector("#playfield").getBoundingClientRect();
      for (const yFraction of [0.9, 0.5, 0.15]) {
        for (const xFraction of [0.5, 0.1, 0.9, 0.3, 0.7]) {
          const x = field.left + field.width * xFraction;
          const y = field.top + field.height * yFraction;
          if (!document.elementFromPoint(x, y)?.closest?.(".note-tile")) return { x, y };
        }
      }
      throw new Error("no empty playfield point");
    });
  }
  function relevantDiagnostics(trace) {
    return trace.filter((entry) => [
      "pointerdown", "pointerup", "pointercancel", "hit_resolved", "voice_start_request", "voice_release_request",
      "action_missed", "transport_sample", "voices_all_stopped", "transport_stop", "run_end", "audio_interruption",
      "visibility_change", "keyboard_down", "keyboard_up", "summary_snapshot", "layout_snapshot",
    ].includes(entry.event));
  }

  // No-touch accompaniment plus a neutral empty tap, on all three pieces.
  for (const [name, spec] of Object.entries(packages)) {
    await configure(spec, { bpm: spec.bpm, spatial: false });
    const label = `behavior-${name}-hands-off`;
    await beginCapture(label);
    const probeStart = await startRun();
    await sleep(3200);
    const empty = await emptyPoint();
    await page.mouse.click(empty.x, empty.y);
    await sleep(1200);
    const capture = await finishCapture(label, ["mix", "accompaniment", "soloDry"]);
    const stopped = await stopRun();
    const probe = await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart);
    results.hands_off.push({
      piece: name,
      empty_point: empty,
      capture,
      diagnostics: relevantDiagnostics(stopped.after),
      solo_signal_events: probe.filter((event) => event.event.startsWith("solo_signal")),
      empty_hits: stopped.after.filter((event) => event.event === "hit_resolved" && event.data.result === "empty"),
      misses: stopped.after.filter((event) => event.event === "action_missed"),
      voice_starts: stopped.after.filter((event) => event.event === "voice_start_request"),
      transport_samples: stopped.after.filter((event) => event.event === "transport_sample"),
    });
  }

  // Same first authored motif early and deliberately late: timing remains input-relative.
  for (const scenario of [
    { name: "early", offsetAfterTransportStartSeconds: -1, pointerHoldMs: 20 },
    { name: "late", offsetAfterTransportStartSeconds: 0.45, pointerHoldMs: 300 },
  ]) {
    await configure(packages.mountain, { bpm: 96, spatial: false });
    const label = `behavior-mountain-${scenario.name}-short`;
    await beginCapture(label);
    const probeStart = await startRun();
    if (scenario.offsetAfterTransportStartSeconds >= 0) {
      await page.waitForFunction(
        ([start, offset]) => {
          const starts = window.__MPQACapture.events.slice(start).filter((event) => event.event === "buffer_source_start").map((event) => event.when);
          return starts.length > 0 && window.__MPQACapture.context.currentTime >= Math.min(...starts) + offset;
        },
        [probeStart, scenario.offsetAfterTransportStartSeconds],
        { timeout: 10000 },
      );
    }
    const moving = await firstMovingTile();
    await page.mouse.move(moving.point.x, moving.point.y);
    await page.mouse.down();
    await sleep(scenario.pointerHoldMs);
    await page.mouse.up();
    await sleep(1400);
    const capture = await finishCapture(label, ["mix", "soloDry"]);
    const stopped = await stopRun();
    const probe = await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart);
    const starts = probe.filter((event) => event.event === "buffer_source_start").map((event) => event.when);
    const transportStart = Math.min(...starts);
    const pointer = stopped.before.find((event) => event.event === "pointerdown");
    const hit = stopped.before.find((event) => event.event === "hit_resolved" && event.data.result === "note");
    const voices = stopped.before.filter((event) => event.event === "voice_start_request");
    results.early_late_short.push({
      scenario: scenario.name,
      action_id: moving.actionId,
      pointer_hold_ms: scenario.pointerHoldMs,
      input_audio_s: pointer?.audio_s ?? null,
      transport_start_audio_s: transportStart,
      timing_error_beats: pointer ? (pointer.audio_s - transportStart) * 96 / 60 : null,
      expected_internal_offsets_s: hit?.data?.internal_offsets_s ?? [],
      observed_scheduled_offsets_s: pointer ? voices.map((voice) => voice.data.scheduled_audio_s - pointer.audio_s) : [],
      pointerup_release_requests_for_short: stopped.before.filter((event) => event.event === "voice_release_request" && event.data.reason === "pointerup"),
      capture,
      diagnostics: relevantDiagnostics(stopped.after),
    });
  }

  // Mountain: actual trusted touch cancel releases an explicit hold.
  {
    const spec = packages.mountain;
    await configure(spec, { timbre: "vcsl-hohner-special20-c-rev2", release: "articulated", spatial: true });
    const probeStart = await startRun();
    const target = await boundsInsidePlayfield(page.locator(`[data-action-id="${spec.hold}"]`));
    const label = "behavior-mountain-hold-pointercancel";
    await beginCapture(label);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: target.point.x, y: target.point.y, radiusX: 6, radiusY: 6, force: 1, id: 11 }] });
    await sleep(500);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await sleep(900);
    const capture = await finishCapture(label, ["mix", "soloDry", "wet"]);
    const stopped = await stopRun();
    results.holds.push({
      piece: "mountain",
      mode: "trusted-touch-pointercancel",
      action_id: spec.hold,
      capture,
      diagnostics: relevantDiagnostics(stopped.after),
      probe_events: (await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart)).filter((event) => ["pointerdown", "pointercancel", "solo_signal_onset", "solo_signal_ended"].includes(event.event)),
    });
  }

  // Rondo: two real touch points; remove the motif point first, then release the held point.
  {
    const spec = packages.rondo;
    await configure(spec, { timbre: "vsco2ce-solo-violin-rev2", release: "natural", spatial: true });
    const probeStart = await startRun();
    const hold = await boundsInsidePlayfield(page.locator(`[data-action-id="${spec.hold}"]`));
    let second = null;
    let secondActionId = null;
    const visible = page.locator(`.note-tile:not([hidden]):not([data-action-id="${spec.hold}"])`);
    for (let index = 0; index < await visible.count(); index += 1) {
      try {
        second = await boundsInsidePlayfield(visible.nth(index), 1500);
        if (second) {
          secondActionId = await visible.nth(index).getAttribute("data-action-id");
          break;
        }
      } catch {}
    }
    if (!second) throw new Error("no second simultaneous Rondo tile");
    const label = "behavior-rondo-hold-multitouch";
    await beginCapture(label);
    const cdp = await page.context().newCDPSession(page);
    const heldPoint = { x: hold.point.x, y: hold.point.y, radiusX: 6, radiusY: 6, force: 1, id: 21 };
    const motifPoint = { x: second.point.x, y: second.point.y, radiusX: 6, radiusY: 6, force: 1, id: 22 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [heldPoint, motifPoint] });
    await sleep(350);
    let partialReleaseAccepted = true;
    try {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [heldPoint] });
    } catch (error) {
      partialReleaseAccepted = false;
    }
    await sleep(350);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(900);
    const capture = await finishCapture(label, ["mix", "soloDry", "wet"]);
    const stopped = await stopRun();
    results.holds.push({
      piece: "rondo",
      mode: "trusted-two-point-touch",
      action_id: spec.hold,
      second_action_id: secondActionId,
      partial_release_command_accepted: partialReleaseAccepted,
      capture,
      diagnostics: relevantDiagnostics(stopped.after),
      probe_events: (await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart)).filter((event) => ["pointerdown", "pointerup", "pointercancel", "solo_signal_onset", "solo_signal_ended"].includes(event.event)),
    });
  }

  // Wellerman: pointer capture keeps the hold alive after the pointer leaves the tile/playfield.
  {
    const spec = packages.wellerman;
    await configure(spec, { timbre: "vsco2ce-solo-violin-rev2", release: "natural", spatial: false });
    const probeStart = await startRun();
    const target = await boundsInsidePlayfield(page.locator(`[data-action-id="${spec.hold}"]`), 25000);
    const label = "behavior-wellerman-hold-pointerleave";
    await beginCapture(label);
    await page.mouse.move(target.point.x, target.point.y);
    await page.mouse.down();
    await sleep(300);
    await page.mouse.move(target.field.x - 10, target.field.y + target.field.height / 2);
    await sleep(500);
    const traceBeforeUp = await page.evaluate(() => window.__MPQA__.trace());
    await page.mouse.up();
    await sleep(900);
    const capture = await finishCapture(label, ["mix", "soloDry"]);
    const stopped = await stopRun();
    results.holds.push({
      piece: "wellerman",
      mode: "pointer-capture-leave-then-up",
      action_id: spec.hold,
      release_requests_before_pointerup: traceBeforeUp.filter((event) => event.event === "voice_release_request"),
      capture,
      diagnostics: relevantDiagnostics(stopped.after),
      probe_events: (await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart)).filter((event) => ["pointerdown", "pointerup", "lostpointercapture", "solo_signal_onset", "solo_signal_ended"].includes(event.event)),
    });
  }

  // Desktop keys 1-4; a second keydown while held must be ignored as repeat.
  for (let lane = 0; lane < 4; lane += 1) {
    await configure(packages.rondo, { bpm: 132, spatial: false });
    await startRun();
    await boundsInsidePlayfield(page.locator(`[data-lane="${lane}"]:not([hidden])`).first(), 10000);
    const key = `Digit${lane + 1}`;
    await page.keyboard.down(key);
    await page.keyboard.down(key);
    await sleep(80);
    await page.keyboard.up(key);
    await sleep(150);
    const stopped = await stopRun();
    results.keyboard.push({
      key,
      diagnostics: relevantDiagnostics(stopped.after),
      keyboard_down_count: stopped.before.filter((event) => event.event === "keyboard_down" && event.data.code === key).length,
      note_hit_count: stopped.before.filter((event) => event.event === "hit_resolved" && event.data.result === "note").length,
    });
  }

  // A genuine visibility transition must stop voices; the offered restart starts a fresh run.
  {
    await configure(packages.mountain, { bpm: 132, spatial: false });
    const probeStart = await startRun();
    const moving = await firstMovingTile();
    await page.mouse.click(moving.point.x, moving.point.y);
    await sleep(100);
    const other = await page.context().newPage();
    await other.goto("about:blank");
    await other.bringToFront();
    await sleep(500);
    await page.bringToFront();
    const actualTabTransitionInterrupted = await page.locator("#interrupted-overlay").isVisible();
    if (!actualTabTransitionInterrupted) {
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, value: true });
        Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.locator("#interrupted-overlay").waitFor({ state: "visible", timeout: 5000 });
      await page.evaluate(() => {
        delete document.hidden;
        delete document.visibilityState;
        document.dispatchEvent(new Event("visibilitychange"));
      });
    }
    const interrupted = await page.evaluate(() => window.__MPQA__.trace());
    const probeInterrupted = await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart);
    await other.close();
    await page.locator("#interrupt-restart-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    await sleep(500);
    const restarted = await stopRun();
    results.background_restart = {
      interrupted_diagnostics: relevantDiagnostics(interrupted),
      scheduled_source_stops_after_background: probeInterrupted.filter((event) => event.event === "buffer_source_stop"),
      restarted_diagnostics: relevantDiagnostics(restarted.after),
      overlay_was_visible: true,
      actual_tab_transition_interrupted: actualTabTransitionInterrupted,
      method: actualTabTransitionInterrupted ? "headed-tab-visibility-transition" : "synthetic-visibility-handler-fallback",
      limitation: actualTabTransitionInterrupted ? null : "The headed CLI browser did not expose a real hidden document when another tab was foregrounded; mobile/system background remains unverified.",
    };
  }

  // Song change after a motif: manual stop must release/cancel before another package is prepared.
  {
    await configure(packages.mountain, { bpm: 132, spatial: false });
    const probeStart = await startRun();
    const moving = await firstMovingTile();
    await page.mouse.click(moving.point.x, moving.point.y);
    await sleep(100);
    const stopped = await stopRun();
    await page.locator("#package-select").selectOption(packages.rondo.id);
    await page.locator("#manual-tempo-input").fill("132");
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    await sleep(500);
    const next = await stopRun();
    results.song_change_stop = {
      stopped_diagnostics: relevantDiagnostics(stopped.after),
      stopped_probe: (await page.evaluate((start) => window.__MPQACapture.events.slice(start), probeStart)).filter((event) => ["buffer_source_stop", "solo_signal_onset", "solo_signal_ended"].includes(event.event)),
      next_package_diagnostics: relevantDiagnostics(next.after),
    };
  }

  // Complete one high-tempo no-touch run and inspect the user-visible summary.
  {
    await configure(packages.mountain, { bpm: 132, spatial: false });
    await page.locator("#start-button").click();
    await page.locator("#summary-view").waitFor({ state: "visible", timeout: 40000 });
    const trace = await page.evaluate(() => window.__MPQA__.trace());
    results.summary = {
      played_text: await page.locator("#summary-played").innerText(),
      missed_text: await page.locator("#summary-missed").innerText(),
      timing_text: await page.locator("#summary-timing").innerText(),
      holds_text: await page.locator("#summary-holds").innerText(),
      settings_text: await page.locator("#summary-settings").innerText(),
      diagnostics: relevantDiagnostics(trace),
    };
    await page.locator("#back-button").click();
  }

  results.limitations = [
    "Trusted Playwright mouse/keyboard and CDP touch are automated browser input, not a human two-thumb playability finding.",
    "MediaStreamDestination captures browser graph audio before the physical DAC/headphone path.",
    "Public v002 is not published and was not tested.",
  ];
  await saveJson("browser-behavior.json", results);
  return {
    hands_off: results.hands_off.map((row) => ({ piece: row.piece, accompaniment_peak: row.capture.peaks.accompaniment, solo_peak: row.capture.peaks.soloDry, misses: row.misses.length, empty_hits: row.empty_hits.length, voices: row.voice_starts.length })),
    early_late: results.early_late_short.map((row) => ({ scenario: row.scenario, timing_error_beats: row.timing_error_beats, pointerup_release_requests: row.pointerup_release_requests_for_short.length })),
    holds: results.holds.map((row) => ({ piece: row.piece, mode: row.mode, pointer_events: row.probe_events.map((event) => `${event.event}:${event.pointer_id ?? ""}`) })),
    keyboard: results.keyboard.map((row) => ({ key: row.key, downs: row.keyboard_down_count, hits: row.note_hit_count })),
    background_stops: results.background_restart.scheduled_source_stops_after_background.length,
    summary: results.summary,
    errors: { page: results.page_errors.length, console: results.console_errors.length },
  };
}
