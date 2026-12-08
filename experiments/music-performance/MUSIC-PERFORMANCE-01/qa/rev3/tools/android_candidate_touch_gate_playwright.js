async (page) => {
  const candidate = process.env.ANDROID_QA_CANDIDATE || "09ddae6dd6a5a5a57dc4dd012a2042df194f8d97";
  const runtimeTree = process.env.ANDROID_QA_RUNTIME_TREE || "819c3d91b60226bd3c53e7b02434514a3fa2979e";
  const rootUrl = process.env.ANDROID_QA_ROOT_URL || "http://127.0.0.1:8891/";
  const profile = process.env.ANDROID_QA_PROFILE || "360x640";
  const evidence = process.env.ANDROID_QA_EVIDENCE_DIR;
  const runPackages = process.env.ANDROID_QA_RUN_PACKAGES === "1";
  const publicMode = process.env.ANDROID_QA_PUBLIC_MODE === "1";
  const skipPublicPreflight = process.env.ANDROID_QA_SKIP_PUBLIC_PREFLIGHT === "1";
  const verifyPublicAssets = process.env.ANDROID_QA_VERIFY_PUBLIC_ASSETS === "1";
  const expectedBuildIdentitySha = process.env.ANDROID_QA_BUILD_IDENTITY_SHA256 || null;
  const expectedBuildIdentityBytes = Number(process.env.ANDROID_QA_BUILD_IDENTITY_BYTES || "0");
  const expectedPublicTree = process.env.ANDROID_QA_PUBLIC_TREE_SHA256 || null;
  const expectedQaCommit = process.env.ANDROID_QA_INDEPENDENT_QA_COMMIT || null;
  const expectedPublicFiles = Number(process.env.ANDROID_QA_EXPECTED_PUBLIC_FILES || "303");
  const preloadMode = process.env.ANDROID_QA_PRELOAD_MODE === "1";
  const assetOnly = process.env.ANDROID_QA_ASSET_ONLY === "1";
  const dataUiMode = process.env.ANDROID_QA_DATA_UI_MODE === "1";
  const publicUiPreloadPaths = [
    "assets/ui/rev2/observatory-screen-master.png",
    "assets/ui/rev2/sprites/short-normal.png",
    "assets/ui/rev2/sprites/short-down.png",
    "assets/ui/rev2/sprites/hold-normal.png",
    "assets/ui/rev2/sprites/hold-active.png",
    "assets/ui/rev2/sprites/hold-release.png",
    "assets/ui/rev2/sprites/success-consumed.png",
    "assets/ui/rev2/sprites/short-miss.png",
    "assets/ui/rev2/sprites/empty-tap.png",
    "assets/ui/rev2/sprites/contact-left.png",
    "assets/ui/rev2/sprites/contact-right.png",
    "assets/ui/rev2/sprites/contact-two-finger.png",
    "assets/ui/rev2/sprites/interrupted-sigil.png",
  ];
  const uiSourceSpecs = [
    { property: "--ui-observatory-screen-image", kind: "blob" },
    { property: "--ui-short-normal-image", kind: "data" },
    { property: "--ui-short-down-image", kind: "data" },
    { property: "--ui-hold-normal-image", kind: "data" },
    { property: "--ui-hold-active-image", kind: "data" },
    { property: "--ui-hold-release-image", kind: "data" },
    { property: "--ui-success-consumed-image", kind: "data" },
    { property: "--ui-short-miss-image", kind: "data" },
    { property: "--ui-empty-tap-image", kind: "data" },
    { property: "--ui-contact-left-image", kind: "data" },
    { property: "--ui-contact-right-image", kind: "data" },
    { property: "--ui-contact-two-finger-image", kind: "data" },
    { property: "--ui-interrupted-sigil-image", kind: "data" },
  ];
  const result = {
    schema: "r4d.music-performance.rev3.android-touch-candidate-gate.v2",
    candidate_commit: candidate,
    runtime_tree: runtimeTree,
    profile,
    root_url: rootUrl,
    input_contract: "raw trusted Chromium touch events; no programmatic scroll, DOM click, locator click, scrollIntoView, or locator auto-scroll",
    initial: null,
    start_reachability: null,
    start_tap: null,
    control_flow: null,
    audio: null,
    settings_contract: null,
    packages: [],
    console_errors: [],
    page_errors: [],
    request_failures: [],
    responses_ge_400: [],
    public: null,
    preload: null,
  };

  if (!evidence) throw new Error("ANDROID_QA_EVIDENCE_DIR is required");
  page.setDefaultTimeout(60000);
  const requests = [];
  const responses = [];
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method(), type: request.resourceType() }));
  page.on("requestfailed", (request) => result.request_failures.push({ url: request.url(), error: request.failure()?.errorText ?? null }));
  page.on("response", (response) => {
    const headers = response.headers();
    responses.push({
      url: response.url(),
      status: response.status(),
      type: response.request().resourceType(),
      cache_control: headers["cache-control"] ?? null,
      content_type: headers["content-type"] ?? null,
      content_length: headers["content-length"] ?? null,
    });
    if (response.status() >= 400) result.responses_ge_400.push({ url: response.url(), status: response.status() });
  });

  await page.addInitScript({ path: "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/browser-probe-rev1.js" });
  await page.addInitScript(() => {
    window.__androidCandidateTouchQA = { events: [], pointerEvents: [], preventDefaultCalls: [] };
    const originalPreventDefault = Event.prototype.preventDefault;
    Event.prototype.preventDefault = function patchedPreventDefault() {
      if (this.type.startsWith("touch")) {
        window.__androidCandidateTouchQA?.preventDefaultCalls.push({
          type: this.type,
          trusted: this.isTrusted,
          target: this.target?.id || this.target?.className || this.target?.tagName || null,
          time_ms: performance.now(),
        });
      }
      return originalPreventDefault.call(this);
    };
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
      window.addEventListener(type, (event) => queueMicrotask(() => {
        window.__androidCandidateTouchQA?.events.push({
          type,
          trusted: event.isTrusted,
          cancelable: event.cancelable,
          default_prevented: event.defaultPrevented,
          target: event.target?.id || event.target?.className || event.target?.tagName || null,
          touches: event.touches.length,
          time_ms: performance.now(),
        });
      }), { passive: true, capture: true });
    }
    for (const type of ["pointerdown", "pointerup", "click"]) {
      window.addEventListener(type, (event) => queueMicrotask(() => {
        window.__androidCandidateTouchQA?.pointerEvents.push({
          type,
          trusted: event.isTrusted,
          pointer_type: event.pointerType || null,
          target: event.target?.id || event.target?.className || event.target?.tagName || null,
          event_time_ms: event.timeStamp,
          time_ms: performance.now(),
        });
      }), { passive: true, capture: true });
    }
  });

  const cdp = await page.context().newCDPSession(page);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const runtime = () => page.evaluate(() => window.__MPQA__.snapshot("rev3-runtime"));
  const runtimeRelativePath = (rawUrl) => {
    const resourceUrl = new URL(rawUrl);
    const rootPath = new URL(rootUrl).pathname;
    if (resourceUrl.pathname.startsWith(rootPath)) return resourceUrl.pathname.slice(rootPath.length);
    return resourceUrl.pathname.split("/runtime/").at(-1).replace(/^\//, "");
  };
  const runtimeVisual = () => page.evaluate(() => ({
    snapshot: window.__MPQA__.snapshot("rev3-runtime"),
    tiles: [...document.querySelectorAll(".note-tile:not([hidden])")].map((tile) => {
      const rect = tile.getBoundingClientRect();
      return {
        action_id: tile.dataset.actionId,
        state: tile.dataset.state,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      };
    }),
  }));
  const readUiSourceContract = () => page.evaluate(async (specs) => {
    const rootStyle = document.documentElement.style;
    const rows = [];
    for (const spec of specs) {
      const cssValue = rootStyle.getPropertyValue(spec.property).trim();
      const match = cssValue.match(/^url\(["']?(.*?)["']?\)$/);
      const source = match?.[1] ?? null;
      const image = new Image();
      let decoded = false;
      let decodeError = null;
      if (source) {
        image.src = source;
        try {
          await image.decode();
          decoded = image.naturalWidth > 0 && image.naturalHeight > 0;
        } catch (error) {
          decodeError = String(error);
        }
      }
      rows.push({
        ...spec,
        css_value: cssValue,
        source,
        installed: Boolean(source),
        source_kind_match: spec.kind === "blob" ? source?.startsWith("blob:") === true : source?.startsWith("data:image/png") === true,
        decoded,
        decode_error: decodeError,
        natural_width: image.naturalWidth,
        natural_height: image.naturalHeight,
      });
    }
    const pendingHead = document.querySelector('.note-tile[data-state="pending"] .note-head');
    return {
      rows,
      performance_background: getComputedStyle(document.querySelector(".playfield")).backgroundImage,
      pending_note_background: pendingHead ? getComputedStyle(pendingHead).backgroundImage : null,
    };
  }, uiSourceSpecs);

  async function rawSwipe(label, x, fromY, toY, steps = 10) {
    const before = await metrics(`${label}-before`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y: fromY, radiusX: 8, radiusY: 8, force: 1 }] });
    for (let step = 1; step <= steps; step += 1) {
      const y = fromY + ((toY - fromY) * step) / steps;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id: 1, x, y, radiusX: 8, radiusY: 8, force: 1 }] });
      await sleep(24);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(420);
    const after = await metrics(`${label}-after`);
    return {
      label, x, from_y: fromY, to_y: toY, before, after,
      trusted_touch_events_after: after.touch_trace.events.filter((event) => event.trusted).length,
    };
  }

  async function rawTapSelector(selector, label) {
    const traceAt = await page.evaluate(() => ({
      touch: window.__androidCandidateTouchQA.events.length,
      pointer: window.__androidCandidateTouchQA.pointerEvents.length,
    }));
    const target = await page.evaluate((selector) => {
      const element = document.querySelector(selector);
      const rect = element?.getBoundingClientRect();
      if (!element || !rect) return null;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const hit = x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight ? document.elementFromPoint(x, y) : null;
      return {
        x, y,
        rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height },
        fully_inside_viewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
        hit_matches: Boolean(hit?.closest?.(selector)),
        disabled: Boolean(element.disabled),
      };
    }, selector);
    if (!target?.fully_inside_viewport || !target.hit_matches || target.disabled) throw new Error(`${label} is not a naturally hittable enabled touch target`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 2, x: target.x, y: target.y, radiusX: 8, radiusY: 8, force: 1 }] });
    await sleep(80);
    const contactCountDuringDown = await page.locator(".contact-effect").count();
    const visualDuringDown = await page.evaluate((selector) => {
      const target = document.querySelector(selector);
      const visual = target?.matches?.(".note-tile") ? target.querySelector(".note-head") : target;
      const contact = document.querySelector(".contact-effect .contact-anchor");
      return {
        target_background_image: visual ? getComputedStyle(visual).backgroundImage : null,
        contact_background_image: contact ? getComputedStyle(contact).backgroundImage : null,
      };
    }, selector);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(120);
    const trace = await page.evaluate((at) => ({
      touch_events: window.__androidCandidateTouchQA.events.slice(at.touch),
      pointer_events: window.__androidCandidateTouchQA.pointerEvents.slice(at.pointer),
    }), traceAt);
    return { label, ...target, contact_count_during_down: contactCountDuringDown, visual_during_down: visualDuringDown, ...trace };
  }

  async function rawTapPoint(x, y, label, id = 31) {
    const traceAt = await page.evaluate(() => ({
      touch: window.__androidCandidateTouchQA.events.length,
      pointer: window.__androidCandidateTouchQA.pointerEvents.length,
    }));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id, x, y, radiusX: 8, radiusY: 8, force: 1 }] });
    await sleep(80);
    const visualDuringDown = await page.evaluate(() => {
      const empty = document.querySelector(".empty-tap:last-child");
      return { empty_background_image: empty ? getComputedStyle(empty).backgroundImage : null };
    });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(120);
    const trace = await page.evaluate((at) => ({
      touch_events: window.__androidCandidateTouchQA.events.slice(at.touch),
      pointer_events: window.__androidCandidateTouchQA.pointerEvents.slice(at.pointer),
    }), traceAt);
    return { label, x, y, visual_during_down: visualDuringDown, ...trace };
  }

  async function findEmptyPlayfieldPoint() {
    return page.evaluate(() => {
      const field = document.querySelector("#playfield")?.getBoundingClientRect();
      if (!field) return null;
      for (let y = field.top + 80; y < field.bottom - 80; y += 40) {
        for (let x = field.left + 20; x < field.right - 20; x += 32) {
          const target = document.elementFromPoint(x, y);
          if (target?.closest?.("#playfield") && !target.closest(".note-tile") && !target.closest(".control-launcher")) return { x, y };
        }
      }
      return null;
    });
  }

  async function waitForActionTile(actionId, timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const found = await page.evaluate((actionId) => {
        const tile = document.querySelector(`.note-tile[data-action-id="${actionId}"]:not([hidden])[data-state="pending"]`);
        const head = tile?.querySelector(".note-head");
        const rect = head?.getBoundingClientRect();
        const field = document.querySelector("#playfield")?.getBoundingClientRect();
        if (!tile || !head || !rect || !field || rect.top < field.top + 24 || rect.bottom > field.bottom - 24) return null;
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        return document.elementFromPoint(x, y)?.closest?.(".note-tile") === tile ? { x, y, action_id: actionId } : null;
      }, actionId);
      if (found) return found;
      await sleep(25);
    }
    throw new Error(`Action ${actionId} did not become a natural touch target`);
  }

  async function rawHoldRelease(point, label, holdMs = 300) {
    const freshPoint = await page.evaluate((actionId) => {
      const tile = document.querySelector(`.note-tile[data-action-id="${actionId}"]:not([hidden])[data-state="pending"]`);
      const rect = tile?.querySelector(".note-head")?.getBoundingClientRect();
      const field = document.querySelector("#playfield")?.getBoundingClientRect();
      if (!tile || !rect || !field || rect.top < field.top + 24 || rect.bottom > field.bottom - 24) return null;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      return document.elementFromPoint(x, y)?.closest?.(".note-tile") === tile ? { x, y, action_id: actionId } : null;
    }, point.action_id);
    if (!freshPoint) throw new Error(`${label} was no longer a natural touch target`);
    point = freshPoint;
    const traceAt = await page.evaluate(() => ({
      touch: window.__androidCandidateTouchQA.events.length,
      pointer: window.__androidCandidateTouchQA.pointerEvents.length,
    }));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 51, x: point.x, y: point.y, radiusX: 8, radiusY: 8, force: 1 }] });
    await sleep(holdMs);
    const contactCountDuringHold = await page.locator(".contact-effect").count();
    const visualDuringHold = await page.evaluate((actionId) => {
      const head = document.querySelector(`.note-tile[data-action-id="${actionId}"] .note-head`);
      const contact = document.querySelector(".contact-effect .contact-anchor");
      return {
        head_background_image: head ? getComputedStyle(head).backgroundImage : null,
        contact_background_image: contact ? getComputedStyle(contact).backgroundImage : null,
      };
    }, point.action_id);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(250);
    const trace = await page.evaluate((at) => ({
      touch_events: window.__androidCandidateTouchQA.events.slice(at.touch),
      pointer_events: window.__androidCandidateTouchQA.pointerEvents.slice(at.pointer),
    }), traceAt);
    return { label, ...point, hold_ms: holdMs, contact_count_during_hold: contactCountDuringHold, visual_during_hold: visualDuringHold, ...trace };
  }

  async function waitForHittablePendingTile(timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const tile = await page.evaluate(() => {
        for (const candidate of document.querySelectorAll('.note-tile:not([hidden])[data-state="pending"]')) {
          const rect = candidate.getBoundingClientRect();
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          const hit = x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight ? document.elementFromPoint(x, y) : null;
          if (hit?.closest?.(".note-tile") === candidate) return { action_id: candidate.dataset.actionId, x, y };
        }
        return null;
      });
      if (tile) return tile;
      await sleep(40);
    }
    throw new Error("No naturally hittable pending note tile appeared");
  }

  async function metrics(label, selector = "#start-button") {
    return page.evaluate(({ label, selector }) => {
      const element = document.querySelector(selector);
      const rect = element?.getBoundingClientRect();
      const describe = (item) => {
        const style = getComputedStyle(item);
        return {
          element: `${item.tagName.toLowerCase()}${item.id ? `#${item.id}` : ""}${item.className && typeof item.className === "string" ? `.${item.className.trim().replace(/\s+/g, ".")}` : ""}`,
          scroll_top: item.scrollTop,
          scroll_height: item.scrollHeight,
          client_height: item.clientHeight,
          overflow_y: style.overflowY,
          touch_action: style.touchAction,
          overscroll_behavior_y: style.overscrollBehaviorY,
        };
      };
      const ancestors = [];
      for (let item = element; item; item = item.parentElement) ancestors.push(describe(item));
      let hit = null;
      if (rect) {
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        if (x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight) hit = document.elementFromPoint(x, y);
      }
      return {
        label,
        viewport: { width: innerWidth, height: innerHeight, visual_height: visualViewport?.height ?? null },
        document_scroll_y: scrollY,
        document_scroll_height: document.scrollingElement?.scrollHeight ?? null,
        target: rect ? {
          selector,
          rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height },
          fully_inside_viewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
          center_hit: hit?.id || hit?.className || hit?.tagName || null,
          center_hits_target: Boolean(hit?.closest?.(selector)),
          disabled: Boolean(element.disabled),
        } : null,
        ancestors,
        touch_trace: structuredClone(window.__androidCandidateTouchQA),
      };
    }, { label, selector });
  }

  async function naturallyReach(selector, maxSwipes, prefix) {
    const observations = [await metrics(`${prefix}-initial`, selector)];
    const swipes = [];
    for (let index = 0; index < maxSwipes && !observations.at(-1).target.fully_inside_viewport; index += 1) {
      const viewport = observations.at(-1).viewport;
      const swipe = await rawSwipe(`${prefix}-swipe-${index + 1}`, viewport.width - 20, viewport.height - 70, 100);
      swipes.push(swipe);
      observations.push(await metrics(`${prefix}-after-swipe-${index + 1}`, selector));
    }
    return { observations, swipes, final: observations.at(-1) };
  }

  async function navigateFresh(suffix) {
    const url = new URL(rootUrl);
    url.searchParams.set("qa", "1");
    url.searchParams.set("qa_candidate", candidate);
    url.searchParams.set("qa_tree_sha256", runtimeTree);
    url.searchParams.set("_qa_cb", `${profile}-${suffix}-${Date.now()}`);
    const response = await page.goto(url.href, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.querySelector("#start-button")?.disabled);
    return { url: page.url(), status: response?.status() ?? null, content_type: response?.headers()["content-type"] ?? null };
  }

  async function saveCapture(label, filename) {
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(({ label }) => window.__MPQACapture.downloadCapture(label, "mix"), { label });
    const download = await downloadPromise;
    const path = `${evidence}/${filename}`;
    await download.saveAs(path);
    return path;
  }

  async function decodeCapture(path) {
    await page.evaluate(() => {
      let input = document.querySelector("#qa-android-capture");
      if (!input) { input = document.createElement("input"); input.type = "file"; input.id = "qa-android-capture"; input.hidden = true; document.body.append(input); }
    });
    await page.locator("#qa-android-capture").setInputFiles(path);
    return page.evaluate(async () => {
      const file = document.querySelector("#qa-android-capture").files[0];
      const bytes = await file.arrayBuffer();
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      let peak = 0, sumSquares = 0, samples = 0, nonzero = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        for (const value of buffer.getChannelData(channel)) { const absolute = Math.abs(value); peak = Math.max(peak, absolute); sumSquares += value * value; samples += 1; if (absolute > 1e-7) nonzero += 1; }
      }
      await context.close();
      return { bytes: file.size, duration_s: buffer.duration, sample_rate_hz: buffer.sampleRate, channels: buffer.numberOfChannels, peak, rms: Math.sqrt(sumSquares / Math.max(samples, 1)), nonzero_samples: nonzero };
    });
  }

  async function verifyPublicDeployment() {
    return page.evaluate(async ({ rootUrl, expectedBuildIdentitySha, expectedBuildIdentityBytes, expectedPublicTree, expectedQaCommit, expectedPublicFiles, publicUiPreloadPaths, candidate, runtimeTree, verifyPublicAssets }) => {
      const sha256 = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map((value) => value.toString(16).padStart(2, "0")).join("");
      const fetchBytes = async (url, suffix) => {
        const target = new URL(url);
        target.searchParams.set("_qa_cb", `public-${candidate.slice(0, 8)}-android-${suffix}-${Date.now()}`);
        const response = await fetch(target, { cache: "no-store" });
        const bytes = await response.arrayBuffer();
        return { response, bytes, url: target.href };
      };
      const identityFetch = await fetchBytes(new URL("build-identity.json", rootUrl), "identity");
      const identitySha = await sha256(identityFetch.bytes);
      const identity = JSON.parse(new TextDecoder().decode(identityFetch.bytes));
      const result = {
        identity: {
          status: identityFetch.response.status,
          content_type: identityFetch.response.headers.get("content-type"),
          bytes: identityFetch.bytes.byteLength,
          sha256: identitySha,
          sha_match: identitySha === expectedBuildIdentitySha,
          bytes_match: identityFetch.bytes.byteLength === expectedBuildIdentityBytes,
          runtime_candidate_commit: identity.runtime_candidate_commit,
          runtime_git_subtree: identity.runtime_git_subtree,
          independent_qa_commit: identity.independent_qa_commit,
          independent_qa_verdict: identity.independent_qa_verdict,
          a_b_integrated_into_game: identity.a_b_integrated_into_game,
          game_sound: identity.game_sound,
          musical_selection: identity.musical_selection,
          runtime_listen_contract: identity.runtime_listen_contract,
          runtime_ui_preload_contract: identity.runtime_ui_preload_contract,
          runtime_ui_preload_contract_complete: identity.runtime_ui_preload_contract_complete,
          runtime_ui_preload_contract_match: Array.isArray(identity.runtime_ui_preload_contract)
            && identity.runtime_ui_preload_contract.length === publicUiPreloadPaths.length
            && [...identity.runtime_ui_preload_contract].sort().every((path, index) => path === [...publicUiPreloadPaths].sort()[index]),
          candidate_match: identity.runtime_candidate_commit === candidate,
          runtime_tree_match: identity.runtime_git_subtree === runtimeTree,
          qa_commit_match: identity.independent_qa_commit === expectedQaCommit,
        },
        resources: { checked: 0, passed: 0, failures: [], forbidden_references: [], preload: [], total_bytes: null, tree_sha256: null, tree_match: null },
        listener: null,
        catalogs: [],
        history: [],
      };
      if (verifyPublicAssets) {
        const rows = [...identity.resources_before_identity, {
          path: "build-identity.json",
          url: "build-identity.json",
          bytes: expectedBuildIdentityBytes,
          sha256: expectedBuildIdentitySha,
          mime: "application/json",
        }];
        const checked = [];
        for (let start = 0; start < rows.length; start += 12) {
          checked.push(...await Promise.all(rows.slice(start, start + 12).map(async (row, offset) => {
            const fetched = await fetchBytes(new URL(row.url, rootUrl), `resource-${start + offset}`);
            const actualSha = await sha256(fetched.bytes);
            const contentType = String(fetched.response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
            const textLike = /^(?:text\/|application\/(?:json|javascript))/.test(row.mime);
            const text = textLike ? new TextDecoder().decode(fetched.bytes) : "";
            const forbiddenReferences = textLike
              ? [...new Set(text.match(/localhost|127\.0\.0\.1|file:\/\/|[EK]:[\\/]|(?:^|[^0-9])(?:10\.(?:\d{1,3}\.){2}\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})/gim) ?? [])]
              : [];
            return {
              path: row.path,
              status: fetched.response.status,
              bytes: fetched.bytes.byteLength,
              expected_bytes: row.bytes,
              sha256: actualSha,
              expected_sha256: row.sha256,
              content_type: contentType,
              expected_mime: row.mime,
              forbidden_references: forbiddenReferences,
              pass: fetched.response.status === 200 && fetched.bytes.byteLength === row.bytes && actualSha === row.sha256 && contentType === row.mime,
            };
          })));
        }
        const actualRows = checked.map((row) => ({ path: row.path, bytes: row.bytes, sha256: row.sha256 })).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
        const treeText = actualRows.map((row) => `${row.sha256}  ${row.bytes}  ${row.path}\n`).join("");
        const treeSha = await sha256(new TextEncoder().encode(treeText));
        result.resources = {
          checked: checked.length,
          passed: checked.filter((row) => row.pass).length,
          failures: checked.filter((row) => !row.pass),
          forbidden_references: checked.flatMap((row) => row.forbidden_references.map((match) => ({ path: row.path, match }))),
          preload: checked.filter((row) => publicUiPreloadPaths.includes(row.path)),
          total_bytes: checked.reduce((sum, row) => sum + row.bytes, 0),
          tree_sha256: treeSha,
          tree_match: treeSha === expectedPublicTree,
        };
      }
      const listenerUrl = new URL("listen/", rootUrl);
      const listenerFetch = await fetchBytes(listenerUrl, "listener");
      result.listener = {
        status: listenerFetch.response.status,
        content_type: listenerFetch.response.headers.get("content-type"),
        bytes: listenerFetch.bytes.byteLength,
        relative_contract: identity.runtime_listen_contract,
        expected_resolved_url: listenerUrl.href,
      };
      for (const [name, url] of [["review", "https://superflight.space/review/"], ["r4d", "https://superflight.space/review/r4d/"]]) {
        const fetched = await fetchBytes(url, `catalog-${name}`);
        const html = new TextDecoder().decode(fetched.bytes);
        const documentCopy = new DOMParser().parseFromString(html, "text/html");
        const hrefs = [...documentCopy.querySelectorAll("a[href]")].map((anchor) => new URL(anchor.getAttribute("href"), url).href).filter((href) => href === new URL(rootUrl).href);
        const failedHistory = {};
        for (const version of ["v007", "v006", "v005"]) {
          const historyLink = [...documentCopy.querySelectorAll("a[href]")].find((anchor) => new URL(anchor.getAttribute("href"), url).href === `https://superflight.space/review/r4d/music-performance-01/${version}/`);
          const cardText = historyLink?.closest("article")?.textContent?.replace(/\s+/g, " ").trim() ?? "";
          failedHistory[version] = { found: Boolean(historyLink), text: cardText, labeled_failed: /Public QA FAIL/i.test(cardText) };
        }
        result.catalogs.push({ name, status: fetched.response.status, content_type: fetched.response.headers.get("content-type"), current_hrefs: [...new Set(hrefs)], current_mentions: hrefs.length, failed_history: failedHistory });
      }
      for (const spec of [
        { version: "v007", sha256: "57eb9750a4e1bf5735282e25a675588d2f4d0e7fefd3cee4d0edea707cd14a2a" },
        { version: "v006", sha256: "d7abac067c33e513c336f1d1be2765351741c6b46a8c2cad7e3dcac296061112" },
        { version: "v005", sha256: "38d9c9e852a9c60e8f55ce5de5e1d55232d0942b5c6c093e77aafdb2f63f1426" },
        { version: "v004", sha256: "6379b958ce601b099aa0f0837c479c9e62bf0bcbaf47840b77a5e924504443f7" },
        { version: "v002", sha256: "12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02" },
        { version: "v001", sha256: "b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e" },
      ]) {
        const base = `https://superflight.space/review/r4d/music-performance-01/${spec.version}/`;
        const rootFetch = await fetchBytes(base, `${spec.version}-root`);
        const historyIdentity = await fetchBytes(new URL("build-identity.json", base), `${spec.version}-identity`);
        const historySha = await sha256(historyIdentity.bytes);
        result.history.push({ version: spec.version, root_status: rootFetch.response.status, identity_status: historyIdentity.response.status, identity_sha256: historySha, expected_sha256: spec.sha256, unchanged: historySha === spec.sha256 });
      }
      return result;
    }, { rootUrl, expectedBuildIdentitySha, expectedBuildIdentityBytes, expectedPublicTree, expectedQaCommit, expectedPublicFiles, publicUiPreloadPaths, candidate, runtimeTree, verifyPublicAssets });
  }

  result.navigation = await navigateFresh("main");
  let expectedUiImages = [];
  if (preloadMode) {
    expectedUiImages = publicMode ? publicUiPreloadPaths : await page.evaluate(async () => {
      const response = await fetch("./assets/ui/rev2/ui-manifest.json", { cache: "no-store" });
      const manifest = await response.json();
      return [manifest.master.file, ...manifest.sprites.map((sprite) => sprite.file)].map((path) => `assets/ui/rev2/${path}`);
    });
  }
  result.initial = await metrics("initial");
  result.settings_contract = await page.evaluate(() => ({
    package_options: [...document.querySelectorAll("#package-select option")].map((option) => ({ value: option.value, text: option.textContent })),
    selected_package: document.querySelector("#package-select").value,
    timbre_options: [...document.querySelectorAll("#timbre-select option")].map((option) => option.value),
    release_options: [...document.querySelectorAll("#release-select option")].map((option) => option.value),
    comparison_links: [...document.querySelectorAll("a.sound-comparison-link")].map((anchor) => ({ href: anchor.getAttribute("href"), target: anchor.target, text: anchor.textContent.trim() })),
    ab_game_options: [...document.querySelectorAll("select option")].filter((option) => /prepared|current \/ a \/ b|a · event|b · prepared/i.test(`${option.value} ${option.textContent}`)).map((option) => ({ value: option.value, text: option.textContent })),
    manual_bpm: document.querySelector("#manual-bpm-input")?.value ?? document.querySelector("#bpm-input")?.value ?? null,
  }));
  if (publicMode && !skipPublicPreflight) result.public = await verifyPublicDeployment();
  if (assetOnly) {
    result.assertions = {
      public_identity_exact: result.public.identity.status === 200 && result.public.identity.sha_match && result.public.identity.bytes_match && result.public.identity.candidate_match && result.public.identity.runtime_tree_match && result.public.identity.qa_commit_match,
      public_ui_preload_contract_exact: result.public.identity.runtime_ui_preload_contract_complete === true && result.public.identity.runtime_ui_preload_contract_match,
      public_preload_resources_exact: result.public.resources.preload.length === publicUiPreloadPaths.length && result.public.resources.preload.every((row) => row.pass),
      public_ab_not_integrated: result.public.identity.a_b_integrated_into_game === false && result.settings_contract.ab_game_options.length === 0,
      public_listener_relative: result.public.listener.status === 200 && result.public.listener.relative_contract === "./listen/" && result.settings_contract.comparison_links.length > 0 && result.settings_contract.comparison_links.every((link) => link.href === "./listen/"),
      public_catalogs_current: result.public.catalogs.every((catalog) => catalog.status === 200 && catalog.current_hrefs.some((href) => href === rootUrl)),
      public_history_unchanged: result.public.history.every((item) => item.root_status === 200 && item.identity_status === 200 && item.unchanged),
      public_failed_history_labeled: result.public.catalogs.find((catalog) => catalog.name === "r4d")?.failed_history.v007.labeled_failed === true
        && result.public.catalogs.find((catalog) => catalog.name === "r4d")?.failed_history.v006.labeled_failed === true
        && result.public.catalogs.find((catalog) => catalog.name === "r4d")?.failed_history.v005.labeled_failed === true,
      public_https: rootUrl.startsWith("https://"),
      public_no_forbidden_refs: result.public.resources.forbidden_references.length === 0,
      public_payload_exact: result.public.resources.checked === expectedPublicFiles && result.public.resources.passed === expectedPublicFiles && result.public.resources.failures.length === 0 && result.public.resources.tree_match,
    };
    return result;
  }
  await page.screenshot({ path: `${evidence}/initial.png` });

  const requestAtStart = requests.length;
  const responseAtStart = responses.length;
  const preloadTraceAt = preloadMode ? await page.evaluate(() => window.__MPQA__.trace().length) : null;
  result.start_reachability = await naturallyReach("#start-button", 2, "start");
  await page.screenshot({ path: `${evidence}/start-reached.png` });
  const finalStart = result.start_reachability.final.target;
  if (!finalStart.fully_inside_viewport || !finalStart.center_hits_target || finalStart.rect.width < 44 || finalStart.rect.height < 44) {
    throw new Error("Start did not become a fully visible >=44x44 natural touch target within two swipes");
  }
  result.start_tap = await rawTapSelector("#start-button", "start");
  const performanceBecameVisible = await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 }).then(() => true, () => false);
  if (!performanceBecameVisible) {
    result.start_failure = await page.evaluate(() => ({
      setup_status: document.querySelector("#setup-status")?.textContent ?? null,
      start_disabled: document.querySelector("#start-button")?.disabled ?? null,
      performance_hidden: document.querySelector("#performance-view")?.hidden ?? null,
      diagnostics: window.__MPQA__?.trace?.().slice(-40) ?? [],
    }));
    await page.screenshot({ path: `${evidence}/start-failure.png` });
    result.touch_trace = await page.evaluate(() => structuredClone(window.__androidCandidateTouchQA));
    result.assertions = {
      start_raw_touch_running: false,
      no_page_errors: result.page_errors.length === 0,
      no_console_errors: result.console_errors.length === 0,
      no_request_failures: result.request_failures.length === 0,
      no_http_errors: result.responses_ge_400.length === 0,
    };
    return result;
  }
  const runningBeforeControl = await runtime();
  const uiSourceAuditRequestAt = requests.length;
  const uiSourceBefore = dataUiMode ? await readUiSourceContract() : null;
  const uiSourceAuditRequests = requests.slice(uiSourceAuditRequestAt);
  const postPerformanceRequestAt = requests.length;
  const postPerformanceResponseAt = responses.length;
  const postPerformanceTraceAt = preloadMode ? await page.evaluate(() => window.__MPQA__.trace().length) : null;
  if (preloadMode) {
    const preloadTrace = await page.evaluate((at) => window.__MPQA__.trace().slice(at), preloadTraceAt);
    const ready = preloadTrace.find((entry) => entry.event === "ui_resources_ready");
    const transportStart = preloadTrace.find((entry) => entry.event === "transport_start");
    const requestedPaths = [...new Set(requests.map((entry) => runtimeRelativePath(entry.url))
      .filter((path) => path.startsWith("assets/ui/rev2/") && path.endsWith(".png")))];
    const successfulPaths = [...new Set(responses.filter((entry) => entry.status === 200).map((entry) => runtimeRelativePath(entry.url))
      .filter((path) => path.startsWith("assets/ui/rev2/") && path.endsWith(".png")))];
    result.preload = {
      expected_paths: expectedUiImages,
      requested_paths_before_performance: requestedPaths,
      successful_paths_before_performance: successfulPaths,
      source_responses_before_performance: responses.filter((entry) => {
        const path = runtimeRelativePath(entry.url);
        return path.startsWith("assets/ui/rev2/") && path.endsWith(".png");
      }),
      ready_event: ready ?? null,
      transport_start_event: transportStart ?? null,
      ready_before_transport: Boolean(ready && transportStart && ready.seq < transportStart.seq),
      atlas_requested: requests.some((entry) => entry.url.includes("observatory-state-atlas.png")),
      interactions: null,
      post_input_requests: null,
      post_input_responses: null,
      post_input_trace: null,
      ui_source_contract_before: uiSourceBefore,
      pre_transport_non_http_requests: requests.slice(requestAtStart, uiSourceAuditRequestAt)
        .filter((entry) => !/^https?:/i.test(entry.url)),
      pre_transport_non_http_responses: responses.slice(responseAtStart)
        .filter((entry) => !/^https?:/i.test(entry.url)),
      ui_source_audit_requests: uiSourceAuditRequests,
      resource_lifetime: null,
    };
  }
  await page.screenshot({ path: `${evidence}/after-start.png` });

  const launcherTap = await rawTapSelector("#control-launcher", "control-launcher");
  await page.locator("#control-overlay").waitFor({ state: "visible" });
  const pausedOne = await runtimeVisual();
  await sleep(500);
  const pausedTwo = await runtimeVisual();
  await page.screenshot({ path: `${evidence}/paused-control.png` });
  const continueReach = await naturallyReach("#continue-button", 2, "continue");
  const continueTap = await rawTapSelector("#continue-button", "continue");
  await page.locator("#control-overlay").waitFor({ state: "hidden" });
  const resumedImmediate = await runtime();
  await sleep(420);
  const resumedLater = await runtime();
  await page.screenshot({ path: `${evidence}/after-continue.png` });

  const captureLabel = `android-${profile}-current-music-note`;
  await page.waitForFunction(() => window.__MPQA__.snapshot("rev3-runtime").session.beat >= 0, null, { timeout: 15000 });
  const noteTarget = await waitForHittablePendingTile();
  const requestAtNoteInput = requests.length;
  const probeAt = await page.evaluate(() => window.__MPQACapture.events.length);
  await page.evaluate((label) => {
    for (const name of Object.keys(window.__MPQACapture.peaks)) window.__MPQACapture.peaks[name] = 0;
    window.__MPQACapture.startCapture(label);
  }, captureLabel);
  const noteTap = await rawTapSelector(`.note-tile[data-action-id="${noteTarget.action_id}"]`, "note-tile");
  await sleep(1400);
  const captureSizes = await page.evaluate((label) => window.__MPQACapture.stopCapture(label), captureLabel);
  const capturePeaks = await page.evaluate(() => ({ ...window.__MPQACapture.peaks }));
  const captureTrace = await page.evaluate((at) => window.__MPQACapture.events.slice(at), probeAt);
  const capturePath = await saveCapture(captureLabel, `${profile}-current-music-mix.webm`);
  const decoded = await decodeCapture(capturePath);
  const afterAudio = await runtime();

  result.control_flow = {
    launcher_tap: launcherTap,
    running_before_control: { status: runningBeforeControl.session.status, beat: runningBeforeControl.session.beat, logical_s: runningBeforeControl.session.logicalSeconds },
    paused_one: { status: pausedOne.snapshot.session.status, beat: pausedOne.snapshot.session.beat, logical_s: pausedOne.snapshot.session.logicalSeconds, tiles: pausedOne.tiles },
    paused_two: { status: pausedTwo.snapshot.session.status, beat: pausedTwo.snapshot.session.beat, logical_s: pausedTwo.snapshot.session.logicalSeconds, tiles: pausedTwo.tiles },
    continue_reachability: continueReach,
    continue_tap: continueTap,
    resumed_immediate: { status: resumedImmediate.session.status, beat: resumedImmediate.session.beat, logical_s: resumedImmediate.session.logicalSeconds },
    resumed_later: { status: resumedLater.session.status, beat: resumedLater.session.beat, logical_s: resumedLater.session.logicalSeconds },
    after_audio: { status: afterAudio.session.status, beat: afterAudio.session.beat, logical_s: afterAudio.session.logicalSeconds },
    overlay_hidden_after_continue: await page.locator("#control-overlay").isHidden(),
  };
  const notePointerDown = noteTap.pointer_events.find((event) => event.type === "pointerdown");
  const firstSourceStart = captureTrace.find((event) => event.event === "buffer_source_start");
  result.audio = {
    note_target: noteTarget,
    note_tap: noteTap,
    scheduling_correlation: {
      pointerdown_event_ms: notePointerDown?.event_time_ms ?? null,
      first_buffer_source_start_perf_ms: firstSourceStart?.perf_ms ?? null,
      scheduler_delta_ms: notePointerDown && firstSourceStart ? firstSourceStart.perf_ms - notePointerDown.event_time_ms : null,
      scope: "same browser performance clock; source scheduling plus captured PCM, not physical DAC latency",
    },
    capture_sizes: captureSizes,
    capture_peaks: capturePeaks,
    decoded,
    trace: captureTrace,
    requests_after_note_input: requests.slice(requestAtNoteInput),
  };
  result.requests_after_start = requests.slice(requestAtStart);

  if (preloadMode) {
    const interactionTraceAt = await page.evaluate(() => window.__MPQA__.trace().length);
    const emptyPoint = await findEmptyPlayfieldPoint();
    if (!emptyPoint) throw new Error("No natural empty playfield point found");
    const emptyTap = await rawTapPoint(emptyPoint.x, emptyPoint.y, "empty-playfield");
    const holdTarget = await waitForActionTile("mk-action-08");
    const holdRelease = await rawHoldRelease(holdTarget, "mk-action-08-hold-release", 320);
    await page.waitForFunction((at) => window.__MPQA__.trace().slice(at).some((entry) => entry.event === "action_missed"), interactionTraceAt, { timeout: 15000 });
    const interactionTrace = await page.evaluate((at) => window.__MPQA__.trace().slice(at), interactionTraceAt);
    result.preload.interactions = {
      motif_action_id: noteTarget.action_id,
      motif_contact_count_during_down: noteTap.contact_count_during_down,
      motif_buffer_source_starts: captureTrace.filter((entry) => entry.event === "buffer_source_start").length,
      empty_tap: emptyTap,
      empty_resolved: interactionTrace.some((entry) => entry.event === "hit_resolved" && entry.data?.result === "empty"),
      miss_resolved: interactionTrace.some((entry) => entry.event === "action_missed"),
      hold_release: holdRelease,
      hold_hit: interactionTrace.find((entry) => entry.event === "hit_resolved" && entry.data?.action_id === "mk-action-08") ?? null,
      hold_voice_release: interactionTrace.find((entry) => entry.event === "voice_release_request" && entry.data?.action_id === "mk-action-08") ?? null,
    };
    if (dataUiMode) {
      const lifetimeRequestAt = requests.length;
      const lifetimeLauncherTap = await rawTapSelector("#control-launcher", "lifetime-control-launcher");
      await page.locator("#control-overlay").waitFor({ state: "visible" });
      const endReachability = await naturallyReach("#end-attempt-button", 4, "lifetime-end-attempt");
      const endTap = await rawTapSelector("#end-attempt-button", "lifetime-end-attempt");
      await page.locator("#setup-view").waitFor({ state: "visible" });
      const restartReachability = await naturallyReach("#start-button", 2, "lifetime-restart");
      const restartTap = await rawTapSelector("#start-button", "lifetime-restart");
      await page.locator("#performance-view").waitFor({ state: "visible", timeout: 60000 });
      const restartedSnapshot = await runtime();
      const uiSourceAfter = await readUiSourceContract();
      await page.screenshot({ path: `${evidence}/after-restart.png` });
      result.preload.resource_lifetime = {
        launcher_tap: lifetimeLauncherTap,
        end_reachability: endReachability,
        end_tap: endTap,
        restart_reachability: restartReachability,
        restart_tap: restartTap,
        restarted_status: restartedSnapshot.session.status,
        ui_source_contract_after: uiSourceAfter,
        sources_unchanged: uiSourceBefore.rows.every((row, index) => row.source === uiSourceAfter.rows[index]?.source),
        requests: requests.slice(lifetimeRequestAt),
      };
    }
    result.preload.post_input_requests = requests.slice(postPerformanceRequestAt);
    result.preload.post_input_responses = responses.slice(postPerformanceResponseAt);
    result.preload.post_input_trace = await page.evaluate((at) => window.__MPQA__.trace().slice(at), postPerformanceTraceAt);
  }

  result.user_flow_error_counts = {
    console_errors: result.console_errors.length,
    page_errors: result.page_errors.length,
    request_failures: result.request_failures.length,
    http_errors: result.responses_ge_400.length,
  };

  if (runPackages) {
    const packages = [
      { id: "r4d-music-mountain-king-rev2-slice-01", actions: 24 },
      { id: "r4d-music-rondo-alla-turca-rev2-01", actions: 53 },
      { id: "r4d-music-wellerman-rev2-01", actions: 23 },
    ];
    for (const spec of packages) {
      await navigateFresh(`package-${spec.actions}`);
      await page.locator("#package-select").selectOption(spec.id);
      await page.waitForFunction(() => !document.querySelector("#start-button")?.disabled);
      const reach = await naturallyReach("#start-button", 2, `package-${spec.actions}-start`);
      const tap = await rawTapSelector("#start-button", `package-${spec.actions}-start`);
      const visible = await page.locator("#performance-view").waitFor({ state: "visible", timeout: 120000 }).then(() => true, () => false);
      if (!visible) {
        const failure = await page.evaluate(() => ({
          setup_status: document.querySelector("#setup-status")?.textContent ?? null,
          start_disabled: document.querySelector("#start-button")?.disabled ?? null,
          selected_package: document.querySelector("#package-select")?.value ?? null,
          diagnostics: window.__MPQA__?.trace?.().slice(-60) ?? [],
        }));
        await page.screenshot({ path: `${evidence}/package-${spec.actions}-start-failure.png` });
        result.packages.push({ package_id: spec.id, expected_actions: spec.actions, reachability: reach, tap, status: "start-timeout", failure });
        break;
      }
      await sleep(1200);
      const snapshot = await runtime();
      await page.waitForLoadState("networkidle");
      result.packages.push({
        package_id: spec.id,
        expected_actions: spec.actions,
        selected_via: "Playwright selectOption for package switching only; Start used raw trusted touch",
        reachability: reach,
        tap,
        status: snapshot.session.status,
        action_count: snapshot.layout.actions.length,
        tile_count: await page.locator(".note-tile").count(),
        title: await page.locator("#performance-title").textContent(),
      });
    }
  }

  result.touch_trace = await page.evaluate(() => structuredClone(window.__androidCandidateTouchQA));
  result.assertions = {
    initial_document_scroll_y_zero: result.initial.document_scroll_y === 0,
    start_within_two_swipes: result.start_reachability.swipes.length <= 2 && result.start_reachability.final.target.fully_inside_viewport,
    start_min_44: finalStart.rect.width >= 44 && finalStart.rect.height >= 44,
    start_raw_touch_running: runningBeforeControl.session.status === "running",
    control_tap_has_no_move: !launcherTap.touch_events.some((event) => event.type === "touchmove"),
    control_paused: pausedOne.snapshot.session.status === "paused" && pausedTwo.snapshot.session.status === "paused",
    pause_clock_frozen: pausedOne.snapshot.session.beat === pausedTwo.snapshot.session.beat && pausedOne.snapshot.session.logicalSeconds === pausedTwo.snapshot.session.logicalSeconds,
    pause_tiles_frozen: JSON.stringify(pausedOne.tiles) === JSON.stringify(pausedTwo.tiles),
    continue_running: resumedImmediate.session.status === "running" && resumedLater.session.status === "running",
    continue_no_reset: resumedImmediate.session.beat >= pausedTwo.snapshot.session.beat && resumedImmediate.session.beat - pausedTwo.snapshot.session.beat < 0.5,
    continue_advances: resumedLater.session.beat > resumedImmediate.session.beat,
    overlay_closed: result.control_flow.overlay_hidden_after_continue,
    note_pointerdown_trusted: noteTap.pointer_events.some((event) => event.type === "pointerdown" && event.trusted && event.pointer_type === "touch"),
    note_on_solo_pcm_nonzero: capturePeaks.soloDry > 0 && decoded.peak > 0 && decoded.nonzero_samples > 0,
    no_fetch_decode_after_note_input: !captureTrace.some((event) => ["fetch_start", "decode_start"].includes(event.event)),
    no_network_after_note_input: result.audio.requests_after_note_input.length === 0,
    no_ab_game_options: result.settings_contract.ab_game_options.length === 0,
    touch_events_trusted: result.touch_trace.events.length > 0 && result.touch_trace.events.every((event) => event.trusted),
    no_page_errors: result.user_flow_error_counts.page_errors === 0,
    no_console_errors: result.user_flow_error_counts.console_errors === 0,
    no_request_failures: result.user_flow_error_counts.request_failures === 0,
    no_http_errors: result.user_flow_error_counts.http_errors === 0,
  };
  if (runPackages) {
    result.assertions.all_packages_24_53_23 = result.packages.length === 3
      && result.packages.every((item) => item.status === "running" && item.action_count === item.expected_actions && item.tile_count === item.expected_actions);
  }
  if (publicMode && !skipPublicPreflight) {
    result.assertions.public_identity_exact = result.public.identity.status === 200 && result.public.identity.sha_match && result.public.identity.bytes_match && result.public.identity.candidate_match && result.public.identity.runtime_tree_match && result.public.identity.qa_commit_match;
    result.assertions.public_ui_preload_contract_exact = result.public.identity.runtime_ui_preload_contract_complete === true && result.public.identity.runtime_ui_preload_contract_match;
    result.assertions.public_ab_not_integrated = result.public.identity.a_b_integrated_into_game === false && result.settings_contract.ab_game_options.length === 0;
    result.assertions.public_listener_relative = result.public.listener.status === 200 && result.public.listener.relative_contract === "./listen/" && result.settings_contract.comparison_links.length > 0 && result.settings_contract.comparison_links.every((link) => link.href === "./listen/");
    result.assertions.public_catalogs_current = result.public.catalogs.every((catalog) => catalog.status === 200 && catalog.current_hrefs.some((href) => href === rootUrl));
    result.assertions.public_history_unchanged = result.public.history.every((item) => item.root_status === 200 && item.identity_status === 200 && item.unchanged);
    result.assertions.public_failed_history_labeled = result.public.catalogs.find((catalog) => catalog.name === "r4d")?.failed_history.v007.labeled_failed === true
      && result.public.catalogs.find((catalog) => catalog.name === "r4d")?.failed_history.v006.labeled_failed === true
      && result.public.catalogs.find((catalog) => catalog.name === "r4d")?.failed_history.v005.labeled_failed === true;
    result.assertions.public_https = rootUrl.startsWith("https://");
    result.assertions.public_no_forbidden_refs = result.public.resources.forbidden_references.length === 0;
    if (verifyPublicAssets) result.assertions.public_payload_exact = result.public.resources.checked === expectedPublicFiles && result.public.resources.passed === expectedPublicFiles && result.public.resources.failures.length === 0 && result.public.resources.tree_match;
  }
  if (preloadMode) {
    const expectedPaths = [...result.preload.expected_paths].sort();
    const requestedPaths = [...result.preload.requested_paths_before_performance].sort();
    const successfulPaths = [...result.preload.successful_paths_before_performance].sort();
    result.assertions.preload_expected_13 = expectedPaths.length === 13 && JSON.stringify(requestedPaths) === JSON.stringify(expectedPaths) && JSON.stringify(successfulPaths) === JSON.stringify(expectedPaths);
    result.assertions.preload_source_responses_no_store = result.preload.source_responses_before_performance.length === 13
      && result.preload.source_responses_before_performance.every((entry) => entry.status === 200
        && /(?:^|,)\s*no-store\s*(?:,|$)/i.test(entry.cache_control ?? "")
        && /^image\/png(?:;|$)/i.test(entry.content_type ?? ""));
    result.assertions.preload_decoded_before_transport = result.preload.ready_event?.data?.count === 13 && result.preload.ready_before_transport;
    result.assertions.preload_no_atlas = result.preload.atlas_requested === false;
    result.assertions.preload_representative_interactions = result.preload.interactions.motif_contact_count_during_down > 0 && result.preload.interactions.motif_buffer_source_starts > 0 && result.preload.interactions.empty_resolved && result.preload.interactions.miss_resolved && result.preload.interactions.hold_release.contact_count_during_hold > 0 && Boolean(result.preload.interactions.hold_hit) && Boolean(result.preload.interactions.hold_voice_release);
    result.assertions.preload_total_post_input_network_zero = result.preload.post_input_requests.length === 0;
    result.assertions.preload_post_input_http_zero = result.preload.post_input_requests.filter((entry) => /^https?:/i.test(entry.url)).length === 0;
    result.assertions.preload_post_input_audio_fetch_decode_zero = !result.preload.post_input_trace.some((entry) => ["fetch_start", "decode_start"].includes(entry.event));
    if (dataUiMode) {
      const sourceRows = result.preload.ui_source_contract_before.rows;
      const visualBackgrounds = [
        result.preload.ui_source_contract_before.performance_background,
        result.preload.ui_source_contract_before.pending_note_background,
        result.audio.note_tap.visual_during_down.target_background_image,
        result.audio.note_tap.visual_during_down.contact_background_image,
        result.preload.interactions.empty_tap.visual_during_down.empty_background_image,
        result.preload.interactions.hold_release.visual_during_hold.head_background_image,
        result.preload.interactions.hold_release.visual_during_hold.contact_background_image,
      ];
      result.assertions.ui_sources_12_data_one_blob = sourceRows.length === 13
        && sourceRows.filter((row) => row.kind === "data" && row.source_kind_match).length === 12
        && sourceRows.filter((row) => row.kind === "blob" && row.source_kind_match).length === 1;
      result.assertions.ui_sources_installed_and_decoded = sourceRows.every((row) => row.installed && row.decoded && row.natural_width > 0 && row.natural_height > 0);
      result.assertions.ui_source_post_install_audit_emits_no_request = result.preload.ui_source_audit_requests.length === 0;
      result.assertions.ui_master_blob_event_is_pre_transport_non_http = result.preload.pre_transport_non_http_requests.length === 1
        && result.preload.pre_transport_non_http_requests[0].type === "image"
        && /^blob:/i.test(result.preload.pre_transport_non_http_requests[0].url)
        && result.preload.post_input_requests.length === 0;
      result.assertions.ui_visual_backgrounds_applied = visualBackgrounds.every((value) => /(?:blob:|data:image\/png)/i.test(value ?? ""));
      result.assertions.ui_sources_survive_stop_restart = result.preload.resource_lifetime?.sources_unchanged === true
        && result.preload.resource_lifetime?.restarted_status === "running"
        && result.preload.resource_lifetime?.requests.length === 0;
    }
  }
  return result;
}
