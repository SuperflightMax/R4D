import assert from "node:assert/strict";
import test from "node:test";

import {
  PreparationResourceError,
  prepareResourceClosure,
} from "../src/core/bounded-preparation.js";

test("selected-attempt preparation bounds fetches to four and decodes to two", async () => {
  const resources = fixtures(8);
  let activeFetches = 0;
  let maxFetches = 0;
  let activeDecodes = 0;
  let maxDecodes = 0;
  const progress = [];
  const result = await prepareResourceClosure({
    resources,
    cache: new Map(),
    fetchBytes: async () => {
      activeFetches += 1;
      maxFetches = Math.max(maxFetches, activeFetches);
      await delay(8);
      activeFetches -= 1;
      return new ArrayBuffer(4);
    },
    decodeBytes: async (resource) => {
      activeDecodes += 1;
      maxDecodes = Math.max(maxDecodes, activeDecodes);
      await delay(6);
      activeDecodes -= 1;
      return { id: resource.id };
    },
    onProgress: (snapshot) => progress.push(snapshot),
  });
  assert.equal(maxFetches, 4);
  assert.equal(maxDecodes, 2);
  assert.equal(result.progress.loaded, 8);
  assert.equal(result.progress.total, 8);
  assert.equal(result.progress.phase, "ready");
  assert.ok(progress.every((snapshot) => snapshot.activeFetches <= 4));
  assert.ok(progress.every((snapshot) => snapshot.activeDecodes <= 2));
});

test("network retry is finite: two failures, one success and bounded backoff", async () => {
  let attempts = 0;
  const sleeps = [];
  const progress = [];
  const result = await prepareResourceClosure({
    resources: fixtures(1),
    cache: new Map(),
    policy: { timeoutMs: 50, maxAttempts: 3, backoffMs: [2, 4] },
    sleep: async (ms) => sleeps.push(ms),
    fetchBytes: async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("transient network failure");
      return new ArrayBuffer(4);
    },
    decodeBytes: async () => ({ ready: true }),
    onProgress: (snapshot) => progress.push(snapshot),
  });
  assert.equal(attempts, 3);
  assert.deepEqual(sleeps, [2, 4]);
  assert.equal(result.progress.retries, 2);
  assert.equal(progress.at(-1).phase, "ready");
});

test("network timeout exhausts exactly three attempts and reports the resource", async () => {
  let attempts = 0;
  await assert.rejects(
    prepareResourceClosure({
      resources: fixtures(1),
      cache: new Map(),
      policy: { timeoutMs: 5, maxAttempts: 3, backoffMs: [0] },
      fetchBytes: (_resource, { signal }) => new Promise((_resolve, reject) => {
        attempts += 1;
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      }),
      decodeBytes: async () => ({ ready: true }),
    }),
    (error) => {
      assert.ok(error instanceof PreparationResourceError);
      assert.equal(error.resourceId, "asset-1");
      assert.equal(error.attempts, 3);
      assert.match(error.message, /таймаут 5 мс/);
      return true;
    },
  );
  assert.equal(attempts, 3);
});

test("retry after a partial failure reuses decoded buffers and fetches only the missing delta", async () => {
  const resources = fixtures(3);
  const cache = new Map();
  const fetchCount = new Map();
  let failThird = true;
  const run = () => prepareResourceClosure({
    resources,
    cache,
    policy: { timeoutMs: 50, maxAttempts: 1, backoffMs: [0] },
    fetchBytes: async (resource) => {
      fetchCount.set(resource.id, (fetchCount.get(resource.id) ?? 0) + 1);
      if (resource.id === "asset-3" && failThird) throw new Error("offline");
      return new ArrayBuffer(4);
    },
    decodeBytes: async (resource) => ({ id: resource.id }),
  });
  await assert.rejects(run(), /offline/);
  assert.equal(cache.size, 2);
  failThird = false;
  const result = await run();
  assert.equal(result.progress.reused, 2);
  assert.equal(fetchCount.get("asset-1"), 1);
  assert.equal(fetchCount.get("asset-2"), 1);
  assert.equal(fetchCount.get("asset-3"), 2);
  assert.equal(result.buffers.size, 3);
});

test("progress reports monotonic loaded resources and exact selected bytes", async () => {
  const resources = fixtures(4);
  const snapshots = [];
  const result = await prepareResourceClosure({
    resources,
    cache: new Map(),
    fetchBytes: async () => new ArrayBuffer(4),
    decodeBytes: async (resource) => resource.id,
    onProgress: (snapshot) => snapshots.push(snapshot),
  });
  assert.equal(result.progress.totalBytes, 10_000);
  assert.equal(result.progress.loadedBytes, 10_000);
  assert.ok(snapshots.every((snapshot, index) => index === 0 || snapshot.loaded >= snapshots[index - 1].loaded));
  assert.ok(snapshots.every((snapshot, index) => index === 0 || snapshot.loadedBytes >= snapshots[index - 1].loadedBytes));
});

function fixtures(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: `asset-${index + 1}`,
    sha256: (index + 1).toString(16).padStart(64, "0"),
    bytes: (index + 1) * 1_000,
  }));
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
