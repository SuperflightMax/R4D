export const AUTHORED_TEMPO_MAP_SCHEMA = "r4d.music-performance.authored-tempo-map.v1";

export function validateAuthoredTempoMap(value) {
  record(value, "tempo map");
  if (value.schema !== AUTHORED_TEMPO_MAP_SCHEMA) throw new Error("unsupported authored tempo map schema");
  positive(value.referenceBpm, "tempo map.referenceBpm");
  positive(value.durationBeats, "tempo map.durationBeats");
  if (!Array.isArray(value.segments) || value.segments.length === 0) throw new Error("tempo map.segments must not be empty");

  let previousBeat = -1;
  const segments = value.segments.map((segment, index) => {
    record(segment, `tempo map.segments[${index}]`);
    finite(segment.startBeat, `tempo map.segments[${index}].startBeat`);
    positive(segment.bpm, `tempo map.segments[${index}].bpm`);
    if (index === 0 && segment.startBeat !== 0) throw new Error("tempo map must start at beat zero");
    if (segment.startBeat <= previousBeat || segment.startBeat >= value.durationBeats) {
      throw new Error("tempo map segment beats must increase inside the performance");
    }
    previousBeat = segment.startBeat;
    return Object.freeze({ startBeat: segment.startBeat, bpm: segment.bpm });
  });

  let previousPauseBeat = -1;
  const pauses = (value.pauses ?? []).map((pause, index) => {
    record(pause, `tempo map.pauses[${index}]`);
    finite(pause.beat, `tempo map.pauses[${index}].beat`);
    positive(pause.durationSeconds, `tempo map.pauses[${index}].durationSeconds`);
    if (pause.beat < 0 || pause.beat > value.durationBeats || pause.beat <= previousPauseBeat) {
      throw new Error("tempo map pause beats must increase inside the performance");
    }
    previousPauseBeat = pause.beat;
    return Object.freeze({ beat: pause.beat, durationSeconds: pause.durationSeconds });
  });

  return Object.freeze({
    schema: AUTHORED_TEMPO_MAP_SCHEMA,
    referenceBpm: value.referenceBpm,
    durationBeats: value.durationBeats,
    segments: Object.freeze(segments),
    pauses: Object.freeze(pauses),
  });
}

export class AuthoredTempoMap {
  #definition;
  #pauseWindows;

  constructor(definition) {
    this.#definition = validateAuthoredTempoMap(definition);
    let accumulatedPauseSeconds = 0;
    this.#pauseWindows = Object.freeze(this.#definition.pauses.map((pause) => {
      const startSeconds = this.#musicalSecondsAtBeat(pause.beat) + accumulatedPauseSeconds;
      accumulatedPauseSeconds += pause.durationSeconds;
      return Object.freeze({ ...pause, startSeconds, endSeconds: startSeconds + pause.durationSeconds });
    }));
  }

  get definition() {
    return this.#definition;
  }

  get referenceBpm() {
    return this.#definition.referenceBpm;
  }

  get durationBeats() {
    return this.#definition.durationBeats;
  }

  sourceSecondsAtBeat(beat) {
    this.#assertBeat(beat);
    const pauseSeconds = this.#definition.pauses
      .filter((pause) => pause.beat <= beat)
      .reduce((sum, pause) => sum + pause.durationSeconds, 0);
    return this.#musicalSecondsAtBeat(beat) + pauseSeconds;
  }

  beatAtSourceSeconds(sourceSeconds) {
    finite(sourceSeconds, "source seconds");
    if (sourceSeconds <= 0) return 0;
    for (const pause of this.#pauseWindows) {
      if (sourceSeconds >= pause.startSeconds && sourceSeconds < pause.endSeconds) return pause.beat;
    }
    const completedPauseSeconds = this.#pauseWindows
      .filter((pause) => sourceSeconds >= pause.endSeconds)
      .reduce((sum, pause) => sum + pause.durationSeconds, 0);
    return this.#beatAtMusicalSeconds(Math.max(0, sourceSeconds - completedPauseSeconds));
  }

  sourceDurationSeconds(fromBeat, toBeat) {
    this.#assertBeat(fromBeat);
    this.#assertBeat(toBeat);
    if (toBeat < fromBeat) throw new RangeError("tempo map interval must move forward");
    return this.sourceSecondsAtBeat(toBeat) - this.sourceSecondsAtBeat(fromBeat);
  }

  #musicalSecondsAtBeat(beat) {
    let seconds = 0;
    for (const [index, segment] of this.#definition.segments.entries()) {
      if (beat <= segment.startBeat) break;
      const nextBeat = this.#definition.segments[index + 1]?.startBeat ?? this.#definition.durationBeats;
      const segmentEnd = Math.min(beat, nextBeat);
      seconds += ((segmentEnd - segment.startBeat) * 60) / segment.bpm;
      if (beat <= nextBeat) break;
    }
    return seconds;
  }

  #beatAtMusicalSeconds(seconds) {
    let remaining = seconds;
    for (const [index, segment] of this.#definition.segments.entries()) {
      const nextBeat = this.#definition.segments[index + 1]?.startBeat ?? this.#definition.durationBeats;
      const segmentSeconds = ((nextBeat - segment.startBeat) * 60) / segment.bpm;
      if (remaining <= segmentSeconds) return Math.min(this.#definition.durationBeats, segment.startBeat + (remaining * segment.bpm) / 60);
      remaining -= segmentSeconds;
    }
    return this.#definition.durationBeats;
  }

  #assertBeat(beat) {
    finite(beat, "beat");
    if (beat < 0 || beat > this.#definition.durationBeats) throw new RangeError("beat is outside the authored tempo map");
  }
}

