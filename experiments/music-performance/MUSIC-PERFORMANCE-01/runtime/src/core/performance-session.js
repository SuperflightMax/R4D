export class PerformanceSession {
  #manifest;
  #transport;
  #audio;
  #notes;
  #activePointers = new Map();
  #status = "idle";
  #stopReason = null;
  #diagnostics;
  #futureMotifNotes = [];
  #pauseReason = null;

  constructor({ manifest, layout, transport, audio, diagnostics = null }) {
    this.#manifest = manifest;
    this.#transport = transport;
    this.#audio = audio;
    this.#diagnostics = diagnostics;
    this.#notes = new Map(layout.map((event) => [event.id, noteState(event)]));
  }

  get status() {
    return this.#status;
  }

  get bpm() {
    return this.#transport.bpm;
  }

  start(startAt) {
    if (this.#status !== "idle") throw new Error("performance session can only start once");
    this.#transport.startAt(startAt);
    this.#audio.startAccompaniment(startAt, { fromBeat: 0 });
    this.#status = "running";
  }

  update(at = this.#audio.now()) {
    if (this.#status !== "running" && this.#status !== "stepping") return this.snapshot(at);
    this.#resolveMisses(this.#transport.beatAt(at));
    return this.snapshot(at);
  }

  press(noteId, pointerId, at = this.#audio.now()) {
    if (this.#status !== "running" && this.#status !== "stepping") {
      return this.#reject(pointerId, "session-not-running");
    }
    if (this.#activePointers.has(pointerId)) return this.#reject(pointerId, "pointer-already-active");

    this.update(at);
    const note = this.#notes.get(noteId);
    if (!note) return this.#reject(pointerId, "unknown-note", noteId);
    if (note.state !== "pending") return this.#reject(pointerId, "note-already-resolved", noteId);

    const beat = this.#transport.beatAt(at);
    if (beat < note.event.spawnBeat || beat > note.event.deadlineBeat) {
      return this.#reject(pointerId, "note-not-visible", noteId);
    }

    const voiceIds = note.event.notes.map((musicalNote) => this.#startMusicalNote({
      note,
      musicalNote,
      pointerId,
      when: at + this.#durationBetweenBeats(note.event.beat, note.event.beat + musicalNote.offsetBeats),
    }));
    note.state = "active";
    note.pointerId = pointerId;
    note.voiceIds = Object.freeze(voiceIds);
    note.startedAt = at;
    note.startBeat = beat;
    note.startBpm = this.#transport.bpm;
    note.timingErrorSeconds = this.#durationBetweenBeats(note.event.beat, beat);
    this.#activePointers.set(pointerId, noteId);
    this.#diagnostics?.record("hit_resolved", {
      pointer_id: pointerId,
      result: "note",
      action_id: noteId,
      source_note_ids: note.event.notes.map((musicalNote) => musicalNote.sourceId),
      kind: note.event.kind,
      expected_transport_s: this.#secondsAtBeat(note.event.beat),
      voice_ids: voiceIds,
      internal_offsets_s: note.event.notes.map((musicalNote) =>
        this.#durationBetweenBeats(note.event.beat, note.event.beat + musicalNote.offsetBeats)),
    });

    return Object.freeze({
      accepted: true,
      noteId,
      pointerId,
      voiceId: voiceIds[0],
      voiceIds,
      releaseMode: note.event.kind === "hold" ? "pointer" : "musical",
      timingErrorBeats: beat - note.event.beat,
      timingErrorSeconds: note.timingErrorSeconds,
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
    note.pointerId = null;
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

  pause(reason = "control-panel", at = this.#audio.now()) {
    if (this.#status !== "running") return this.snapshot(at);
    this.update(at);
    const frozenBeat = this.#transport.beatAt(at);
    this.#futureMotifNotes = this.#collectFutureMotifNotes(frozenBeat);

    for (const [pointerId, noteId] of this.#activePointers) {
      const note = this.#notes.get(noteId);
      if (note.event.kind === "hold") {
        this.#audio.noteOff(note.voiceIds[0], at, "interrupted-by-pause");
        note.state = "interrupted";
        note.interruptedByPause = true;
        note.releasedAt = at;
        note.releaseBeat = frozenBeat;
      } else {
        note.state = "released";
        note.releasedAt = at;
        note.releaseBeat = frozenBeat;
      }
      note.pointerId = null;
      this.#activePointers.delete(pointerId);
    }
    this.#audio.stopAll(at, reason);
    this.#transport.pauseAt(at);
    this.#status = "paused";
    this.#pauseReason = reason;
    this.#diagnostics?.record("diagnostic_pause", {
      reason,
      beat: frozenBeat,
      future_motif_notes: this.#futureMotifNotes.length,
    });
    return this.snapshot(at);
  }

  resume(at = this.#audio.now()) {
    if (this.#status !== "paused" && this.#status !== "stepping") {
      throw new Error("only a paused or stepping session can continue");
    }
    if (this.#activePointers.size) throw new Error("release diagnostic contacts before continuing");
    const frozenBeat = this.#transport.beatAt(at);
    this.#audio.setLogicalMode?.(false);
    this.#audio.startAccompaniment(at, { fromBeat: frozenBeat });
    this.#transport.resumeAt(at);
    this.#audio.resumeInterruptedPhrases?.(at);
    for (const pending of this.#futureMotifNotes) {
      if (pending.targetBeat <= frozenBeat) continue;
      const voiceId = this.#startMusicalNote({
        note: pending.note,
        musicalNote: pending.musicalNote,
        pointerId: `resume:${pending.note.event.id}`,
        when: at + this.#durationBetweenBeats(frozenBeat, pending.targetBeat),
      });
      pending.note.voiceIds = Object.freeze([...pending.note.voiceIds, voiceId]);
    }
    this.#futureMotifNotes = [];
    this.#status = "running";
    this.#pauseReason = null;
    return this.snapshot(at);
  }

  setBpm(bpm, at = this.#audio.now()) {
    if (this.#status === "running") throw new Error("BPM changes require an intentional pause");
    this.#transport.setBpmAt(bpm, at);
    return this.snapshot(at);
  }

  updateVisualLead(leadBeats) {
    if (!Number.isFinite(leadBeats) || leadBeats <= 0) throw new RangeError("visual lead must be positive");
    for (const note of this.#notes.values()) {
      note.event = Object.freeze({ ...note.event, spawnBeat: note.event.beat - leadBeats });
    }
  }

  enterStepMode(at = this.#audio.now()) {
    if (this.#status === "running") this.pause("manual-step", at);
    if (this.#status !== "paused" && this.#status !== "stepping") {
      throw new Error("manual stepping requires a live paused session");
    }
    this.#audio.setLogicalMode?.(true);
    this.#status = "stepping";
    return this.snapshot(at);
  }

  stepBy(seconds, at = this.#audio.now()) {
    if (this.#status !== "stepping") throw new Error("manual step mode is not active");
    this.#transport.advanceSeconds(seconds);
    return this.update(at);
  }

  stepToNextEvent(at = this.#audio.now()) {
    if (this.#status !== "stepping") throw new Error("manual step mode is not active");
    const current = this.#transport.beatAt(at);
    const candidates = [];
    for (const note of this.#notes.values()) {
      if (note.state !== "pending") continue;
      if (note.event.spawnBeat > current) candidates.push(note.event.spawnBeat);
      if (note.event.beat > current) candidates.push(note.event.beat);
      if (note.event.deadlineBeat > current) candidates.push(note.event.deadlineBeat + 1e-6);
    }
    const next = candidates.sort((left, right) => left - right)[0];
    if (next === undefined) return this.snapshot(at);
    this.#transport.advanceSeconds(this.#durationBetweenBeats(current, next));
    return this.update(at);
  }

  leaveStepMode(at = this.#audio.now()) {
    if (this.#status !== "stepping") return this.snapshot(at);
    if (this.#activePointers.size) throw new Error("release diagnostic contacts before leaving step mode");
    this.#audio.setLogicalMode?.(false);
    this.#status = "paused";
    this.#pauseReason = "control-panel";
    return this.snapshot(at);
  }

  nextMeaningfulBeat(at = this.#audio.now()) {
    return this.#nextMeaningfulBeat(this.#transport.beatAt(at));
  }

  stop(reason = "stopped", at = this.#audio.now()) {
    if (this.#status === "stopped") return this.snapshot(at);
    if (this.#status === "running" || this.#status === "stepping") this.update(at);

    for (const noteId of this.#activePointers.values()) {
      const note = this.#notes.get(noteId);
      note.state = "released";
      note.releasedAt = at;
      note.releaseBeat = this.#transport.beatAt(at);
      note.pointerId = null;
    }
    this.#activePointers.clear();
    this.#futureMotifNotes = [];
    this.#audio.setLogicalMode?.(false);
    this.#audio.stopAll(at, reason);
    this.#transport.stopAt(at);
    this.#status = "stopped";
    this.#stopReason = reason;
    return this.snapshot(at);
  }

  snapshot(at = this.#audio.now()) {
    const beat = this.#transport.beatAt(at);
    const notes = [...this.#notes.values()].map((note) => Object.freeze({
      ...note.event,
      state: note.state,
      pointerId: note.pointerId,
      startedAt: note.startedAt,
      releasedAt: note.releasedAt,
      startBeat: note.startBeat,
      releaseBeat: note.releaseBeat,
      startBpm: note.startBpm,
      interruptedByPause: note.interruptedByPause,
      timingErrorBeats: note.startBeat === null ? null : note.startBeat - note.event.beat,
      timingErrorSeconds: note.timingErrorSeconds,
      durationErrorBeats:
        note.event.kind !== "hold" || note.startBeat === null || note.releaseBeat === null || note.interruptedByPause
          ? null
          : note.releaseBeat - note.startBeat - note.event.durationBeats,
    }));

    return Object.freeze({
      status: this.#status,
      stopReason: this.#stopReason,
      pauseReason: this.#pauseReason,
      beat,
      bpm: this.#transport.bpm,
      logicalSeconds: this.#transport.logicalSecondsAt?.(at) ?? (beat * 60) / this.#transport.bpm,
      durationBeats: this.#manifest.durationBeats,
      notes: Object.freeze(notes),
      activePointerCount: this.#activePointers.size,
      playedCount: notes.filter((note) => ["active", "released", "interrupted"].includes(note.state)).length,
      missedCount: notes.filter((note) => note.state === "missed").length,
      interruptedHoldCount: notes.filter((note) => note.interruptedByPause).length,
      nextMeaningfulBeat: this.#nextMeaningfulBeat(beat),
    });
  }

  #nextMeaningfulBeat(current) {
    return [...this.#notes.values()]
      .filter((note) => note.state === "pending")
      .flatMap((note) => [note.event.spawnBeat, note.event.beat, note.event.deadlineBeat])
      .filter((beat) => beat > current)
      .sort((left, right) => left - right)[0] ?? null;
  }

  #resolveMisses(beat) {
    for (const note of this.#notes.values()) {
      if (note.state === "pending" && beat > note.event.deadlineBeat) {
        note.state = "missed";
        this.#diagnostics?.record("action_missed", {
          action_id: note.event.id,
          expected_transport_s: this.#secondsAtBeat(note.event.beat),
        });
      }
    }
  }

  #collectFutureMotifNotes(frozenBeat) {
    const pending = [];
    for (const note of this.#notes.values()) {
      if (note.startBeat === null || note.event.kind === "hold") continue;
      for (const musicalNote of note.event.notes) {
        const targetBeat = note.startBeat + musicalNote.offsetBeats;
        if (targetBeat > frozenBeat + 1e-9) pending.push({ note, musicalNote, targetBeat });
      }
    }
    return pending;
  }

  #startMusicalNote({ note, musicalNote, pointerId, when }) {
    return this.#audio.noteOn({
      id: `${note.event.id}/${musicalNote.sourceId}`,
      actionId: note.event.id,
      midi: musicalNote.midi,
      kind: musicalNote.kind,
      gain: musicalNote.gain,
      durationBeats: musicalNote.durationBeats,
      durationSeconds: this.#durationBetweenBeats(
        note.event.beat + musicalNote.offsetBeats,
        note.event.beat + musicalNote.offsetBeats + musicalNote.durationBeats,
      ),
      velocity: musicalNote.velocity,
      articulation: musicalNote.articulation ?? musicalNote.kind,
      noteName: musicalNote.noteName,
      assetId: musicalNote.assetId,
      phraseClip: musicalNote.phraseClip,
      clipLeadingSeconds: musicalNote.clipLeadingSeconds,
      internalEvents: musicalNote.internalEvents,
    }, pointerId, when);
  }

  #durationBetweenBeats(fromBeat, toBeat) {
    return this.#transport.durationSecondsBetweenBeats?.(fromBeat, toBeat)
      ?? ((toBeat - fromBeat) * 60) / this.#transport.bpm;
  }

  #secondsAtBeat(beat) {
    return this.#transport.secondsAtBeat?.(beat) ?? (beat * 60) / this.#transport.bpm;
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

function noteState(event) {
  return {
    event,
    state: "pending",
    pointerId: null,
    voiceIds: Object.freeze([]),
    startedAt: null,
    releasedAt: null,
    startBeat: null,
    releaseBeat: null,
    startBpm: null,
    timingErrorSeconds: null,
    interruptedByPause: false,
  };
}

function rejection(reason) {
  return Object.freeze({ accepted: false, reason });
}
