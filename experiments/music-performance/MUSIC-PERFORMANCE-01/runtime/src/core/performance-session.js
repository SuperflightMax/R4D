export class PerformanceSession {
  #manifest;
  #layout;
  #transport;
  #audio;
  #notes;
  #activePointers = new Map();
  #status = "idle";
  #stopReason = null;

  constructor({ manifest, layout, transport, audio }) {
    this.#manifest = manifest;
    this.#layout = layout;
    this.#transport = transport;
    this.#audio = audio;
    this.#notes = new Map(
      layout.map((event) => [
        event.id,
        {
          event,
          state: "pending",
          pointerId: null,
          voiceId: null,
          startedAt: null,
          releasedAt: null,
          startBeat: null,
          releaseBeat: null,
        },
      ]),
    );
  }

  get status() {
    return this.#status;
  }

  start(startAt) {
    if (this.#status !== "idle") throw new Error("performance session can only start once");
    this.#transport.startAt(startAt);
    this.#audio.startAccompaniment(startAt);
    this.#status = "running";
  }

  update(at = this.#audio.now()) {
    if (this.#status !== "running") return this.snapshot(at);
    const beat = this.#transport.beatAt(at);
    for (const note of this.#notes.values()) {
      if (note.state === "pending" && beat > note.event.deadlineBeat) note.state = "missed";
    }
    return this.snapshot(at);
  }

  press(noteId, pointerId, at = this.#audio.now()) {
    if (this.#status !== "running") return rejection("session-not-running");
    if (this.#activePointers.has(pointerId)) return rejection("pointer-already-active");

    this.update(at);
    const note = this.#notes.get(noteId);
    if (!note) return rejection("unknown-note");
    if (note.state !== "pending") return rejection("note-already-resolved");

    const beat = this.#transport.beatAt(at);
    if (beat < note.event.spawnBeat || beat > note.event.deadlineBeat) return rejection("note-not-visible");

    const voiceId = this.#audio.noteOn(note.event, pointerId, at);
    note.state = "active";
    note.pointerId = pointerId;
    note.voiceId = voiceId;
    note.startedAt = at;
    note.startBeat = beat;
    this.#activePointers.set(pointerId, noteId);

    return Object.freeze({
      accepted: true,
      noteId,
      pointerId,
      voiceId,
      timingErrorBeats: beat - note.event.beat,
    });
  }

  release(pointerId, at = this.#audio.now(), reason = "pointerup") {
    const noteId = this.#activePointers.get(pointerId);
    if (!noteId) return rejection("pointer-not-active");
    const note = this.#notes.get(noteId);
    const beat = this.#transport.beatAt(at);

    this.#audio.noteOff(note.voiceId, at, reason);
    note.state = "released";
    note.releasedAt = at;
    note.releaseBeat = beat;
    this.#activePointers.delete(pointerId);

    return Object.freeze({
      accepted: true,
      noteId,
      pointerId,
      reason,
      heldBeats: beat - note.startBeat,
      durationErrorBeats: beat - note.startBeat - note.event.durationBeats,
    });
  }

  stop(reason = "stopped", at = this.#audio.now()) {
    if (this.#status === "stopped") return this.snapshot(at);
    if (this.#status === "running") this.update(at);

    for (const noteId of this.#activePointers.values()) {
      const note = this.#notes.get(noteId);
      note.state = "released";
      note.releasedAt = at;
      note.releaseBeat = this.#transport.beatAt(at);
    }
    this.#activePointers.clear();
    this.#audio.stopAll(at);
    this.#transport.stopAt(at);
    this.#status = "stopped";
    this.#stopReason = reason;
    return this.snapshot(at);
  }

  snapshot(at = this.#audio.now()) {
    const beat = this.#transport.beatAt(at);
    const notes = [...this.#notes.values()].map((note) =>
      Object.freeze({
        ...note.event,
        state: note.state,
        pointerId: note.pointerId,
        startedAt: note.startedAt,
        releasedAt: note.releasedAt,
        startBeat: note.startBeat,
        releaseBeat: note.releaseBeat,
        timingErrorBeats: note.startBeat === null ? null : note.startBeat - note.event.beat,
        durationErrorBeats:
          note.startBeat === null || note.releaseBeat === null
            ? null
            : note.releaseBeat - note.startBeat - note.event.durationBeats,
      }),
    );

    return Object.freeze({
      status: this.#status,
      stopReason: this.#stopReason,
      beat,
      durationBeats: this.#manifest.durationBeats,
      notes: Object.freeze(notes),
      activePointerCount: this.#activePointers.size,
      playedCount: notes.filter((note) => note.state === "active" || note.state === "released").length,
      missedCount: notes.filter((note) => note.state === "missed").length,
    });
  }
}

function rejection(reason) {
  return Object.freeze({ accepted: false, reason });
}
