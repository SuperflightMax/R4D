async (page) => {
  const rootUrl = "https://superflight.space/review/r4d/music-performance-01/v003/";
  const listenerUrl = `${rootUrl}listen/`;
  const candidate = "44e98524a6e1fb685378338b520bcc2792df0fa3";
  const tree = "293f75f02d8aa7405df058a2ad6208675fb7d0968e784f6d4a1e9490cf1f520f";
  const buildIdentitySha = "5d177750756c189d93e14efd4ef924ad94d3d71220e7aab6986f241d70366787";
  const cacheBust = "public-v003-293f75f0-20261208";
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/public-v003-293f75f0";
  const packages = [
    { id: "r4d-music-mountain-king-rev2-slice-01", actions: 24 },
    { id: "r4d-music-rondo-alla-turca-rev2-01", actions: 53 },
    { id: "r4d-music-wellerman-rev2-01", actions: 23 },
  ];
  const result = {
    schema: "r4d.music-performance.rev3.public-v003-independent-browser-qa.v1",
    candidate_commit: candidate,
    public_tree_sha256: tree,
    build_identity_sha256: buildIdentitySha,
    cache_bust: cacheBust,
    console_errors: [],
    page_errors: [],
    request_failures: [],
    response_errors: [],
    identity: null,
    excluded: [],
    history: null,
    navigation: {},
    responsive: [],
    game: { packages: [], control: null, audio: null },
    listener: { references: null, path_a: null, path_b: null },
    capture_pcm: [],
  };
  const requests = [];
  const responses = [];
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const withBust = (url, suffix = "") => {
    const target = new URL(url);
    target.searchParams.set("_qa_cb", `${cacheBust}${suffix}`);
    return target.href;
  };

  page.setDefaultTimeout(60000);
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method(), type: request.resourceType() }));
  page.on("requestfailed", (request) => result.request_failures.push({ url: request.url(), error: request.failure()?.errorText ?? null }));
  page.on("response", (response) => {
    responses.push({ url: response.url(), status: response.status(), type: response.request().resourceType() });
    if (response.status() >= 400) result.response_errors.push({ url: response.url(), status: response.status() });
  });

  async function runtime() {
    return page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  }
  async function overflow(surface, phase) {
    const metrics = await page.evaluate(() => ({
      url: location.href,
      width: innerWidth,
      height: innerHeight,
      document_scroll_width: document.documentElement.scrollWidth,
      document_client_width: document.documentElement.clientWidth,
      body_scroll_width: document.body.scrollWidth,
      body_client_width: document.body.clientWidth,
    }));
    result.responsive.push({ surface, phase, ...metrics });
    return metrics;
  }
  async function waitForVisibleTile(timeout = 20000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const found = await page.evaluate(() => {
        const field = document.querySelector("#playfield")?.getBoundingClientRect();
        if (!field) return null;
        for (const tile of document.querySelectorAll(".note-tile")) {
          const rect = tile.querySelector(".note-head")?.getBoundingClientRect();
          if (!rect || rect.width <= 0 || rect.height <= 0) continue;
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          if (document.elementFromPoint(x, y)?.closest?.(".note-tile") === tile && y > field.top + 4 && y < field.bottom - 4) {
            return { x, y, action_id: tile.dataset.actionId };
          }
        }
        return null;
      });
      if (found) return found;
      await sleep(20);
    }
    throw new Error("No public game plaque became a hit target");
  }
  async function saveProbeCapture(label, track, filename) {
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(({ label, track }) => window.__MPQACapture.downloadCapture(label, track), { label, track });
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${filename}`);
  }
  async function startFrameCapture(frame, key) {
    await frame.evaluate((key) => {
      const state = window.__rev3TestState;
      window.__qaOutputCaptures ??= {};
      const destination = state.context.createMediaStreamDestination();
      state.output.connect(destination);
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const chunks = [];
      const recorder = new MediaRecorder(destination.stream, { mimeType });
      recorder.addEventListener("dataavailable", (event) => { if (event.data.size) chunks.push(event.data); });
      recorder.start(100);
      window.__qaOutputCaptures[key] = { destination, recorder, chunks, blob: null, mimeType };
    }, key);
  }
  async function stopFrameCapture(frame, key) {
    return frame.evaluate(async (key) => {
      const capture = window.__qaOutputCaptures[key];
      await new Promise((resolve) => {
        capture.recorder.addEventListener("stop", resolve, { once: true });
        capture.recorder.stop();
      });
      capture.blob = new Blob(capture.chunks, { type: capture.mimeType });
      window.__rev3TestState.output.disconnect(capture.destination);
      const bytes = await capture.blob.arrayBuffer();
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0;
      let sumSquares = 0;
      let samples = 0;
      let nonzeroSamples = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        for (const value of buffer.getChannelData(channel)) {
          const absolute = Math.abs(value);
          peak = Math.max(peak, absolute);
          sumSquares += value * value;
          samples += 1;
          if (absolute > 1e-7) nonzeroSamples += 1;
        }
      }
      await context.close();
      const sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map((value) => value.toString(16).padStart(2, "0")).join("");
      return { bytes: capture.blob.size, sha256, duration_s: buffer.duration, sample_rate_hz: buffer.sampleRate, channels: buffer.numberOfChannels, frames: buffer.length, peak, rms: Math.sqrt(sumSquares / Math.max(samples, 1)), nonzero_samples: nonzeroSamples, sample_count: samples };
    }, key);
  }
  async function saveFrameBlob(frame, key, filename) {
    const downloadPromise = page.waitForEvent("download");
    await frame.evaluate(({ key, filename }) => {
      const blob = window.__qaOutputCaptures[key].blob;
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(blob);
      anchor.download = filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
    }, { key, filename });
    const download = await downloadPromise;
    await download.saveAs(`${evidence}/${filename}`);
  }

  await page.addInitScript({ path: "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/browser-probe-rev1.js" });
  const publicRoot = new URL(rootUrl);
  publicRoot.searchParams.set("qa", "1");
  publicRoot.searchParams.set("qa_candidate", candidate);
  publicRoot.searchParams.set("qa_tree_sha256", tree);
  publicRoot.searchParams.set("_qa_cb", cacheBust);
  await page.goto(publicRoot.href, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => !document.querySelector("#start-button")?.disabled);

  // Cache-busted exact public identity and 303-resource sweep.
  result.identity = await page.evaluate(async ({ rootUrl, cacheBust, buildIdentitySha }) => {
    const hash = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
      .map((value) => value.toString(16).padStart(2, "0")).join("");
    const identityUrl = new URL("build-identity.json", rootUrl);
    identityUrl.searchParams.set("_qa_cb", `${cacheBust}-identity`);
    const identityResponse = await fetch(identityUrl, { cache: "no-store" });
    const identityBytes = await identityResponse.arrayBuffer();
    const identitySha = await hash(identityBytes);
    const identity = JSON.parse(new TextDecoder().decode(identityBytes));
    const rows = [...identity.resources_before_identity, { path: "build-identity.json", url: "build-identity.json", bytes: 111580, sha256: buildIdentitySha, mime: "application/json" }];
    const compatibleMime = (expected, actual) => String(actual ?? "").split(";")[0].trim().toLowerCase() === expected;
    const privatePattern = /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|file:\/\/|(?<![A-Za-z])[A-Z]:[\\/]|(?:10|192\.168)\.\d{1,3}\.\d{1,3}(?:\.\d{1,3})?|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})/ig;
    const textual = new Set(["text/html", "text/css", "application/javascript", "application/json"]);
    const inspect = async (row, index) => {
      const url = new URL(row.url, rootUrl);
      url.searchParams.set("_qa_cb", `${cacheBust}-${index}`);
      const response = await fetch(url, { cache: "no-store" });
      const bytes = await response.arrayBuffer();
      const contentType = response.headers.get("content-type");
      const text = textual.has(row.mime) ? new TextDecoder().decode(bytes) : "";
      const privateMatches = text ? [...new Set(text.match(privatePattern) ?? [])] : [];
      const actualSha = await hash(bytes);
      return {
        path: row.path,
        url: url.href,
        status: response.status,
        bytes: bytes.byteLength,
        expected_bytes: row.bytes,
        sha256: actualSha,
        expected_sha256: row.sha256,
        content_type: contentType,
        expected_mime: row.mime,
        private_matches: privateMatches,
        cache_control: response.headers.get("cache-control"),
        etag: response.headers.get("etag"),
        pass: response.status === 200 && bytes.byteLength === row.bytes && actualSha === row.sha256 && compatibleMime(row.mime, contentType) && privateMatches.length === 0,
      };
    };
    const checked = [];
    for (let index = 0; index < rows.length; index += 10) {
      checked.push(...await Promise.all(rows.slice(index, index + 10).map((row, offset) => inspect(row, index + offset))));
    }
    return {
      identity_status: identityResponse.status,
      identity_bytes: identityBytes.byteLength,
      identity_sha256: identitySha,
      identity_sha_match: identitySha === buildIdentitySha,
      runtime_candidate_commit: identity.runtime_candidate_commit,
      runtime_git_subtree: identity.runtime_git_subtree,
      audio_commit: identity.audio_commit,
      game_sound: identity.game_sound,
      musical_selection: identity.musical_selection,
      runtime_listen_contract: identity.runtime_listen_contract,
      resource_count: checked.length,
      passed: checked.filter((item) => item.pass).length,
      failures: checked.filter((item) => !item.pass),
      private_references: checked.filter((item) => item.private_matches.length > 0),
      rows: checked,
    };
  }, { rootUrl, cacheBust, buildIdentitySha });

  // Public forbidden/excluded paths must remain absent.
  const excludedPaths = [
    "README.md", ".gitattributes", "package.json", "test/rev3-product.test.js",
    "scripts/integrate-rev2-three-packages.mjs", "listen/comparison/render-control.html",
    "listen/validation/validation-report.json", "listen/source-lock.json",
    "listen/audio/0-v002-control-full.wav", "listen/audio/0-v002-control-full.ogg",
    "qa/", "output/", "public-payload-manifest.json", "public-payload.tar", ".git/HEAD",
  ];
  result.excluded = await page.evaluate(async ({ rootUrl, cacheBust, paths }) => Promise.all(paths.map(async (path, index) => {
    const url = new URL(path, rootUrl);
    url.searchParams.set("_qa_cb", `${cacheBust}-404-${index}`);
    const response = await fetch(url, { cache: "no-store" });
    return { path, url: url.href, status: response.status, pass: response.status === 404 };
  })), { rootUrl, cacheBust, paths: excludedPaths });

  // Public catalog cards and immutable older versions.
  result.history = await page.evaluate(async ({ cacheBust }) => {
    const hash = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
      .map((value) => value.toString(16).padStart(2, "0")).join("");
    const fetchText = async (url, suffix) => {
      const target = new URL(url);
      target.searchParams.set("_qa_cb", `${cacheBust}-${suffix}`);
      const response = await fetch(target, { cache: "no-store" });
      return { url: target.href, status: response.status, text: await response.text(), content_type: response.headers.get("content-type") };
    };
    const catalogs = [];
    for (const [suffix, url] of [["review", "https://superflight.space/review/"], ["r4d", "https://superflight.space/review/r4d/"]]) {
      const fetched = await fetchText(url, suffix);
      catalogs.push({ url: fetched.url, status: fetched.status, content_type: fetched.content_type, v003_mentions: (fetched.text.match(/music-performance-01\/v003/gi) ?? []).length, v002_mentions: (fetched.text.match(/music-performance-01\/v002/gi) ?? []).length });
    }
    const versions = [];
    for (const spec of [
      { version: "v001", build_sha256: "b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e" },
      { version: "v002", build_sha256: "12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02" },
    ]) {
      const base = `https://superflight.space/review/r4d/music-performance-01/${spec.version}/`;
      const root = await fetchText(base, `${spec.version}-root`);
      const identityUrl = new URL("build-identity.json", base);
      identityUrl.searchParams.set("_qa_cb", `${cacheBust}-${spec.version}-identity`);
      const identityResponse = await fetch(identityUrl, { cache: "no-store" });
      const bytes = await identityResponse.arrayBuffer();
      let identity = null;
      try { identity = JSON.parse(new TextDecoder().decode(bytes)); } catch {}
      versions.push({
        version: spec.version,
        root_status: root.status,
        root_content_type: root.content_type,
        identity_status: identityResponse.status,
        identity_bytes: bytes.byteLength,
        identity_sha256: await hash(bytes),
        expected_build_sha256: spec.build_sha256,
        identity_sha_match: await hash(bytes) === spec.build_sha256,
        runtime_candidate_commit: identity?.runtime_candidate_commit ?? identity?.candidate_commit ?? null,
      });
    }
    return { catalogs, versions };
  }, { cacheBust });

  // Root responsive/navigation and honest control-state copy.
  await page.setViewportSize({ width: 390, height: 844 });
  const root390 = await overflow("root", "setup");
  await page.screenshot({ path: `${evidence}/public-root-390x844.png`, fullPage: true });
  await page.setViewportSize({ width: 320, height: 700 });
  const root320 = await overflow("root", "setup");
  await page.screenshot({ path: `${evidence}/public-root-320x700.png`, fullPage: true });
  const rootLink = await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').first().evaluate((anchor) => ({ href_attribute: anchor.getAttribute("href"), resolved_href: anchor.href, target: anchor.getAttribute("target"), visible: Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length) }));
  const rootCalloutText = await page.locator(".setup-comparison-card").textContent();
  const popupPromise = page.waitForEvent("popup");
  await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').first().click();
  const popup = await popupPromise;
  await popup.waitForLoadState("domcontentloaded");
  const popupBack = await popup.locator('a[href="../"]').evaluate((anchor) => ({ href_attribute: anchor.getAttribute("href"), resolved_href: anchor.href }));
  result.navigation.root_to_listener = { root_link: rootLink, callout_text: rootCalloutText, popup_url: popup.url(), listener_back: popupBack };
  await popup.close();

  // Public game: all three works; first also exercises control, pause, autosave, manual step and actual PCM.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [index, spec] of packages.entries()) {
    await page.locator("#package-select").selectOption(spec.id);
    const setupLinksVisible = await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').evaluateAll((anchors) => anchors.filter((anchor) => Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length)).length);
    await page.locator("#start-button").click();
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
    const active = await runtime();
    const observation = {
      package_id: spec.id,
      expected_actions: spec.actions,
      title: await page.locator("#performance-title").textContent(),
      action_count: active.layout.actions.length,
      tile_count: await page.locator(".note-tile").count(),
      session_status: active.session.status,
      setup_links_visible: setupLinksVisible,
      active_links_visible: await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').evaluateAll((anchors) => anchors.filter((anchor) => Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length)).length),
    };
    if (index === 0) {
      await page.locator("#control-launcher").click();
      await page.locator("#control-overlay").waitFor({ state: "visible" });
      const paused = await runtime();
      await sleep(400);
      const pausedLater = await runtime();
      const controlLinksVisible = await page.locator('a[data-listen-contract="mountain-king-current-a-b"]').evaluateAll((anchors) => anchors.filter((anchor) => Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length)).length);
      await page.screenshot({ path: `${evidence}/public-game-control-390x844.png`, fullPage: true });
      await page.locator("#control-bpm").evaluate((input) => { input.value = "72"; input.dispatchEvent(new Event("input", { bubbles: true })); });
      await sleep(150);
      const autosave = await page.evaluate(() => ({ status: document.querySelector("#autosave-status").textContent, storage: Object.fromEntries(Array.from({ length: localStorage.length }, (_, index) => { const key = localStorage.key(index); return [key, localStorage.getItem(key)]; })) }));
      await page.locator("#continue-button").click();
      await page.locator("#control-overlay").waitFor({ state: "hidden" });
      const tile = await waitForVisibleTile();
      const requestAtTap = requests.length;
      const probeAtTap = await page.evaluate(() => window.__MPQACapture.events.length);
      await page.evaluate(() => window.__MPQACapture.startCapture("public-v003-game"));
      await page.mouse.click(tile.x, tile.y);
      await sleep(1200);
      const sizes = await page.evaluate(() => window.__MPQACapture.stopCapture("public-v003-game"));
      const probe = await page.evaluate((at) => ({ peaks: { ...window.__MPQACapture.peaks }, events: window.__MPQACapture.events.slice(at) }), probeAtTap);
      await saveProbeCapture("public-v003-game", "mix", "public-v003-game-mix.webm");
      await saveProbeCapture("public-v003-game", "soloDry", "public-v003-game-soloDry.webm");
      await page.locator("#control-launcher").click();
      await page.locator('[data-control-tab="qa"]').click();
      await page.locator("#qa-enter-button").click();
      await page.locator("#qa-step-workspace").waitFor({ state: "visible" });
      await page.locator("#qa-frame-button").click();
      await page.locator("#qa-delta-input").fill("250");
      await page.locator("#qa-delta-button").click();
      await page.locator("#qa-next-button").click();
      const manualSnapshot = await runtime();
      const manual = { status: manualSnapshot.session.status, plaque_count: await page.locator(".qa-mini-plaque").count(), logical_text: await page.locator("#qa-logical-time").textContent(), musical_text: await page.locator("#qa-musical-position").textContent(), next_text: await page.locator("#qa-next-event").textContent() };
      await page.locator("#qa-exit-button").click();
      result.game.control = { paused: { status: paused.session.status, beat: paused.session.beat, logical_s: paused.session.logicalSeconds }, paused_later: { status: pausedLater.session.status, beat: pausedLater.session.beat, logical_s: pausedLater.session.logicalSeconds }, control_links_visible: controlLinksVisible, autosave, manual };
      result.game.audio = { action_id: tile.action_id, capture_sizes: sizes, probe_peaks: probe.peaks, trace: probe.events, requests_after_tap: requests.slice(requestAtTap) };
    }
    if (await page.locator("#control-overlay").isHidden()) await page.locator("#control-launcher").click();
    await page.locator('[data-control-tab="game"]').click();
    await page.locator("#end-attempt-button").click();
    await page.locator("#setup-view").waitFor({ state: "visible" });
    result.game.packages.push(observation);
  }

  // Cache-busted public listener, responsive wrapper and real back navigation.
  await page.goto(withBust(listenerUrl, "-listener"), { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 390, height: 844 });
  const listen390 = await overflow("listener", "wrapper");
  await page.screenshot({ path: `${evidence}/public-listener-390x844.png`, fullPage: true });
  await page.setViewportSize({ width: 320, height: 700 });
  const listen320 = await overflow("listener", "wrapper");
  await page.screenshot({ path: `${evidence}/public-listener-320x700.png`, fullPage: true });
  const back = await page.locator('a[href="../"]').evaluate((anchor) => ({ href_attribute: anchor.getAttribute("href"), resolved_href: anchor.href, visible: Boolean(anchor.offsetWidth || anchor.offsetHeight || anchor.getClientRects().length) }));
  await page.locator('a[href="../"]').click();
  await page.waitForURL(rootUrl);
  result.navigation.listener_to_root = { listener_back: back, destination: page.url() };
  await page.goto(withBust(listenerUrl, "-listener-lab"), { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 390, height: 844 });
  const comparisonUrl = new URL("comparison/", listenerUrl).href;
  const embeddedFrame = page.frames().find((item) => /\/v003\/listen\/comparison\/$/.test(item.url()));
  let embeddedFrameReady = false;
  if (embeddedFrame) {
    embeddedFrameReady = await embeddedFrame.locator("#start").waitFor({ state: "visible", timeout: 2500 }).then(() => true).catch(() => false);
  }
  const iframeElement = page.locator("iframe");
  const iframeObservation = {
    src_attribute: await iframeElement.getAttribute("src"),
    resolved_src: await iframeElement.evaluate((element) => element.src),
    embedded_frame_url: embeddedFrame?.url() ?? null,
    start_control_visible: embeddedFrameReady,
    shell_text: await page.locator("body").innerText(),
  };
  await page.screenshot({ path: `${evidence}/public-listener-embedded-390x844.png`, fullPage: true });
  let frame = embeddedFrame;
  if (!embeddedFrameReady) {
    await page.goto(withBust(comparisonUrl, "-direct-comparison"), { waitUntil: "networkidle" });
    frame = page.mainFrame();
    await frame.locator("#start").waitFor({ state: "visible" });
  }
  result.listener.embedding = {
    ...iframeObservation,
    pass: embeddedFrameReady,
    direct_comparison_fallback_used: !embeddedFrameReady,
    direct_comparison_url: frame.url(),
    defect: embeddedFrameReady ? null : "The public /listen/ user entry point does not expose its comparison controls because the nested /listen/comparison/ document is refused in the iframe; direct navigation works but does not repair the entry point.",
  };
  const frame390 = await frame.evaluate(() => ({ width: innerWidth, document_scroll_width: document.documentElement.scrollWidth, document_client_width: document.documentElement.clientWidth, body_scroll_width: document.body.scrollWidth, body_client_width: document.body.clientWidth }));
  await page.setViewportSize({ width: 320, height: 700 });
  const frame320 = await frame.evaluate(() => ({ width: innerWidth, document_scroll_width: document.documentElement.scrollWidth, document_client_width: document.documentElement.clientWidth, body_scroll_width: document.body.scrollWidth, body_client_width: document.body.clientWidth }));
  await page.setViewportSize({ width: 390, height: 844 });

  // Nine public current/A/B controls: cache-busted 200, decode to nonzero PCM and trusted play.
  const decoded = await frame.evaluate(async (cacheBust) => {
    const context = new AudioContext();
    const rows = [];
    let index = 0;
    for (const audio of document.querySelectorAll("audio")) {
      const url = new URL(audio.src);
      url.searchParams.set("_qa_cb", `${cacheBust}-reference-${index++}`);
      const response = await fetch(url, { cache: "no-store" });
      const bytes = await response.arrayBuffer();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0;
      let nonzero = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        for (const value of buffer.getChannelData(channel)) { const absolute = Math.abs(value); peak = Math.max(peak, absolute); if (absolute > 1e-7) nonzero += 1; }
      }
      rows.push({ src: audio.getAttribute("src"), url: url.href, status: response.status, bytes: bytes.byteLength, duration_s: buffer.duration, sample_rate_hz: buffer.sampleRate, channels: buffer.numberOfChannels, peak, nonzero_samples: nonzero, content_type: response.headers.get("content-type") });
    }
    await context.close();
    return rows;
  }, cacheBust);
  const playback = [];
  for (let index = 0; index < decoded.length; index += 1) {
    await frame.evaluate((index) => {
      const audio = document.querySelectorAll("audio")[index];
      window.__qaMediaPlay = { index, resolved: false, error: null };
      document.querySelector("#status").addEventListener("pointerdown", () => {
        audio.currentTime = 0;
        audio.volume = 0.02;
        audio.play().then(() => { window.__qaMediaPlay.resolved = true; }).catch((error) => { window.__qaMediaPlay.error = String(error); });
      }, { once: true });
    }, index);
    await frame.locator("#status").click({ force: true });
    await sleep(180);
    playback.push(await frame.evaluate((index) => {
      const audio = document.querySelectorAll("audio")[index];
      const observation = { ...window.__qaMediaPlay, current_time_s: audio.currentTime, paused: audio.paused };
      audio.pause(); audio.currentTime = 0; return observation;
    }, index));
  }
  result.listener.references = { frame_overflow: { at_390x844: frame390, at_320x700: frame320 }, decoded, playback };

  // Interactive public A.
  await frame.locator("#path-select").selectOption("a");
  await frame.locator("#start").click();
  await frame.locator("#status").filter({ hasText: "A играет" }).waitFor();
  await startFrameCapture(frame, "public-a");
  const requestAtA = requests.length;
  await frame.locator("#tap").click();
  await sleep(1200);
  const aPcm = await stopFrameCapture(frame, "public-a");
  await saveFrameBlob(frame, "public-a", "public-v003-listener-a-mix.webm");
  const aTap = await frame.evaluate(() => ({ status: document.querySelector("#status").textContent, last_tap_peak: window.__rev3TestState.lastTapPeak, context_state: window.__rev3TestState.context.state }));
  await frame.locator("#pause").click(); await sleep(100);
  const aPauseOne = await frame.evaluate(() => ({ state: window.__rev3TestState.context.state, time: window.__rev3TestState.context.currentTime, paused: window.__rev3TestState.paused }));
  await sleep(400);
  const aPauseTwo = await frame.evaluate(() => ({ state: window.__rev3TestState.context.state, time: window.__rev3TestState.context.currentTime, paused: window.__rev3TestState.paused }));
  await frame.locator("#resume").click(); await sleep(120);
  const aResume = await frame.evaluate(() => ({ state: window.__rev3TestState.context.state, time: window.__rev3TestState.context.currentTime, paused: window.__rev3TestState.paused, resume_count: window.__rev3TestState.resumeCount }));
  await frame.locator("#stop").click();
  result.listener.path_a = { pcm: aPcm, tap: aTap, pause_one: aPauseOne, pause_two: aPauseTwo, resume: aResume, requests_after_tap: requests.slice(requestAtA) };

  // Interactive public B / AudioWorklet.
  await frame.locator("#path-select").selectOption("b");
  await frame.locator("#start").click();
  await frame.locator("#status").filter({ hasText: "B играет" }).waitFor();
  await page.waitForFunction(() => document.querySelector("iframe")?.contentWindow?.__rev3TestState?.workletPosition > 0);
  await startFrameCapture(frame, "public-b");
  const requestAtB = requests.length;
  await frame.locator("#tap").click();
  await sleep(1200);
  const bPcm = await stopFrameCapture(frame, "public-b");
  await saveFrameBlob(frame, "public-b", "public-v003-listener-b-mix.webm");
  const bTap = await frame.evaluate(() => ({ status: document.querySelector("#status").textContent, last_tap_peak: window.__rev3TestState.lastTapPeak, worklet_position: window.__rev3TestState.workletPosition, worklet_active: Boolean(window.__rev3TestState.worklet), context_state: window.__rev3TestState.context.state }));
  await frame.locator("#pause").click(); await sleep(180);
  const bPauseOne = await frame.evaluate(() => ({ position: window.__rev3TestState.workletPosition, paused: window.__rev3TestState.paused }));
  await sleep(400);
  const bPauseTwo = await frame.evaluate(() => ({ position: window.__rev3TestState.workletPosition, paused: window.__rev3TestState.paused }));
  await frame.locator("#resume").click(); await sleep(450);
  const bResume = await frame.evaluate(() => ({ position: window.__rev3TestState.workletPosition, paused: window.__rev3TestState.paused, resume_count: window.__rev3TestState.resumeCount }));
  await frame.locator("#stop").click();
  result.listener.path_b = { pcm: bPcm, tap: bTap, pause_one: bPauseOne, pause_two: bPauseTwo, resume: bResume, requests_after_tap: requests.slice(requestAtB) };

  // Decode saved public captures again from disk.
  await page.goto(withBust(rootUrl, "-capture-decode"), { waitUntil: "domcontentloaded" });
  await page.evaluate(() => { const input = document.createElement("input"); input.type = "file"; input.id = "qa-capture-input"; input.hidden = true; document.body.append(input); });
  for (const filename of ["public-v003-game-mix.webm", "public-v003-game-soloDry.webm", "public-v003-listener-a-mix.webm", "public-v003-listener-b-mix.webm"]) {
    await page.locator("#qa-capture-input").setInputFiles(`${evidence}/${filename}`);
    const observation = await page.evaluate(async () => {
      const file = document.querySelector("#qa-capture-input").files[0];
      const bytes = await file.arrayBuffer();
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0, sumSquares = 0, samples = 0, nonzeroSamples = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        for (const value of buffer.getChannelData(channel)) { const absolute = Math.abs(value); peak = Math.max(peak, absolute); sumSquares += value * value; samples += 1; if (absolute > 1e-7) nonzeroSamples += 1; }
      }
      await context.close();
      return { bytes: file.size, sha256: [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((value) => value.toString(16).padStart(2, "0")).join(""), duration_s: buffer.duration, sample_rate_hz: buffer.sampleRate, channels: buffer.numberOfChannels, frames: buffer.length, peak, rms: Math.sqrt(sumSquares / Math.max(samples, 1)), nonzero_samples: nonzeroSamples, sample_count: samples };
    });
    result.capture_pcm.push({ filename, ...observation });
  }

  const expectedMediaAborts = result.request_failures.filter((item) => item.error === "net::ERR_ABORTED" && /\/v003\/listen\/audio\/[^/]+\.mp3(?:\?|$)/.test(item.url));
  const unexpectedRequestFailures = result.request_failures.filter((item) => !expectedMediaAborts.includes(item));
  const excludedPathnames = new Set(result.excluded.map((item) => new URL(item.url).pathname));
  const expectedExcluded404s = result.response_errors.filter((item) => item.status === 404 && excludedPathnames.has(new URL(item.url).pathname));
  const unexpectedResponseErrors = result.response_errors.filter((item) => !expectedExcluded404s.includes(item));
  result.navigation.root_responsive = { root390, root320 };
  result.navigation.listener_responsive = { listen390, listen320 };
  result.network = { request_count: requests.length, response_count: responses.length, raw_request_failures: result.request_failures.length, expected_media_aborts: expectedMediaAborts, unexpected_request_failures: unexpectedRequestFailures, raw_response_errors: result.response_errors, expected_excluded_404s: expectedExcluded404s, unexpected_response_errors: unexpectedResponseErrors };

  const downloadPromise = page.waitForEvent("download");
  await page.evaluate((payload) => {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    anchor.download = "public-v003-browser-qa.json";
    anchor.click();
  }, result);
  const download = await downloadPromise;
  await download.saveAs(`${evidence}/public-v003-browser-qa.json`);

  return {
    identity: { sha_match: result.identity.identity_sha_match, resources: result.identity.resource_count, passed: result.identity.passed, failures: result.identity.failures.length, private_refs: result.identity.private_references.length, candidate: result.identity.runtime_candidate_commit, subtree: result.identity.runtime_git_subtree },
    excluded: { checked: result.excluded.length, passed_404: result.excluded.filter((item) => item.pass).length, failures: result.excluded.filter((item) => !item.pass) },
    history: result.history,
    navigation: result.navigation,
    listener_embedding: result.listener.embedding,
    game_packages: result.game.packages.map((item) => ({ package_id: item.package_id, actions: item.action_count, tiles: item.tile_count })),
    game_pcm_peak: result.game.audio.probe_peaks.soloDry,
    references: { decoded: result.listener.references.decoded.length, nonzero: result.listener.references.decoded.filter((item) => item.peak > 0 && item.nonzero_samples > 0).length, played: result.listener.references.playback.filter((item) => item.resolved && item.current_time_s > 0).length },
    path_a: result.listener.path_a,
    path_b: result.listener.path_b,
    captures: result.capture_pcm,
    page_errors: result.page_errors.length,
    console_errors: result.console_errors.length,
    raw_request_failures: result.request_failures.length,
    expected_media_aborts: expectedMediaAborts.length,
    unexpected_request_failures: unexpectedRequestFailures.length,
    raw_response_errors: result.response_errors.length,
    expected_excluded_404s: expectedExcluded404s.length,
    unexpected_response_errors: unexpectedResponseErrors.length,
  };
}
