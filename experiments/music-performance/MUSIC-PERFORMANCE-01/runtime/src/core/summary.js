export function buildPerformanceSummary(snapshot, tempoBpm, settings) {
  const playedNotes = snapshot.notes.filter((note) => note.startBeat !== null);
  const attackOffsetsMs = playedNotes.map((note) =>
    note.timingErrorSeconds === null || note.timingErrorSeconds === undefined
      ? note.timingErrorBeats * (60_000 / tempoBpm)
      : note.timingErrorSeconds * 1000,
  );
  const holds = playedNotes
    .filter((note) => note.kind === "hold" && note.durationErrorBeats !== null)
    .map((note) => ({
      noteId: note.id,
      gestureBeats: note.releaseBeat - note.startBeat,
      expectedBeats: note.durationBeats,
      durationErrorBeats: note.durationErrorBeats,
    }));
  const toleranceBeats = 0.2;
  const holdFacts = Object.freeze({
    played: holds.length,
    shorter: holds.filter((hold) => hold.durationErrorBeats < -toleranceBeats).length,
    close: holds.filter((hold) => Math.abs(hold.durationErrorBeats) <= toleranceBeats).length,
    longer: holds.filter((hold) => hold.durationErrorBeats > toleranceBeats).length,
    medianAbsoluteErrorMs: median(holds.map((hold) => Math.abs(hold.durationErrorBeats) * (60_000 / tempoBpm))),
    gestures: Object.freeze(holds),
  });

  return Object.freeze({
    total: snapshot.notes.length,
    played: snapshot.playedCount,
    missed: snapshot.missedCount,
    attackOffsetsMs: Object.freeze(attackOffsetsMs),
    medianAbsoluteAttackErrorMs: median(attackOffsetsMs.map(Math.abs)),
    holds: holdFacts,
    settings: Object.freeze({ ...settings }),
  });
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}
