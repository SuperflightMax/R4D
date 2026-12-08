async (page) => {
  const rootUrl = "https://superflight.space/review/r4d/music-performance-01/v004/";
  const cacheBust = "dream-piano-v004-android-baseline-20261208";
  const evidence = "E:/R4D/music-performance-01/experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev3/evidence/dream-piano-v004-android-baseline";
  const result = {
    schema: "r4d.music-performance.rev3.dream-piano-v004-android-touch-baseline.v1",
    url: null,
    cache_bust: cacheBust,
    emulation: {
      viewport_css_px: { width: 360, height: 640 },
      is_mobile: true,
      has_touch: true,
      device_scale_factor: 2,
      physical_device: false,
    },
    response: null,
    observations: [],
    swipes: [],
    tap: null,
    console_errors: [],
    page_errors: [],
    request_failures: [],
  };

  page.setDefaultTimeout(60000);
  page.on("console", (message) => { if (message.type() === "error") result.console_errors.push(message.text()); });
  page.on("pageerror", (error) => result.page_errors.push(String(error)));
  page.on("requestfailed", (request) => result.request_failures.push({ url: request.url(), error: request.failure()?.errorText ?? null }));

  await page.addInitScript(() => {
    window.__androidTouchQA = { events: [], preventDefaultCalls: [] };
    const originalPreventDefault = Event.prototype.preventDefault;
    Event.prototype.preventDefault = function patchedPreventDefault() {
      if (this.type.startsWith("touch")) {
        window.__androidTouchQA?.preventDefaultCalls.push({
          type: this.type,
          trusted: this.isTrusted,
          cancelable: this.cancelable,
          target: this.target?.id || this.target?.className || this.target?.tagName || null,
          time_ms: performance.now(),
        });
      }
      return originalPreventDefault.call(this);
    };
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
      window.addEventListener(type, (event) => {
        queueMicrotask(() => {
          window.__androidTouchQA?.events.push({
            type,
            trusted: event.isTrusted,
            cancelable: event.cancelable,
            default_prevented: event.defaultPrevented,
            target: event.target?.id || event.target?.className || event.target?.tagName || null,
            touches: event.touches.length,
            changed_touches: event.changedTouches.length,
            time_ms: performance.now(),
          });
        });
      }, { capture: false, passive: true });
    }
  });

  const url = new URL(rootUrl);
  url.searchParams.set("_qa_cb", cacheBust);
  const response = await page.goto(url.href, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !document.querySelector("#start-button")?.disabled);
  result.url = page.url();
  result.response = {
    status: response?.status() ?? null,
    content_type: response?.headers()["content-type"] ?? null,
    x_frame_options: response?.headers()["x-frame-options"] ?? null,
  };

  async function observe(label) {
    const observation = await page.evaluate((label) => {
      const button = document.querySelector("#start-button");
      const rect = button.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const hit = centerY >= 0 && centerY <= innerHeight && centerX >= 0 && centerX <= innerWidth
        ? document.elementFromPoint(centerX, centerY)
        : null;
      const summarize = (element) => {
        const style = getComputedStyle(element);
        return {
          element: `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${element.className && typeof element.className === "string" ? `.${element.className.trim().replace(/\s+/g, ".")}` : ""}`,
          scroll_top: element.scrollTop,
          scroll_height: element.scrollHeight,
          client_height: element.clientHeight,
          overflow_y: style.overflowY,
          touch_action: style.touchAction,
          overscroll_behavior_y: style.overscrollBehaviorY,
          position: style.position,
        };
      };
      const ancestors = [];
      for (let element = button; element; element = element.parentElement) ancestors.push(summarize(element));
      return {
        label,
        viewport: {
          inner_width: innerWidth,
          inner_height: innerHeight,
          visual_width: visualViewport?.width ?? null,
          visual_height: visualViewport?.height ?? null,
          visual_offset_top: visualViewport?.offsetTop ?? null,
        },
        document: {
          scroll_x: scrollX,
          scroll_y: scrollY,
          scrolling_element: document.scrollingElement?.tagName ?? null,
          scroll_height: document.scrollingElement?.scrollHeight ?? null,
          client_height: document.scrollingElement?.clientHeight ?? null,
          html: summarize(document.documentElement),
          body: summarize(document.body),
        },
        start_button: {
          disabled: button.disabled,
          rect: { x: rect.x, y: rect.y, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height },
          intersects_viewport: rect.bottom > 0 && rect.top < innerHeight,
          fully_inside_viewport: rect.top >= 0 && rect.bottom <= innerHeight,
          center_hit: hit?.id || hit?.className || hit?.tagName || null,
          center_hits_button: Boolean(hit?.closest?.("#start-button")),
        },
        ancestors,
        point_samples: [
          { x: 340, y: 570, elements: document.elementsFromPoint(340, 570).slice(0, 6).map((element) => summarize(element)) },
          { x: 180, y: 570, elements: document.elementsFromPoint(180, 570).slice(0, 6).map((element) => summarize(element)) },
          { x: 28, y: 570, elements: document.elementsFromPoint(28, 570).slice(0, 6).map((element) => summarize(element)) },
        ],
        touch_trace: structuredClone(window.__androidTouchQA),
      };
    }, label);
    result.observations.push(observation);
    return observation;
  }

  const cdp = await page.context().newCDPSession(page);
  async function swipe(label, x, fromY, toY, steps = 10) {
    const before = result.observations.at(-1);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: fromY, radiusX: 8, radiusY: 8, force: 1, id: 1 }] });
    for (let step = 1; step <= steps; step += 1) {
      const y = fromY + ((toY - fromY) * step) / steps;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, radiusX: 8, radiusY: 8, force: 1, id: 1 }] });
      await new Promise((resolve) => setTimeout(resolve, 24));
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await new Promise((resolve) => setTimeout(resolve, 450));
    const after = await observe(`after-${label}`);
    result.swipes.push({
      label,
      x,
      from_y: fromY,
      to_y: toY,
      steps,
      before_document_scroll_y: before.document.scroll_y,
      after_document_scroll_y: after.document.scroll_y,
      before_ancestor_scroll_tops: before.ancestors.map((item) => ({ element: item.element, scroll_top: item.scroll_top })),
      after_ancestor_scroll_tops: after.ancestors.map((item) => ({ element: item.element, scroll_top: item.scroll_top })),
    });
    await page.screenshot({ path: `${evidence}/${label}.png` });
    return after;
  }

  const initial = await observe("initial");
  await page.screenshot({ path: `${evidence}/initial-360x640.png` });
  let latest = await swipe("swipe-right-edge", 340, 570, 120);
  if (!latest.start_button.fully_inside_viewport) latest = await swipe("swipe-left-edge", 28, 570, 120);
  if (!latest.start_button.fully_inside_viewport) latest = await swipe("swipe-center", 180, 570, 120);

  if (latest.start_button.fully_inside_viewport && latest.start_button.center_hits_button) {
    const rect = latest.start_button.rect;
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, radiusX: 8, radiusY: 8, force: 1, id: 2 }] });
    await new Promise((resolve) => setTimeout(resolve, 80));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.locator("#performance-view").waitFor({ state: "visible", timeout: 30000 }).catch(() => {});
    result.tap = await page.evaluate(() => ({
      attempted: true,
      performance_visible: !document.querySelector("#performance-view")?.hidden,
      setup_hidden: document.querySelector("#setup-view")?.hidden,
      touch_trace: structuredClone(window.__androidTouchQA),
    }));
    await page.screenshot({ path: `${evidence}/after-natural-touch-tap.png` });
  } else {
    result.tap = { attempted: false, reason: "start-button-not-naturally-reachable-and-hittable" };
  }

  result.final = await observe("final");
  result.baseline_verdict = result.tap.attempted && result.tap.performance_visible
    ? "PUBLIC_V004_START_REACHABLE_BY_NATURAL_TOUCH"
    : "PUBLIC_V004_START_NOT_REACHABLE_BY_NATURAL_TOUCH";
  return result;
}
