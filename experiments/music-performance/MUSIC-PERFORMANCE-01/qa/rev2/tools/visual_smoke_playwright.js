async (page) => {
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/evidence/43a419271cd04862dd27ab01fe892317fb2be350";
  const cases = [
    { width: 390, height: 844, packageId: "r4d-music-mountain-king-rev2-slice-01", bpm: 96 },
    { width: 320, height: 700, packageId: "r4d-music-wellerman-rev2-01", bpm: 96 },
  ];
  const rows = [];
  for (const spec of cases) {
    await page.setViewportSize({ width: spec.width, height: spec.height });
    await page.locator("#setup-view").waitFor({ state: "visible" });
    await page.locator("#package-select").selectOption(spec.packageId);
    await page.locator("#manual-tempo-input").fill(String(spec.bpm));
    await page.locator("#timbre-select").selectOption("vsco2ce-solo-violin-rev2");
    await page.locator("#release-select").selectOption("natural");
    await page.locator("#spatial-fx-input").setChecked(true);
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    await page.waitForTimeout(1400);
    const metrics = await page.evaluate(() => {
      const field = document.querySelector("#playfield").getBoundingClientRect();
      const visibleTiles = [...document.querySelectorAll(".note-tile:not([hidden])")].map((tile) => {
        const box = tile.getBoundingClientRect();
        return {
          action_id: tile.dataset.actionId,
          lane: Number(tile.dataset.lane),
          state: tile.dataset.state,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        };
      });
      return {
        viewport: { width: innerWidth, height: innerHeight },
        document_scroll_width: document.documentElement.scrollWidth,
        body_scroll_width: document.body.scrollWidth,
        horizontal_overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > innerWidth,
        playfield: { x: field.x, y: field.y, width: field.width, height: field.height },
        visible_tiles: visibleTiles,
        lane_label_count: document.querySelectorAll(".lane-labels span").length,
        background_image: getComputedStyle(document.querySelector("#playfield")).backgroundImage,
      };
    });
    const filename = `visual-${spec.width}x${spec.height}.png`;
    await page.screenshot({ path: `${evidence}/${filename}`, fullPage: false });
    rows.push({ ...spec, screenshot: filename, metrics });
    await page.locator("#stop-button").click();
  }
  const result = {
    schema: "music-performance.rev2.visual-smoke.v1",
    candidate_commit: "43a419271cd04862dd27ab01fe892317fb2be350",
    cases: rows,
    limitation: "Desktop Chromium viewport emulation is not a physical mobile touch/layout or system-UI test.",
  };
  const promise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "visual-smoke.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, result);
  const download = await promise;
  await download.saveAs(`${evidence}/visual-smoke.json`);
  return rows.map((row) => ({ viewport: row.metrics.viewport, overflow: row.metrics.horizontal_overflow, lanes: row.metrics.lane_label_count, screenshot: row.screenshot }));
}
