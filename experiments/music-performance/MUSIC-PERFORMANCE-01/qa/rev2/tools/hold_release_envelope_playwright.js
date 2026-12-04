async (page) => {
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/evidence/1dd0681a3ce406f97a57c838b6e34da85917ffc2";
  await page.locator("#setup-view").waitFor({ state: "visible" });
  await page.locator("#package-select").selectOption("r4d-music-mountain-king-rev2-slice-01");
  await page.locator("#manual-tempo-input").fill("132");
  await page.locator("#timbre-select").selectOption("vsco2ce-solo-violin-rev2");
  await page.locator("#release-select").selectOption("natural");
  await page.locator("#spatial-fx-input").setChecked(true);
  await page.locator("#start-button").click();
  await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
  const hold = page.locator('[data-action-id="mk-action-08"][data-state="pending"]');
  const field = await page.locator("#playfield").boundingBox();
  let point = null;
  const deadline = Date.now() + 15000;
  while (!point && Date.now() < deadline) {
    if (await hold.count()) {
      const box = await hold.locator(".note-head").boundingBox();
      if (box) {
        const candidate = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        if (candidate.x > field.x && candidate.x < field.x + field.width && candidate.y > field.y && candidate.y < field.y + field.height) point = candidate;
      }
    }
    if (!point) await page.waitForTimeout(8);
  }
  if (!point) throw new Error("hold head never entered playfield");
  await page.evaluate(() => {
    const qa = window.__MPQACapture;
    const frames = {
      soloDry: new Float32Array(qa.analysers.soloDry.fftSize),
      wet: new Float32Array(qa.analysers.wet.fftSize),
    };
    const envelope = { rows: [], release_audio_s: null };
    envelope.timer = setInterval(() => {
      const row = { audio_s: qa.context.currentTime };
      for (const name of ["soloDry", "wet"]) {
        qa.analysers[name].getFloatTimeDomainData(frames[name]);
        let peak = 0;
        for (const value of frames[name]) peak = Math.max(peak, Math.abs(value));
        row[name] = peak;
      }
      envelope.rows.push(row);
    }, 2);
    window.__MPQAEnvelope = envelope;
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...point, radiusX: 6, radiusY: 6, force: 1, id: 41 }] });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__MPQAEnvelope.release_audio_s = window.__MPQACapture.context.currentTime; });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await page.waitForTimeout(1200);
  const envelope = await page.evaluate(() => {
    clearInterval(window.__MPQAEnvelope.timer);
    const { rows, release_audio_s } = window.__MPQAEnvelope;
    delete window.__MPQAEnvelope;
    return { rows, release_audio_s };
  });
  const trace = await page.evaluate(() => window.__MPQA__.trace());
  await page.locator("#stop-button").click();
  const threshold = 0.0001;
  const after = envelope.rows.filter((row) => row.audio_s >= envelope.release_audio_s);
  const lastDry = after.filter((row) => row.soloDry >= threshold).at(-1)?.audio_s ?? null;
  const lastWet = after.filter((row) => row.wet >= threshold).at(-1)?.audio_s ?? null;
  const result = {
    schema: "music-performance.rev2.hold-release-envelope.v1",
    candidate_commit: "1dd0681a3ce406f97a57c838b6e34da85917ffc2",
    action_id: "mk-action-08",
    release_method: "trusted CDP touchCancel",
    threshold,
    release_audio_s: envelope.release_audio_s,
    dry_last_above_threshold_audio_s: lastDry,
    wet_last_above_threshold_audio_s: lastWet,
    dry_after_release_ms: lastDry === null ? null : (lastDry - envelope.release_audio_s) * 1000,
    wet_after_release_ms: lastWet === null ? null : (lastWet - envelope.release_audio_s) * 1000,
    wet_minus_dry_tail_ms: lastDry === null || lastWet === null ? null : (lastWet - lastDry) * 1000,
    envelope_rows: envelope.rows,
    voice_release_requests: trace.filter((event) => event.event === "voice_release_request"),
  };
  const promise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "hold-release-envelope.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, result);
  const download = await promise;
  await download.saveAs(`${evidence}/hold-release-envelope.json`);
  return {
    release_requests: result.voice_release_requests.length,
    dry_after_release_ms: result.dry_after_release_ms,
    wet_after_release_ms: result.wet_after_release_ms,
    wet_minus_dry_tail_ms: result.wet_minus_dry_tail_ms,
  };
}
