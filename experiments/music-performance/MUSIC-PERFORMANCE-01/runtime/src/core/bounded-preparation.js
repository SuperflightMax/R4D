export const DEFAULT_PREPARATION_POLICY = Object.freeze({
  fetchConcurrency: 4,
  decodeConcurrency: 2,
  timeoutMs: 30_000,
  maxAttempts: 3,
  backoffMs: Object.freeze([250, 750]),
});

export class PreparationResourceError extends Error {
  constructor(resource, attempts, cause) {
    super(`Не удалось подготовить ${resource.id} после ${attempts} попыток: ${readableError(cause)}`);
    this.name = "PreparationResourceError";
    this.resourceId = resource.id;
    this.attempts = attempts;
    this.cause = cause;
  }
}

export function normalizePreparationPolicy(value = {}) {
  const policy = {
    fetchConcurrency: integer(value.fetchConcurrency ?? DEFAULT_PREPARATION_POLICY.fetchConcurrency, "fetch concurrency", 1, 8),
    decodeConcurrency: integer(value.decodeConcurrency ?? DEFAULT_PREPARATION_POLICY.decodeConcurrency, "decode concurrency", 1, 4),
    timeoutMs: integer(value.timeoutMs ?? DEFAULT_PREPARATION_POLICY.timeoutMs, "preparation timeout", 1, 120_000),
    maxAttempts: integer(value.maxAttempts ?? DEFAULT_PREPARATION_POLICY.maxAttempts, "preparation attempts", 1, 5),
    backoffMs: validateBackoff(value.backoffMs ?? DEFAULT_PREPARATION_POLICY.backoffMs),
  };
  return Object.freeze({ ...policy, backoffMs: Object.freeze(policy.backoffMs) });
}

