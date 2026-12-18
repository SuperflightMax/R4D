async (page) => {
  const candidate = process.env.QA_CANDIDATE;
  const runtimeTree = process.env.QA_RUNTIME_TREE;
  const probePath = process.env.QA_PROBE_PATH;
  const evidence = process.env.QA_EVIDENCE_DIR;
  const target = new URL(process.env.QA_BASE_URL || "http://127.0.0.1:8897/");
  target.searchParams.set("qa", "1");
  target.searchParams.set("qa_candidate", candidate);
  target.searchParams.set("qa_tree_sha256", runtimeTree);
  target.searchParams.set("qa_scenario", "staged-v009-controls");
  const requests = [];
  const errors = { console: [], page: [], request: [], http: [] };
  page.on("request", (request) => requests.push({ url: request.url(), type: request.resourceType() }));
  page.on("requestfailed", (request) => errors.request.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" }));
  page.on("pageerror", (error) => errors.page.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.console.push(message.text()); });
  page.on("response", (response) => { if (response.status() >= 400) errors.http.push({ status: response.status(), url: response.url() }); });
  await page.addInitScript({ path: probePath });
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await page.context().newCDPSession(page);
  const sleep = (ms) => page.waitForTimeout(ms);
  const trace = () => page.evaluate(() => window.__MPQA__.trace());
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));

  async function rawTap(selector, id) {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`missing box ${selector}`);
    const x = box.x + box.width / 2;
    const y = box.y + Math.min(box.height / 2, 26);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y, radiusX: 7, radiusY: 7, force: 1 }] });
    await sleep(50);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(90);
  }

  async function rawSwipe(id) {
    const x = 195;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y: 760, radiusX: 8, radiusY: 8, force: 1 }] });
    for (let step = 1; step <= 8; step += 1) {
      const y = 760 - step * 55;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id, x, y, radiusX: 8, radiusY: 8, force: 1 }] });
      await sleep(18);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(100);
  }

  async function reach(selector, id) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const box = await page.locator(selector).boundingBox();
      if (box && box.y >= 0 && box.y + box.height <= 844) return true;
      await rawSwipe(id + attempt);
    }
    const box = await page.locator(selector).boundingBox();
    return Boolean(box && box.y >= 0 && box.y + box.height <= 844);
  }

  async function setSetupBpm(value) {
    await page.locator("#manual-tempo-input").fill(String(value));
    await page.locator("#manual-tempo-input").dispatchEvent("change");
    await sleep(80);
  }

  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll("#package-select option").length === 9, null, { timeout: 30000 });
  const ids = await page.locator("#package-select option").evaluateAll((items) => items.map((item) => item.value));
  const initialStatus = await page.locator("#setup-status").textContent();
  await page.locator("#package-select").selectOption("r4d-music-shchedryk-industrial-rev5-01");
  await setSetupBpm(130);
  await page.locator("#package-select").selectOption("r4d-music-jingle-western-rev5-01");
  await setSetupBpm(146);
  await page.locator("#package-select").selectOption("r4d-music-shchedryk-industrial-rev5-01");
  const restoredA = Number(await page.locator("#manual-tempo-input").inputValue());
  await page.locator("#package-select").selectOption("r4d-music-jingle-western-rev5-01");
  const restoredB = Number(await page.locator("#manual-tempo-input").inputValue());
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#package-select option").length === 9, null, { timeout: 30000 });
  const reloadPackage = await page.locator("#package-select").inputValue();
  const reloadBpm = Number(await page.locator("#manual-tempo-input").inputValue());
  if (!await reach("#start-button", 100)) throw new Error("Start not naturally reachable");
  const prepareAt = requests.length;
  await rawTap("#start-button", 110);
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 240000 });
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.status === "running", null, { timeout: 30000 });
  const preparedRequests = requests.slice(prepareAt).length;

  await rawTap("#control-launcher", 120);
  await page.locator("#control-overlay").waitFor({ state: "visible" });
  const pausedA = await runtime();
  await sleep(600);
  const pausedB = await runtime();
  const soundState = await page.locator("#control-sound-state").textContent();
  await page.locator('[data-control-tab="sound"]').click();
  const gameplayBaseline = { requests: requests.length, trace: (await trace()).length };
  const previews = [];
  for (const [index, kind] of ["reference", "solo", "accompaniment", "together"].entries()) {
    const selector = `[data-preview="${kind}"]`;
    if (!await reach(selector, 200 + index * 10)) throw new Error(`preview ${kind} not reachable`);
    const beforeTrace = (await trace()).length;
    const beforeRequests = requests.length;
    await page.evaluate(() => { for (const key of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[key] = 0; });
    await rawTap(selector, 300 + index * 2);
    await sleep(800);
    const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
    await rawTap(selector, 301 + index * 2);
    const events = (await trace()).slice(beforeTrace);
    previews.push({
      kind,
      peaks,
      requests: requests.length - beforeRequests,
      start: events.find((item) => item.event === "preview_start") ?? null,
      fetch_decode: events.filter((item) => ["resource_request_start", "fetch_start", "decode_start"].includes(item.event)),
    });
  }
  await page.locator('[data-control-tab="game"]').click();
  const bpmAt = (await trace()).length;
  await page.locator("#control-bpm").fill("98");
  await page.locator("#control-bpm").dispatchEvent("change");
  await page.waitForFunction(() => !document.querySelector("#continue-button")?.disabled, null, { timeout: 240000 });
  await page.locator("#control-bpm").fill("146");
  await page.locator("#control-bpm").dispatchEvent("change");
  await page.waitForFunction(() => !document.querySelector("#continue-button")?.disabled, null, { timeout: 240000 });
  const bpmEvents = (await trace()).slice(bpmAt);
  await rawTap("#continue-button", 400);
  await page.locator("#control-overlay").waitFor({ state: "hidden" });
  const afterContinue = await runtime();
  await page.screenshot({ path: `${evidence}/390x844-after-continue.png` });

  const postInputTrace = (await trace()).slice(gameplayBaseline.trace);
  const result = {
    schema: "r4d.music-performance.rev5.staged-v009-controls-browser.v1",
    candidate_commit: candidate,
    runtime_tree: runtimeTree,
    package_ids: ids,
    initial_status: initialStatus,
    persistence: { restored_a_bpm: restoredA, restored_b_bpm: restoredB, reload_package: reloadPackage, reload_bpm: reloadBpm },
    prepared_requests: preparedRequests,
    pause: {
      before: { beat: pausedA.session?.beat, logical_s: pausedA.session?.logicalSeconds },
      after: { beat: pausedB.session?.beat, logical_s: pausedB.session?.logicalSeconds },
      sound_state: soundState,
    },
    previews,
    bpm: {
      pitch_preserving: bpmEvents.filter((item) => item.event === "tempo_stretch_end"),
      fetch_decode: bpmEvents.filter((item) => ["resource_request_start", "fetch_start", "decode_start"].includes(item.event)),
      after_continue_bpm: afterContinue.session?.bpm,
    },
    post_gameplay_requests: requests.length - gameplayBaseline.requests,
    post_gameplay_fetch_decode: postInputTrace.filter((item) => ["resource_request_start", "fetch_start", "decode_start"].includes(item.event)),
    errors,
    assertions: {},
    limitations: [
      "Headed desktop Chromium touch emulation is not a physical Android phone.",
      "Browser PCM and transport diagnostics stop before the OS mixer, headphones and acoustic path.",
    ],
  };
  result.assertions = {
    nine_packages_default_shchedryk: ids.length === 9 && ids[0] === "r4d-music-shchedryk-industrial-rev5-01",
    persistence_a_b_a_reload: restoredA === 130 && restoredB === 146 && reloadPackage === "r4d-music-jingle-western-rev5-01" && reloadBpm === 146,
    pause_frozen: result.pause.before.beat === result.pause.after.beat && result.pause.before.logical_s === result.pause.after.logical_s,
    public_label_honest: initialStatus.includes("PUBLIC v009 CANDIDATE") && soundState.includes("public Review derivative") && soundState.includes("слуховая приёмка не заявлена"),
    four_previews_pcm: previews.length === 4 && previews.every((item) => item.start?.data?.separate_transport === true && item.peaks.mix > 0),
    backing_preview_no_solo: previews.find((item) => item.kind === "accompaniment")?.peaks?.soloDry === 0,
    preview_no_request_fetch_decode: previews.every((item) => item.requests === 0 && item.fetch_decode.length === 0),
    bpm_pitch_preserved: result.bpm.pitch_preserving.length >= 1 && result.bpm.pitch_preserving.every((item) => item.data?.pitch_preserved === true) && result.bpm.after_continue_bpm === 146,
    bpm_no_fetch_decode: result.bpm.fetch_decode.length === 0,
    post_gameplay_network_zero: result.post_gameplay_requests === 0 && result.post_gameplay_fetch_decode.length === 0,
    clean_errors: Object.values(errors).every((items) => items.length === 0),
  };
  return result;
}
