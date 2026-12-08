export class AudioClockTransport {
  #now;
  #bpm;
  #startTime = null;
  #startBeat = 0;
  #stoppedBeat = 0;

  constructor({ now, bpm }) {
    if (typeof now !== "function") throw new TypeError("transport now must be a function");
    if (!Number.isFinite(bpm) || bpm <= 0) throw new RangeError("transport bpm must be positive");
    this.#now = now;
    this.#bpm = bpm;
  }

  get bpm() {
    return this.#bpm;
  }

  get isRunning() {
    return this.#startTime !== null;
  }

  get startTime() {
    return this.#startTime;
  }

  startAt(audioTime, beat = 0) {
    if (!Number.isFinite(audioTime)) throw new TypeError("transport start time must be finite");
    if (!Number.isFinite(beat)) throw new TypeError("transport start beat must be finite");
    this.#startTime = audioTime;
    this.#startBeat = beat;
    this.#stoppedBeat = beat;
  }

  beatAt(audioTime = this.#now()) {
    if (!Number.isFinite(audioTime)) throw new TypeError("transport time must be finite");
    if (this.#startTime === null) return this.#stoppedBeat;
    return this.#startBeat + ((audioTime - this.#startTime) * this.#bpm) / 60;
  }

  stopAt(audioTime = this.#now()) {
    if (this.#startTime === null) return this.#stoppedBeat;
    this.#stoppedBeat = this.beatAt(audioTime);
    this.#startTime = null;
    return this.#stoppedBeat;
  }

  pauseAt(audioTime = this.#now()) {
    return this.stopAt(audioTime);
  }

  resumeAt(audioTime = this.#now()) {
    if (!Number.isFinite(audioTime)) throw new TypeError("transport resume time must be finite");
    if (this.#startTime !== null) return this.beatAt(audioTime);
    this.#startBeat = this.#stoppedBeat;
    this.#startTime = audioTime;
    return this.#stoppedBeat;
  }

  setBpmAt(bpm, audioTime = this.#now()) {
    if (!Number.isFinite(bpm) || bpm <= 0) throw new RangeError("transport bpm must be positive");
    const beat = this.beatAt(audioTime);
    const wasRunning = this.#startTime !== null;
    this.#bpm = bpm;
    this.#stoppedBeat = beat;
    this.#startBeat = beat;
    this.#startTime = wasRunning ? audioTime : null;
    return beat;
  }

  setBeat(beat, audioTime = this.#now()) {
    if (!Number.isFinite(beat)) throw new TypeError("transport beat must be finite");
    const wasRunning = this.#startTime !== null;
    this.#stoppedBeat = beat;
    this.#startBeat = beat;
    this.#startTime = wasRunning ? audioTime : null;
    return beat;
  }

  advanceSeconds(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError("step seconds must be non-negative");
    if (this.#startTime !== null) throw new Error("manual stepping requires a paused transport");
    this.#stoppedBeat += (seconds * this.#bpm) / 60;
    this.#startBeat = this.#stoppedBeat;
    return this.#stoppedBeat;
  }
}
