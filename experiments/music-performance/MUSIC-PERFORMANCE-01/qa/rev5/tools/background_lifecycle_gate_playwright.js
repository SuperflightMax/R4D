async (page) => {
  const candidate = process.env.QA_CANDIDATE;
  const runtimeTree = process.env.QA_RUNTIME_TREE;
  const evidence = process.env.QA_EVIDENCE_DIR;
  const probePath = process.env.QA_PROBE_PATH;
  if (!probePath) throw new Error("QA_PROBE_PATH must point to qa/tools/browser-probe-rev1.js");
  const url = `http://127.0.0.1:8895/?privateAstraOverlay=1&qa=1&qa_candidate=${candidate}&qa_tree_sha256=${runtimeTree}&qa_scenario=rev5-background-lifecycle`;
  const result = { candidate_commit: candidate, runtime_tree: runtimeTree, before: null, after: null, events: [], pointer: [], assertions: {}, errors: [] };
  page.on("pageerror", (error) => result.errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") result.errors.push(message.text()); });
  await page.addInitScript({ path: probePath });
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await page.context().newCDPSession(page);
  const sleep = (ms) => page.waitForTimeout(ms);
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !document.querySelector("#start-button")?.disabled);
  const startBox = await page.locator("#start-button").boundingBox();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x: startBox.x + startBox.width / 2, y: startBox.y + startBox.height / 2, radiusX: 6, radiusY: 6, force: 1 }] });
  await sleep(45);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 180000 });
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime")?.session?.beat >= 0, null, { timeout: 30000 });
  result.before = await runtime();
  const traceAt = await page.evaluate(() => window.__MPQA__.trace().length);
  await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
  await new Promise((resolve) => setTimeout(resolve, 700));
  await cdp.send("Page.setWebLifecycleState", { state: "active" });
  await sleep(300);
  result.after = await runtime();
  result.events = await page.evaluate((at) => window.__MPQA__.trace().slice(at).filter((item) => ["visibility_change", "audio_interruption", "transport_stop"].includes(item.event)), traceAt);
  const visible = await page.locator("#interrupted-overlay").isVisible();
  if (visible) {
    const box = await page.locator("#interrupt-continue-button").boundingBox();
    const probeAt = await page.evaluate(() => window.__MPQACapture.events.length);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 2, x: box.x + box.width / 2, y: box.y + box.height / 2, radiusX: 6, radiusY: 6, force: 1 }] });
    await sleep(45);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(300);
    result.pointer = await page.evaluate((at) => window.__MPQACapture.events.slice(at).filter((item) => item.event.startsWith("pointer")), probeAt);
  }
  const resumed = await runtime();
  result.assertions = {
    lifecycle_interrupted: result.events.some((item) => item.event === "visibility_change" && item.data?.state === "hidden") && result.events.some((item) => item.event === "audio_interruption"),
    interruption_overlay: visible,
    trusted_continue: result.pointer.some((item) => item.event === "pointerdown" && item.trusted && item.pointer_type === "touch"),
    continue_running_without_reset: resumed.session?.status === "running" && resumed.session?.beat >= result.after.session?.beat,
    no_errors: result.errors.length === 0,
  };
  await page.screenshot({ path: `${evidence}/390x844-after-background-return.png` });
  return result;
}
