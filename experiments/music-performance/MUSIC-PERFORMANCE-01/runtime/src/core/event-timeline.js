const TRACK_SAMPLE_ROLES = Object.freeze({
  pianoBass: "piano",
  pianoInner: "piano",
  pianoLeftHand: "piano",
  pianoHarmony: "piano",
  celloSpiccato: "celloSpiccato",
  celloSustain: "celloSustain",
  timpani: "timpani",
});

export function secondsPerBeat(bpm) {
  if (!Number.isFinite(bpm) || bpm <= 0) throw new RangeError("BPM must be positive");
  return 60 / bpm;
}

export function playbackRateForMidi(targetMidi, rootMidi) {
  if (!Number.isInteger(targetMidi) || !Number.isInteger(rootMidi)) {
    throw new TypeError("MIDI values must be integers");
  }
  return 2 ** ((targetMidi - rootMidi) / 12);
}

export function buildAccompanimentSchedule(accompaniment, instruments, bpm) {
  const beatSeconds = secondsPerBeat(bpm);
  const events = [];
  for (const [track, notes] of Object.entries(accompaniment.tracks)) {
    const role = TRACK_SAMPLE_ROLES[track];
    if (!role) throw new Error(`unsupported accompaniment track ${track}`);
    const zones = instruments.roles[role];
    const playback = accompaniment.playback[track];
    if (!Array.isArray(zones) || !playback) throw new Error(`missing playback data for ${track}`);

    for (const [index, note] of notes.entries()) {
      const sample = selectNearestSample(zones, note.midi);
      events.push(
        Object.freeze({
          id: `${track}-${String(index + 1).padStart(3, "0")}`,
          track,
          midi: note.midi,
          attackBeat: note.attackBeat,
          attackSeconds: note.attackBeat * beatSeconds,
          durationSeconds: note.durationBeats * beatSeconds,
          velocity: note.velocity,
          gain: playback.gain * note.velocity,
          pan: playback.pan,
          releaseSeconds: playback.releaseSeconds,
          assetPath: sample.assetPath,
          rootMidi: sample.rootMidi,
          playbackRate: playbackRateForMidi(note.midi, sample.rootMidi),
        }),
      );
    }
  }
  events.sort(
    (left, right) =>
      left.attackBeat - right.attackBeat || left.track.localeCompare(right.track) || left.id.localeCompare(right.id),
  );
  return Object.freeze(events);
}

export function selectNearestSample(samples, midi) {
  if (!Array.isArray(samples) || samples.length === 0) throw new Error("sample zone list is empty");
  return [...samples].sort(
    (left, right) => Math.abs(midi - left.rootMidi) - Math.abs(midi - right.rootMidi) || left.rootMidi - right.rootMidi,
  )[0];
}
