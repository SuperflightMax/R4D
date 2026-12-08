export class ManualStepRecorder {
  #entries = [];
  #inputs = [];
  #replay = null;
  #limit;

  constructor({ limit = 200 } = {}) {
    if (!Number.isInteger(limit) || limit < 5) throw new RangeError("manual-step log limit must be at least five");
    this.#limit = limit;
  }

  record(category, identity, snapshot, details = {}) {
    if (!LOG_CATEGORIES.has(category)) throw new Error(`unknown manual-step category ${category}`);
    const entry = Object.freeze({
      logicalSeconds: snapshot.logicalSeconds,
      beat: snapshot.beat,
      category,
      identity: String(identity),
      details: Object.freeze({ ...details }),
    });
    this.#entries.push(entry);
    if (this.#entries.length > this.#limit) this.#entries.splice(0, this.#entries.length - this.#limit);
    return entry;
  }

  recordInput(phase, input, snapshot) {
    if (!['down', 'up', 'cancel'].includes(phase)) throw new Error(`unknown input phase ${phase}`);
    const event = Object.freeze({
      phase,
      logicalSeconds: snapshot.logicalSeconds,
      beat: snapshot.beat,
      pointerId: String(input.pointerId),
      lane: input.lane,
      actionId: input.actionId ?? null,
    });
    this.#inputs.push(event);
    this.record("INPUT", `${phase} ${event.pointerId} lane${event.lane + 1}`, snapshot, event);
    return event;
  }

  beginReplay() {
    this.#replay = Object.freeze({
      cursor: 0,
      inputs: Object.freeze(this.#inputs.map((input) => Object.freeze({ ...input }))),
    });
    return this.replaySnapshot();
  }

  nextReplayInput() {
    if (!this.#replay || this.#replay.cursor >= this.#replay.inputs.length) return null;
    const input = this.#replay.inputs[this.#replay.cursor];
    this.#replay = Object.freeze({ ...this.#replay, cursor: this.#replay.cursor + 1 });
    return input;
  }

  replaySnapshot() {
    if (!this.#replay) return null;
    return Object.freeze({
      cursor: this.#replay.cursor,
      total: this.#replay.inputs.length,
      next: this.#replay.inputs[this.#replay.cursor] ?? null,
    });
  }

  snapshot(sessionSnapshot) {
    return Object.freeze({
      schema: "r4d.music-performance.manual-step.v1",
      session: sessionSnapshot,
      entries: Object.freeze([...this.#entries]),
      inputs: Object.freeze([...this.#inputs]),
      replay: this.replaySnapshot(),
    });
  }

  reset() {
    this.#entries = [];
    this.#inputs = [];
    this.#replay = null;
  }

  get entries() {
    return Object.freeze([...this.#entries]);
  }
}

export const MANUAL_STEP_LOG_CATEGORIES = Object.freeze([
  "INPUT",
  "STEP",
  "STATE",
  "AUDIO",
  "MISS",
  "END",
]);

const LOG_CATEGORIES = new Set(MANUAL_STEP_LOG_CATEGORIES);
