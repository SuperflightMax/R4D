export const HASH_A = "a".repeat(64);
export const HASH_B = "b".repeat(64);

export function makePackage(overrides = {}) {
  return {
    contractVersion: 1,
    id: "test-piece",
    title: "Test Piece",
    tempoBpm: 60,
    durationBeats: 16,
    accompaniment: {
      url: "./accompaniment.mp3",
      sha256: HASH_A,
      containsSolo: false,
      gain: 0.9,
    },
    solo: {
      instrumentId: "test-instrument",
      releaseSeconds: 0.18,
      samples: [
        {
          id: "full-range-short",
          kind: "short",
          url: "./solo-short.mp3",
          sha256: HASH_B,
          rootMidi: 60,
          minMidi: 48,
          maxMidi: 72,
          releaseSeconds: 0.1,
        },
        {
          id: "full-range-hold",
          kind: "hold",
          url: "./solo-hold.mp3",
          sha256: HASH_B,
          rootMidi: 60,
          minMidi: 48,
          maxMidi: 72,
          releaseSeconds: 0.42,
        },
      ],
    },
    events: [
      { id: "n-1", beat: 1, durationBeats: 0.5, midi: 60, kind: "short" },
      { id: "n-2", beat: 2, durationBeats: 1.5, midi: 62, kind: "hold" },
    ],
    ...overrides,
  };
}

export class FakeAudio {
  constructor() {
    this.time = 0;
    this.accompanimentStarts = [];
    this.noteOns = [];
    this.noteOffs = [];
    this.stopCalls = [];
    this.voiceCounter = 0;
  }

  now() {
    return this.time;
  }

  startAccompaniment(at) {
    this.accompanimentStarts.push(at);
  }

  noteOn(event, pointerId, at) {
    const voiceId = `${event.id}:${pointerId}:${this.voiceCounter++}`;
    this.noteOns.push({ eventId: event.id, pointerId, at, voiceId });
    return voiceId;
  }

  noteOff(voiceId, at, reason) {
    this.noteOffs.push({ voiceId, at, reason });
  }

  stopAll(at) {
    this.stopCalls.push(at);
  }
}
