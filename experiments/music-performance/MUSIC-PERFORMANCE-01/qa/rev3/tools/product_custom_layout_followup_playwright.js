async (page) => {
  const candidate = "089fbda617b62453b50b8a1ba4561bafc30b6800";
  const evidence = `E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/${candidate}`;
  const result = { schema: "r4d.music-performance.rev3.custom-layout-ui-followup.v1", candidate_commit: candidate, page_errors: [], console_errors: [] };
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  await page.goto(`http://127.0.0.1:8877/runtime/?qa=1&qa_candidate=${candidate}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator("#start-button").click();
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
  await page.locator("#control-launcher").click();
  await page.locator('[data-control-tab="layout"]').click();
  const appliedBefore = await page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  await page.locator("#custom-set-name").fill("QA custom set");
  await page.locator("#custom-set-name").dispatchEvent("input");
  await page.locator("#layout-preset").selectOption("custom");
  const pendingCustom = await page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const pendingCustomState = await page.locator("#layout-state").textContent();
  const pendingCustomFacts = await page.locator("#layout-facts").textContent();
  await page.locator("#layout-rebuild-button").click();
  await page.locator("#performance-view").waitFor({ state: "visible" });
  const customApplied = await page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  await page.locator("#control-launcher").click();
  await page.locator('[data-control-tab="layout"]').click();
  await page.locator("#layout-preset").selectOption("v002-control");
  const pendingControl = await page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const pendingControlState = await page.locator("#layout-state").textContent();
  await page.locator("#layout-rebuild-button").click();
  await page.locator("#performance-view").waitFor({ state: "visible" });
  const controlApplied = await page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  result.transitions = {
    applied_before: appliedBefore.appliedLayoutIdentity,
    pending_custom: pendingCustom.pendingLayoutIdentity,
    pending_custom_requires_rebuild: pendingCustom.pendingRequiresRebuild,
    pending_custom_state: pendingCustomState,
    pending_custom_facts: pendingCustomFacts,
    custom_applied: customApplied.appliedLayoutIdentity,
    custom_named_sets: customApplied.packageSettings.namedSets,
    pending_control: pendingControl.pendingLayoutIdentity,
    pending_control_requires_rebuild: pendingControl.pendingRequiresRebuild,
    pending_control_state: pendingControlState,
    control_applied: controlApplied.appliedLayoutIdentity,
    control_is_exact_v002: controlApplied.appliedLayoutIdentity === `v002:1dd0681a3ce406f97a57c838b6e34da85917ffc2:r4d-music-mountain-king-rev2-slice-01:two-thumb-easy-rev2-product-2`,
  };
  const downloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    anchor.download = "product-custom-layout-followup.json";
    anchor.click();
  }, result);
  const download = await downloadPromise;
  await download.saveAs(`${evidence}/product-custom-layout-followup.json`);
  return result;
}