export class AuthoredTempoTransport {
  #now;
  #map;
  #manualBpm;
  #anchorAudioTime = null;
  #anchorSourceSeconds = 0;

  constructor({ now, tempoMap, manualBpm = undefined }) {
    if (typeof now !== "function") throw new TypeError("transport now must be a function");
    this.#now = now;
    this.#map = tempoMap instanceof AuthoredTempoMap ? tempoMap : new AuthoredTempoMap(tempoMap);
    this.#manualBpm = manualBpm ?? this.#map.referenceBpm;
    positive(this.#manualBpm, "manual BPM");
  }

  get bpm() { return this.#manualBpm; }
  get tempoScale() { return this.#manualBpm / this.#map.referenceBpm; }
  get isRunning() { return this.#anchorAudioTime !== null; }
  get preservesPitch() { return true; }

  startAt(audioTime, beat = 0) {
    finite(audioTime, "transport start time");
    this.#anchorSourceSeconds = this.#sourceAnchorAtBeat(beat);
    this.#anchorAudioTime = audioTime;
    return beat;
  }

  sourceSecondsAt(audioTime = this.#now()) {
    finite(audioTime, "transport time");
    if (this.#anchorAudioTime === null) return this.#anchorSourceSeconds;
    return this.#anchorSourceSeconds + Math.max(0, audioTime - this.#anchorAudioTime) * this.tempoScale;
  }

  beatAt(audioTime = this.#now()) {
    return this.#beatAtSourceSeconds(this.sourceSecondsAt(audioTime));
  }

  logicalSecondsAt(audioTime = this.#now()) {
    return this.sourceSecondsAt(audioTime) / this.tempoScale;
  }

  secondsAtBeat(beat) {
    return this.#map.sourceSecondsAtBeat(beat) / this.tempoScale;
  }

  durationSecondsBetweenBeats(fromBeat, toBeat) {
    if (toBeat >= fromBeat) return this.#map.sourceDurationSeconds(fromBeat, toBeat) / this.tempoScale;
    return -this.#map.sourceDurationSeconds(toBeat, fromBeat) / this.tempoScale;
  }

  pauseAt(audioTime = this.#now()) {
    this.#anchorSourceSeconds = this.sourceSecondsAt(audioTime);
    this.#anchorAudioTime = null;
    return this.#beatAtSourceSeconds(this.#anchorSourceSeconds);
  }

  stopAt(audioTime = this.#now()) {
    return this.pauseAt(audioTime);
  }

  resumeAt(audioTime = this.#now()) {
    finite(audioTime, "transport resume time");
    if (this.#anchorAudioTime === null) this.#anchorAudioTime = audioTime;
    return this.beatAt(audioTime);
  }

  setBpmAt(manualBpm, audioTime = this.#now()) {
    positive(manualBpm, "manual BPM");
    const wasRunning = this.isRunning;
    this.#anchorSourceSeconds = this.sourceSecondsAt(audioTime);
    this.#manualBpm = manualBpm;
    this.#anchorAudioTime = wasRunning ? audioTime : null;
    return this.#map.beatAtSourceSeconds(this.#anchorSourceSeconds);
  }

  setBeat(beat, audioTime = this.#now()) {
    const wasRunning = this.isRunning;
    this.#anchorSourceSeconds = this.#sourceAnchorAtBeat(beat);
    this.#anchorAudioTime = wasRunning ? audioTime : null;
    return beat;
  }

  advanceSeconds(seconds) {
    finite(seconds, "step seconds");
    if (seconds < 0) throw new RangeError("step seconds must be non-negative");
    if (this.isRunning) throw new Error("manual stepping requires a paused transport");
    this.#anchorSourceSeconds += seconds * this.tempoScale;
    return this.#map.beatAtSourceSeconds(this.#anchorSourceSeconds);
  }

  audioTimeForFutureBeat(beat, audioTime = this.#now()) {
    finite(audioTime, "schedule time");
    const targetSourceSeconds = this.#map.sourceSecondsAtBeat(beat);
    const currentSourceSeconds = this.sourceSecondsAt(audioTime);
    if (targetSourceSeconds < currentSourceSeconds - 1e-9) return null;
    return audioTime + (targetSourceSeconds - currentSourceSeconds) / this.tempoScale;
  }

  #beatAtSourceSeconds(sourceSeconds) {
    const endSourceSeconds = this.#map.sourceSecondsAtBeat(this.#map.durationBeats);
    if (sourceSeconds <= endSourceSeconds) return this.#map.beatAtSourceSeconds(sourceSeconds);
    const finalBpm = this.#map.definition.segments.at(-1).bpm;
    return this.#map.durationBeats + ((sourceSeconds - endSourceSeconds) * finalBpm) / 60;
  }

  #sourceAnchorAtBeat(beat) {
    const leadPause = this.#map.definition.pauses[0];
    if (beat === 0 && leadPause?.beat === 0) return 0;
    return this.#map.sourceSecondsAtBeat(beat);
  }
}

function record(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${name} must be an object`);
}

function finite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be finite`);
}

function positive(value, name) {
  finite(value, name);
  if (value <= 0) throw new RangeError(`${name} must be positive`);
}
