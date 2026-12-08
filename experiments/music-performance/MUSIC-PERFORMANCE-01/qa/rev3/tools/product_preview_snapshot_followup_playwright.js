async (page) => {
  const candidate = "089fbda617b62453b50b8a1ba4561bafc30b6800";
  const evidence = `E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/${candidate}`;
  const url = `http://127.0.0.1:8877/runtime/?qa=1&qa_candidate=${candidate}`;
  const result = { schema: "r4d.music-performance.rev3.preview-snapshot-followup.v1", candidate_commit: candidate, page_errors: [], console_errors: [] };
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  await page.addInitScript({ path: "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/browser-probe-rev1.js" });
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator("#start-button").click();
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
  await page.locator("#control-launcher").click();
  const before = await page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  await page.locator('[data-control-tab="sound"]').click();
  await page.evaluate(() => {
    for (const name of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[name] = 0;
    window.__MPQACapture.startCapture("rev3-preview-accompaniment");
  });
  const traceAt = await page.evaluate(() => window.__MPQA__.trace().length);
  await page.locator('[data-preview="accompaniment"]').click();
  await page.waitForTimeout(1100);
  const after = await page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const sizes = await page.evaluate(() => window.__MPQACapture.stopCapture("rev3-preview-accompaniment"));
  const peaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
  const downloadPromise = page.waitForEvent("download");
  await page.evaluate(() => window.__MPQACapture.downloadCapture("rev3-preview-accompaniment", "accompaniment"));
  const capture = await downloadPromise;
  await capture.saveAs(`${evidence}/rev3-preview-accompaniment.webm`);
  await page.locator('[data-preview="accompaniment"]').click();
  const previewTrace = await page.evaluate((start) => window.__MPQA__.trace().slice(start), traceAt);
  result.preview = {
    beat_before: before.session.beat,
    beat_after_wall_wait: after.session.beat,
    logical_before: before.session.logicalSeconds,
    logical_after_wall_wait: after.session.logicalSeconds,
    capture_sizes: sizes,
    peaks,
    trace: previewTrace.filter((item) => ["preview_start", "preview_stop", "voice_start_request"].includes(item.event)),
  };
  await page.locator('[data-control-tab="layout"]').click();
  await page.locator("#snapshot-copy-button").click();
  const mountainSnapshot = await page.locator("#snapshot-import").inputValue();
  await page.locator('[data-control-tab="game"]').click();
  await page.locator("#end-attempt-button").click();
  await page.locator("#package-select").selectOption("r4d-music-rondo-alla-turca-rev2-01");
  await page.locator("#start-button").click();
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
  await page.locator("#control-launcher").click();
  await page.locator('[data-control-tab="layout"]').click();
  await page.locator("#snapshot-import").fill(mountainSnapshot);
  await page.locator("#snapshot-validate-button").click();
  result.cross_package_snapshot = {
    feedback: await page.locator("#snapshot-feedback").textContent(),
    apply_disabled: await page.locator("#snapshot-apply-button").isDisabled(),
  };
  const resultDownloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    anchor.download = "product-preview-snapshot-followup.json";
    anchor.click();
  }, result);
  const resultDownload = await resultDownloadPromise;
  await resultDownload.saveAs(`${evidence}/product-preview-snapshot-followup.json`);
  return result;
}
