async (page) => {
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/evidence/43a419271cd04862dd27ab01fe892317fb2be350";
  const packages = {
    rondo: { id: "r4d-music-rondo-alla-turca-rev2-01", bpm: 132, hold: "rondo-action-016" },
    wellerman: { id: "r4d-music-wellerman-rev2-01", bpm: 120, hold: "wellerman-action-016" },
  };
  const sleep = (ms) => page.waitForTimeout(ms);
  async function configure(spec, spatial = true) {
    await page.locator("#setup-view").waitFor({ state: "visible" });
    await page.locator("#package-select").selectOption(spec.id);
    await page.locator("#manual-tempo-input").fill(String(spec.bpm));
    await page.locator("#timbre-select").selectOption("vsco2ce-solo-violin-rev2");
    await page.locator("#release-select").selectOption("natural");
    await page.locator("#spatial-fx-input").setChecked(spatial);
  }
  async function start() {
    const probeStart = await page.evaluate(() => window.__MPQACapture.events.length);
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    return probeStart;
  }
  async function headPoint(locator, timeout = 25000) {
    const field = await page.locator("#playfield").boundingBox();
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await locator.count()) {
        const head = locator.locator(".note-head");
        const box = await head.boundingBox();
        if (box) {
          const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
          if (point.x > field.x && point.x < field.x + field.width && point.y > field.y && point.y < field.y + field.height) {
            return { point, field, actionId: await locator.getAttribute("data-action-id") };
          }
        }
      }
      await sleep(16);
    }
    throw new Error("note head did not enter playfield");
  }
  async function captureStart(label) {
    await page.evaluate((name) => {
      for (const key of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[key] = 0;
      window.__MPQACapture.startCapture(name);
    }, label);
  }
  async function captureStop(label, tracks) {
    const sizes = await page.evaluate((name) => window.__MPQACapture.stopCapture(name), label);
    const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
    for (const track of tracks) {
      const promise = page.waitForEvent("download");
      await page.evaluate(([name, trackName]) => window.__MPQACapture.downloadCapture(name, trackName), [label, track]);
      const download = await promise;
      await download.saveAs(`${evidence}/${label}-${track}.webm`);
    }
    await page.evaluate((name) => window.__MPQACapture.captures.delete(name), label);
    return { sizes, peaks };
  }
  const result = {
    schema: "music-performance.rev2.pointer-followup.v1",
    candidate_commit: "43a419271cd04862dd27ab01fe892317fb2be350",
    cases: [],
  };

  // Hold touch remains active while an independent trusted mouse pointer plays/releases a motif.
  {
    const spec = packages.rondo;
    await configure(spec, true);
    const probeStart = await start();
    const hold = await headPoint(page.locator(`[data-action-id="${spec.hold}"][data-state="pending"]`));
    const candidates = page.locator(`.note-tile:not([hidden])[data-state="pending"]:not([data-action-id="${spec.hold}"])`);
    let motif = null;
    let motifLocator = null;
    for (let i = 0; i < await candidates.count(); i += 1) {
      try {
        motif = await headPoint(candidates.nth(i), 1000);
        if (motif) {
          motifLocator = candidates.nth(i);
          break;
        }
      } catch {}
    }
    if (!motif) throw new Error("no simultaneous motif for mixed-pointer check");
    const label = "followup-rondo-hold-independent-pointer";
    await captureStart(label);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...hold.point, radiusX: 6, radiusY: 6, force: 1, id: 31 }] });
    await sleep(120);
    await motifLocator.click({ force: true, delay: 140 });
    const afterMouseRelease = await page.evaluate(() => window.__MPQA__.trace());
    await sleep(300);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(900);
    const capture = await captureStop(label, ["mix", "soloDry", "wet"]);
    const beforeStop = await page.evaluate(() => window.__MPQA__.trace());
    await page.locator("#stop-button").click();
    const probe = await page.evaluate((startIndex) => window.__MPQACapture.events.slice(startIndex), probeStart);
    result.cases.push({
      id: "rondo-hold-plus-independent-motif-pointer",
      hold_action_id: hold.actionId,
      motif_action_id: motif.actionId,
      capture,
      accepted_hits: beforeStop.filter((event) => event.event === "hit_resolved" && event.data.result === "note"),
      releases_before_touch_end: afterMouseRelease.filter((event) => event.event === "voice_release_request"),
      all_releases: beforeStop.filter((event) => event.event === "voice_release_request"),
      pointer_events: probe.filter((event) => ["pointerdown", "pointerup", "pointercancel"].includes(event.event)),
    });
  }

  // Leaving the Wellerman hold tile/playfield must not release before pointerup.
  {
    const spec = packages.wellerman;
    await configure(spec, false);
    const probeStart = await start();
    const holdLocator = page.locator(`[data-action-id="${spec.hold}"][data-state="pending"]`);
    const hold = await headPoint(holdLocator, 30000);
    const label = "followup-wellerman-hold-pointerleave";
    await captureStart(label);
    await holdLocator.hover({ force: true });
    await page.mouse.down();
    await sleep(250);
    await page.mouse.move(hold.field.x - 12, hold.field.y + hold.field.height / 2);
    await sleep(500);
    const beforeUp = await page.evaluate(() => window.__MPQA__.trace());
    await page.mouse.up();
    await sleep(900);
    const capture = await captureStop(label, ["mix", "soloDry"]);
    const afterUp = await page.evaluate(() => window.__MPQA__.trace());
    await page.locator("#stop-button").click();
    const probe = await page.evaluate((startIndex) => window.__MPQACapture.events.slice(startIndex), probeStart);
    result.cases.push({
      id: "wellerman-hold-pointer-capture-leave",
      hold_action_id: hold.actionId,
      capture,
      accepted_hits: afterUp.filter((event) => event.event === "hit_resolved" && event.data.result === "note"),
      releases_before_pointerup: beforeUp.filter((event) => event.event === "voice_release_request"),
      releases_after_pointerup: afterUp.filter((event) => event.event === "voice_release_request"),
      pointer_events: probe.filter((event) => ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"].includes(event.event)),
    });
  }

  // Deliberate overlap burst: multiple accepted authored actions, real graph peak/headroom capture.
  {
    const spec = packages.rondo;
    await configure(spec, true);
    await start();
    const label = "followup-rondo-overlap-headroom";
    await captureStart(label);
    const tapped = [];
    const deadline = Date.now() + 5000;
    while (tapped.length < 4 && Date.now() < deadline) {
      const candidates = page.locator('.note-tile:not([hidden])[data-state="pending"]');
      for (let i = 0; i < await candidates.count() && tapped.length < 4; i += 1) {
        const locator = candidates.nth(i);
        const id = await locator.getAttribute("data-action-id");
        if (tapped.includes(id)) continue;
        try {
          const target = await headPoint(locator, 300);
          await page.mouse.click(target.point.x, target.point.y);
          tapped.push(id);
          await sleep(45);
        } catch {}
      }
      await sleep(16);
    }
    await sleep(1500);
    const capture = await captureStop(label, ["mix", "soloDry", "wet"]);
    const trace = await page.evaluate(() => window.__MPQA__.trace());
    await page.locator("#stop-button").click();
    result.cases.push({
      id: "rondo-four-action-overlap-headroom",
      tapped_action_ids: tapped,
      accepted_hits: trace.filter((event) => event.event === "hit_resolved" && event.data.result === "note"),
      capture,
    });
  }

  const promise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "browser-pointer-followup.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, result);
  const download = await promise;
  await download.saveAs(`${evidence}/browser-pointer-followup.json`);
  return result.cases.map((row) => ({
    id: row.id,
    hits: row.accepted_hits.length,
    peaks: row.capture.peaks,
    before_release_count: row.releases_before_touch_end?.length ?? row.releases_before_pointerup?.length ?? null,
    after_release_count: row.all_releases?.length ?? row.releases_after_pointerup?.length ?? null,
  }));
}
