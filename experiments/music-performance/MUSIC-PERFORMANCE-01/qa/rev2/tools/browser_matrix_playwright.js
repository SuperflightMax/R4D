async (page) => {
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev2/evidence/1dd0681a3ce406f97a57c838b6e34da85917ffc2";
  const packages = [
    {
      id: "r4d-music-mountain-king-rev2-slice-01",
      slug: "mountain",
      bpm: [72, 96, 132],
    },
    {
      id: "r4d-music-rondo-alla-turca-rev2-01",
      slug: "rondo",
      bpm: [84, 108, 132],
    },
    {
      id: "r4d-music-wellerman-rev2-01",
      slug: "wellerman",
      bpm: [72, 96, 120],
    },
  ];
  const variants = (points) => [
    { bpm: points[0], timbre: "vsco2ce-solo-violin-rev2", release: "natural", spatial: false, tag: "min-violin-natural-dry" },
    { bpm: points[1], timbre: "vsco2ce-solo-violin-rev2", release: "natural", spatial: false, tag: "default-violin-natural-dry" },
    { bpm: points[2], timbre: "vsco2ce-solo-violin-rev2", release: "natural", spatial: false, tag: "max-violin-natural-dry" },
    { bpm: points[1], timbre: "vsco2ce-solo-violin-rev2", release: "articulated", spatial: true, tag: "violin-articulated-spatial" },
    { bpm: points[1], timbre: "vcsl-hohner-special20-c-rev2", release: "natural", spatial: false, tag: "harmonica-natural-dry" },
    { bpm: points[1], timbre: "vcsl-hohner-special20-c-rev2", release: "articulated", spatial: true, tag: "harmonica-articulated-spatial" },
  ];

  const sleep = (milliseconds) => page.waitForTimeout(milliseconds);
  async function saveCapture(label, track, filename) {
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(([captureLabel, trackName]) => window.__MPQACapture.downloadCapture(captureLabel, trackName), [label, track]);
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${filename}`);
  }
  async function saveJson(filename, payload) {
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(
      ([name, value]) => {
        const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = name;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      [filename, payload],
    );
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${filename}`);
  }
  async function trustedTapMovingTile() {
    const playfield = await page.locator("#playfield").boundingBox();
    if (!playfield) throw new Error("playfield has no bounding box");
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      const tiles = page.locator('.note-tile:not([hidden])[data-state="pending"]');
      const count = await tiles.count();
      for (let index = 0; index < count; index += 1) {
        const tile = tiles.nth(index);
        const head = tile.locator(".note-head");
        const box = await head.boundingBox();
        if (!box) continue;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        if (x >= playfield.x + 8 && x <= playfield.x + playfield.width - 8 && y >= playfield.y + 48 && y <= playfield.y + playfield.height - 48) {
          const actionId = await tile.getAttribute("data-action-id");
          await head.click({ force: true, delay: 24 });
          return actionId;
        }
      }
      await sleep(16);
    }
    throw new Error("no moving tile entered the tappable playfield within 10 seconds");
  }

  const rows = [];
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  let firstRun = true;
  for (const packageSpec of packages) {
    for (const variant of variants(packageSpec.bpm)) {
      const label = `${packageSpec.slug}-${variant.tag}`;
      await page.locator("#package-select").selectOption(packageSpec.id);
      await page.locator("#manual-tempo-input").fill(String(variant.bpm));
      await page.locator("#timbre-select").selectOption(variant.timbre);
      await page.locator("#release-select").selectOption(variant.release);
      await page.locator("#spatial-fx-input").setChecked(variant.spatial);
      await page.waitForFunction(() => !document.querySelector("#start-button").disabled);

      const eventStart = await page.evaluate(() => window.__MPQACapture.events.length);
      await page.evaluate((captureLabel) => {
        const capture = window.__MPQACapture;
        for (const name of Object.keys(capture.peaks)) capture.peaks[name] = 0;
        if (capture.context) capture.startCapture(captureLabel);
        else capture.autoLabel = captureLabel;
      }, label);

      const firstGestureStarted = Date.now();
      await page.locator("#start-button").click();
      await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
      const preparedAfterMs = Date.now() - firstGestureStarted;
      const tappedActionId = await trustedTapMovingTile();
      await sleep(1200);
      const sizes = await page.evaluate((captureLabel) => window.__MPQACapture.stopCapture(captureLabel), label);
      const diagnosticsBeforeStop = await page.evaluate(() => window.__MPQA__.trace());
      await page.locator("#stop-button").click();
      const diagnostics = await page.evaluate(() => window.__MPQA__.trace());
      const probe = await page.evaluate((start) => ({
        events: window.__MPQACapture.events.slice(start),
        peaks: { ...window.__MPQACapture.peaks },
        graph: window.__MPQACapture.graph,
      }), eventStart);

      await saveCapture(label, "mix", `${label}-mix.webm`);
      await saveCapture(label, "soloDry", `${label}-soloDry.webm`);
      if (firstRun || variant.spatial) {
        await saveCapture(label, "accompaniment", `${label}-accompaniment.webm`);
        await saveCapture(label, "wet", `${label}-wet.webm`);
      }
      await page.evaluate((captureLabel) => {
        window.__MPQACapture.captures.delete(captureLabel);
        window.__MPQACapture.autoLabel = null;
      }, label);

      const pointer = probe.events.find(
        (event) => event.event === "pointerdown" && ["note-tile", "note-head"].some((name) => event.target?.includes?.(name)),
      );
      const rendered = probe.events.find((event) => event.event === "solo_signal_onset" && (!pointer || event.audio_s >= pointer.audio_s));
      const runtimePointer = diagnosticsBeforeStop.find((event) => event.event === "pointerdown");
      const hit = diagnosticsBeforeStop.find((event) => event.event === "hit_resolved" && event.data.result === "note");
      const voices = diagnosticsBeforeStop.filter((event) => event.event === "voice_start_request");
      const inputPerfMs = pointer?.perf_ms ?? runtimePointer?.perf_ms ?? null;
      const postInputProbe = inputPerfMs === null ? [] : probe.events.filter((event) => event.perf_ms >= inputPerfMs);
      const postInputDiagnostics = inputPerfMs === null ? [] : diagnosticsBeforeStop.filter((event) => event.perf_ms >= inputPerfMs);
      rows.push({
        label,
        package_id: packageSpec.id,
        bpm: variant.bpm,
        timbre: variant.timbre,
        release: variant.release,
        spatial: variant.spatial,
        tapped_action_id: tappedActionId,
        prepared_after_first_gesture_ms: Math.round(preparedAfterMs),
        capture_sizes: sizes,
        peaks: probe.peaks,
        graph: probe.graph,
        input: pointer ?? runtimePointer ?? null,
        hit: hit ?? null,
        voice_start_requests: voices,
        rendered_solo_onset: rendered ?? null,
        pointer_to_first_scheduled_voice_ms:
          pointer && voices[0] ? Math.round((voices[0].data.scheduled_audio_s - pointer.audio_s) * 1000000) / 1000 : null,
        pointer_to_rendered_solo_signal_ms:
          pointer && rendered ? Math.round((rendered.audio_s - pointer.audio_s) * 1000000) / 1000 : null,
        post_input_fetches: postInputProbe.filter((event) => event.event === "fetch_start"),
        post_input_decodes: postInputProbe.filter((event) => event.event === "decode_start"),
        post_input_runtime_resource_or_decode: postInputDiagnostics.filter((event) =>
          ["resource_request_start", "decode_start"].includes(event.event),
        ),
        stop_events: diagnostics.filter((event) => ["voices_all_stopped", "transport_stop", "run_end"].includes(event.event)),
        layout_snapshot: diagnostics.find((event) => event.event === "layout_snapshot")?.data ?? null,
      });
      firstRun = false;
    }
  }

  const pitchGroups = [];
  for (const packageSpec of packages) {
    const selected = rows.filter((row) => row.package_id === packageSpec.id && row.timbre === "vsco2ce-solo-violin-rev2" && row.release === "natural" && !row.spatial);
    pitchGroups.push({
      package_id: packageSpec.id,
      rows: selected.map((row) => ({
        bpm: row.bpm,
        midi: row.voice_start_requests[0]?.data?.midi ?? null,
        playback_rates: row.voice_start_requests.map((voice) => voice.data.midi),
        first_internal_offsets_s: row.hit?.data?.internal_offsets_s ?? [],
      })),
    });
  }
  const result = {
    schema: "music-performance.rev2.browser-matrix.v1",
    candidate_commit: "1dd0681a3ce406f97a57c838b6e34da85917ffc2",
    browser_user_agent: await page.evaluate(() => navigator.userAgent),
    secure_context: await page.evaluate(() => isSecureContext),
    runs: rows,
    pitch_and_timing_groups: pitchGroups,
    page_errors: pageErrors,
    console_errors: consoleErrors,
    limitations: [
      "Playwright trusted desktop pointer input is not a physical two-thumb phone playability test.",
      "MediaStreamDestination captures the browser graph before the physical DAC and wired-headphone path.",
      "Rendered onset is observed by an in-page analyser poll and is bounded by its polling interval; it is not hardware latency.",
    ],
  };
  await saveJson("browser-matrix.json", result);
  return {
    runs: rows.length,
    min_mix_peak: Math.min(...rows.map((row) => row.peaks.mix)),
    min_solo_peak: Math.min(...rows.map((row) => row.peaks.soloDry)),
    max_post_input_fetches: Math.max(...rows.map((row) => row.post_input_fetches.length)),
    max_post_input_decodes: Math.max(...rows.map((row) => row.post_input_decodes.length)),
    page_errors: pageErrors.length,
    console_errors: consoleErrors.length,
  };
}
