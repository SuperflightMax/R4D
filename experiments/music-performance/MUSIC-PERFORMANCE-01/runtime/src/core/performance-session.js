export class PerformanceSession {
  #manifest;
  #layout;
  #transport;
  #audio;
  #notes;
  #activePointers = new Map();
  #status = "idle";
  #stopReason = null;
  #diagnostics;

  constructor({ manifest, layout, transport, audio, diagnostics = null }) {
    this.#manifest = manifest;
    this.#layout = layout;
    this.#transport = transport;
    this.#audio = audio;
    this.#diagnostics = diagnostics;
    this.#notes = new Map(
      layout.map((event) => [
        event.id,
        {
          event,
          state: "pending",
          pointerId: null,
          voiceIds: Object.freeze([]),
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
      if (note.state === "pending" && beat > note.event.deadlineBeat) {
        note.state = "missed";
        this.#diagnostics?.record("action_missed", {
          action_id: note.event.id,
          expected_transport_s: (note.event.beat * 60) / this.#transport.bpm,
        });
      }
    }
    return this.snapshot(at);
  }

  press(noteId, pointerId, at = this.#audio.now()) {
    if (this.#status !== "running") return this.#reject(pointerId, "session-not-running");
    if (this.#activePointers.has(pointerId)) return this.#reject(pointerId, "pointer-already-active");

    this.update(at);
    const note = this.#notes.get(noteId);
    if (!note) return this.#reject(pointerId, "unknown-note", noteId);
    if (note.state !== "pending") return this.#reject(pointerId, "note-already-resolved", noteId);

    const beat = this.#transport.beatAt(at);
    if (beat < note.event.spawnBeat || beat > note.event.deadlineBeat) {
      return this.#reject(pointerId, "note-not-visible", noteId);
    }

    const secondsPerBeat = 60 / this.#transport.bpm;
    const voiceIds = note.event.notes.map((musicalNote) =>
      this.#audio.noteOn(
        {
          id: `${note.event.id}/${musicalNote.sourceId}`,
          actionId: note.event.id,
          midi: musicalNote.midi,
          kind: musicalNote.kind,
          gain: musicalNote.gain,
          durationBeats: musicalNote.durationBeats,
          durationSeconds: musicalNote.durationBeats * secondsPerBeat,
          velocity: musicalNote.velocity,
          articulation: musicalNote.articulation ?? musicalNote.kind,
          noteName: musicalNote.noteName,
        },
        pointerId,
        at + musicalNote.offsetBeats * secondsPerBeat,
      ),
    );
    note.state = "active";
    note.pointerId = pointerId;
    note.voiceIds = Object.freeze(voiceIds);
    note.startedAt = at;
    note.startBeat = beat;
    this.#activePointers.set(pointerId, noteId);
    this.#diagnostics?.record("hit_resolved", {
      pointer_id: pointerId,
      result: "note",
      action_id: noteId,
      source_note_ids: note.event.notes.map((musicalNote) => musicalNote.sourceId),
      kind: note.event.kind,
      expected_transport_s: (note.event.beat * 60) / this.#transport.bpm,
      voice_ids: voiceIds,
      internal_offsets_s: note.event.notes.map((musicalNote) => musicalNote.offsetBeats * secondsPerBeat),
    });

    return Object.freeze({
      accepted: true,
      noteId,
      pointerId,
      voiceId: voiceIds[0],
      voiceIds,
      releaseMode: note.event.kind === "hold" ? "pointer" : "musical",
      timingErrorBeats: beat - note.event.beat,
    });
  }

  release(pointerId, at = this.#audio.now(), reason = "pointerup") {
    const noteId = this.#activePointers.get(pointerId);
    if (!noteId) return rejection("pointer-not-active");
    const note = this.#notes.get(noteId);
    const beat = this.#transport.beatAt(at);

    if (note.event.kind === "hold") this.#audio.noteOff(note.voiceIds[0], at, reason);
    note.state = "released";
    note.releasedAt = at;
    note.releaseBeat = beat;
    this.#activePointers.delete(pointerId);

    return Object.freeze({
      accepted: true,
      noteId,
      pointerId,
      reason,
      heldBeats: note.event.kind === "hold" ? beat - note.startBeat : null,
      durationErrorBeats:
        note.event.kind === "hold" ? beat - note.startBeat - note.event.durationBeats : null,
      releaseMode: note.event.kind === "hold" ? "pointer" : "musical",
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
    this.#audio.stopAll(at, reason);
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
          note.event.kind !== "hold" || note.startBeat === null || note.releaseBeat === null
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

  #reject(pointerId, reason, noteId = null) {
    this.#diagnostics?.record("hit_resolved", {
      pointer_id: pointerId,
      result: "rejected",
      action_id: noteId,
      reason,
    });
    return rejection(reason);
  }
}

function rejection(reason) {
  return Object.freeze({ accepted: false, reason });
}
