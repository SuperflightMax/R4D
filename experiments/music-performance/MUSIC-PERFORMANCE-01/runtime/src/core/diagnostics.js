const TRACE_SCHEMA = "mpqa.trace.v1";
const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const COMMIT_PATTERN = /^[a-f0-9]{40}$/;

export class PassiveDiagnostics {
  #enabled;
  #records = [];
  #sequence = 0;
  #runId;
  #audioNow = null;
  #contextId = null;
  #providers = new Map();

  constructor(location = globalThis.location) {
    const parameters = new URL(location?.href ?? "http://local.invalid/").searchParams;
    this.#enabled = parameters.get("qa") === "1";
    this.#runId = parameters.get("qa_run_id") || "local-explicit";
    this.candidateCommit = COMMIT_PATTERN.test(parameters.get("qa_candidate") ?? "")
      ? parameters.get("qa_candidate")
      : null;
    this.packageTreeSha256 = SHA256_PATTERN.test(parameters.get("qa_tree_sha256") ?? "")
      ? parameters.get("qa_tree_sha256")
      : null;
    this.scenario = parameters.get("qa_scenario") || "manual";
  }

  get enabled() {
    return this.#enabled;
  }

  attachAudioClock(audioNow, contextId) {
    if (!this.#enabled) return;
    this.#audioNow = audioNow;
    this.#contextId = contextId;
  }

  beginSession(data) {
    if (!this.#enabled) return;
    this.#records = [];
    this.#sequence = 0;
    this.record("session_meta", {
      scenario: this.scenario,
      candidate_commit: this.candidateCommit,
      package_id: data.packageId,
      package_tree_sha256: this.packageTreeSha256,
      build_mode: "local-exact",
      review_url: null,
      user_agent: globalThis.navigator?.userAgent ?? "unknown",
      song_id: data.packageId,
      song_data_sha256: data.manifestSha256,
      layout_version: data.layoutVersion,
      settings: data.settings,
    });
  }

  record(event, data = {}) {
    if (!this.#enabled) return;
    const entry = {
      schema: TRACE_SCHEMA,
      run_id: this.#runId,
      seq: ++this.#sequence,
      event,
      perf_ms: performance.now(),
      ...(this.#audioNow ? { audio_s: safeAudioNow(this.#audioNow) } : {}),
      ...(this.#contextId ? { context_id: this.#contextId } : {}),
      data,
    };
    if (entry.audio_s === null) delete entry.audio_s;
    this.#records.push(Object.freeze(entry));
  }

  snapshot() {
    return this.#records.map((entry) => ({ ...entry, data: structuredClone(entry.data) }));
  }

  registerProvider(name, provider) {
    if (!this.#enabled) return;
    if (typeof name !== "string" || !name || typeof provider !== "function") {
      throw new TypeError("diagnostic provider requires a name and function");
    }
    this.#providers.set(name, provider);
  }

  installGlobal(target = globalThis) {
    if (!this.#enabled) return;
    const diagnostics = this;
    Object.defineProperty(target, "__MPQA__", {
      configurable: true,
      value: Object.freeze({
        enabled: true,
        trace: () => diagnostics.snapshot(),
        jsonLines: () => diagnostics.snapshot().map((entry) => JSON.stringify(entry)).join("\n"),
        providers: () => [...diagnostics.#providers.keys()],
        snapshot: (name) => structuredClone(diagnostics.#providers.get(name)?.() ?? null),
      }),
    });
  }
}

function safeAudioNow(audioNow) {
  try {
    const value = audioNow();
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