export async function retryWithTimeout(operation, {
  resource,
  policy = DEFAULT_PREPARATION_POLICY,
  onAttempt = () => {},
  sleep = defaultSleep,
} = {}) {
  if (typeof operation !== "function") throw new TypeError("retry operation must be a function");
  if (!resource?.id) throw new TypeError("retry resource must have an id");
  const normalized = normalizePreparationPolicy(policy);
  let lastError = null;
  for (let attempt = 1; attempt <= normalized.maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new Error(`timeout after ${normalized.timeoutMs} ms`)), normalized.timeoutMs);
    try {
      onAttempt(Object.freeze({ phase: "attempt", resourceId: resource.id, attempt, maxAttempts: normalized.maxAttempts }));
      const value = await operation({ signal: controller.signal, attempt, maxAttempts: normalized.maxAttempts });
      onAttempt(Object.freeze({ phase: "success", resourceId: resource.id, attempt, maxAttempts: normalized.maxAttempts }));
      return value;
    } catch (error) {
      lastError = controller.signal.aborted
        ? new Error(`таймаут ${normalized.timeoutMs} мс`, { cause: error })
        : error;
      onAttempt(Object.freeze({
        phase: attempt === normalized.maxAttempts ? "exhausted" : "retry",
        resourceId: resource.id,
        attempt,
        maxAttempts: normalized.maxAttempts,
        error: readableError(lastError),
      }));
      if (attempt < normalized.maxAttempts) {
        await sleep(normalized.backoffMs[Math.min(attempt - 1, normalized.backoffMs.length - 1)] ?? 0);
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  throw new PreparationResourceError(resource, normalized.maxAttempts, lastError);
}

export async function prepareResourceClosure({
  resources,
  cache,
  fetchBytes,
  decodeBytes,
  policy = DEFAULT_PREPARATION_POLICY,
  onProgress = () => {},
  onAttempt = () => {},
  sleep = defaultSleep,
}) {
  if (!Array.isArray(resources)) throw new TypeError("preparation resources must be an array");
  if (!(cache instanceof Map)) throw new TypeError("preparation cache must be a Map");
  if (typeof fetchBytes !== "function" || typeof decodeBytes !== "function") {
    throw new TypeError("preparation fetch and decode functions are required");
  }
  const normalized = normalizePreparationPolicy(policy);
  const logicalResources = uniqueLogicalResources(resources);
  const uniqueByHash = uniquePhysicalResources(logicalResources);
  const state = {
    phase: "preparing",
    loaded: 0,
    total: uniqueByHash.length,
    loadedBytes: 0,
    totalBytes: uniqueByHash.reduce((sum, resource) => sum + resource.bytes, 0),
    reused: 0,
    fetched: 0,
    decoded: 0,
    activeFetches: 0,
    activeDecodes: 0,
    retries: 0,
    failedResourceId: null,
    error: null,
  };
  const emit = () => onProgress(Object.freeze({ ...state }));
  const pending = [];
  for (const resource of uniqueByHash) {
    if (cache.has(resource.sha256)) {
      state.loaded += 1;
      state.loadedBytes += resource.bytes;
      state.reused += 1;
    } else pending.push(resource);
  }
  emit();

  const decodeLimiter = createLimiter(normalized.decodeConcurrency, (active) => {
    state.activeDecodes = active;
    emit();
  });
  let cursor = 0;
  let failure = null;
  const decodeJobs = [];
  const workers = Array.from({ length: Math.min(normalized.fetchConcurrency, pending.length) }, async () => {
    while (!failure) {
      const index = cursor;
      cursor += 1;
      if (index >= pending.length) return;
      const resource = pending[index];
      let fetchActive = false;
      try {
        state.activeFetches += 1;
        fetchActive = true;
        emit();
        const bytes = await retryWithTimeout(
          (attempt) => fetchBytes(resource, attempt),
          {
            resource,
            policy: normalized,
            sleep,
            onAttempt(event) {
              if (event.phase === "retry") state.retries += 1;
              onAttempt(event);
              emit();
            },
          },
        );
        state.activeFetches -= 1;
        fetchActive = false;
        state.fetched += 1;
        emit();
        decodeJobs.push(decodeLimiter.run(() => decodeBytes(resource, bytes)).then((decoded) => {
          cache.set(resource.sha256, decoded);
          state.decoded += 1;
          state.loaded += 1;
          state.loadedBytes += resource.bytes;
          emit();
        }).catch((error) => {
          failure ??= error;
          state.failedResourceId = resource.id;
          state.error = readableError(error);
          emit();
        }));
      } catch (error) {
        if (fetchActive) state.activeFetches = Math.max(0, state.activeFetches - 1);
        failure ??= error;
        state.failedResourceId = resource.id;
        state.error = readableError(error);
        emit();
      }
    }
  });
  await Promise.all(workers);
  await Promise.all(decodeJobs);
  await decodeLimiter.idle();
  if (failure) {
    state.phase = "error";
    emit();
    throw failure;
  }
  state.phase = "ready";
  emit();
  return Object.freeze({
    progress: Object.freeze({ ...state }),
    buffers: new Map(logicalResources.map((resource) => [resource.id, cache.get(resource.sha256)])),
  });
}

function uniqueLogicalResources(resources) {
  const byId = new Map();
  for (const candidate of resources) {
    const resource = validateResource(candidate);
    const previous = byId.get(resource.id);
    if (previous && (previous.sha256 !== resource.sha256 || previous.bytes !== resource.bytes)) {
      throw new Error(`conflicting preparation resource ${resource.id}`);
    }
    byId.set(resource.id, resource);
  }
  return [...byId.values()];
}

function uniquePhysicalResources(resources) {
  const byHash = new Map();
  for (const resource of resources) {
    const previous = byHash.get(resource.sha256);
    if (previous && previous.bytes !== resource.bytes) throw new Error(`conflicting bytes for ${resource.sha256}`);
    if (!previous) byHash.set(resource.sha256, resource);
  }
  return [...byHash.values()];
}

function validateResource(value) {
  if (!value || typeof value.id !== "string" || !value.id) throw new TypeError("preparation resource id is required");
  if (!/^[a-f0-9]{64}$/.test(value.sha256 ?? "")) throw new TypeError(`${value.id} requires SHA-256`);
  if (!Number.isInteger(value.bytes) || value.bytes <= 0) throw new TypeError(`${value.id} requires a positive byte count`);
  return Object.freeze({ ...value });
}

function createLimiter(limit, onActive) {
  let active = 0;
  const waiting = [];
  const idleWaiters = [];
  const pump = () => {
    while (active < limit && waiting.length) {
      const job = waiting.shift();
      active += 1;
      onActive(active);
      Promise.resolve()
        .then(job.task)
        .then(job.resolve, job.reject)
        .finally(() => {
          active -= 1;
          onActive(active);
          if (active === 0 && waiting.length === 0) idleWaiters.splice(0).forEach((resolve) => resolve());
          pump();
        });
    }
  };
  return {
    run(task) {
      return new Promise((resolve, reject) => {
        waiting.push({ task, resolve, reject });
        pump();
      });
    },
    idle() {
      if (active === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise((resolve) => idleWaiters.push(resolve));
    },
  };
}

function validateBackoff(value) {
  if (!Array.isArray(value) || value.length === 0 || value.some((item) => !Number.isInteger(item) || item < 0 || item > 30_000)) {
    throw new TypeError("preparation backoff must be a bounded millisecond array");
  }
  return [...value];
}

function integer(value, label, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) throw new RangeError(`${label} must be ${minimum}..${maximum}`);
  return value;
}

function defaultSleep(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

function readableError(error) {
  return error instanceof Error ? error.message : String(error);
}
