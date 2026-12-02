export class AudioClockTransport {
  #now;
  #bpm;
  #startTime = null;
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

  startAt(audioTime) {
    if (!Number.isFinite(audioTime)) throw new TypeError("transport start time must be finite");
    this.#startTime = audioTime;
    this.#stoppedBeat = 0;
  }

  beatAt(audioTime = this.#now()) {
    if (!Number.isFinite(audioTime)) throw new TypeError("transport time must be finite");
    if (this.#startTime === null) return this.#stoppedBeat;
    return ((audioTime - this.#startTime) * this.#bpm) / 60;
  }

  stopAt(audioTime = this.#now()) {
    if (this.#startTime === null) return this.#stoppedBeat;
    this.#stoppedBeat = this.beatAt(audioTime);
    this.#startTime = null;
    return this.#stoppedBeat;
  }
}
