export const HASH_A = "a".repeat(64);
export const HASH_B = "b".repeat(64);

export function makePackage(overrides = {}) {
  return {
    contractVersion: 2,
    id: "test-piece",
    title: "Test Piece",
    durationBeats: 16,
    tempoOptions: [
      {
        id: "original-60",
        label: "Original 60 BPM",
        tempoBpm: 60,
        accompaniment: {
          url: "./accompaniment.mp3",
          sha256: HASH_A,
          containsSolo: false,
          gain: 0.9,
        },
      },
    ],
    timbres: [
      {
        id: "test-timbre",
        label: "Test timbre",
        instrumentId: "test-instrument",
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
        releaseProfiles: [
          { id: "articulated", label: "Articulated", gainRampSeconds: 0.12, releaseSampleGain: 0, samples: [] },
          { id: "natural", label: "Natural", gainRampSeconds: 0.42, releaseSampleGain: 0, samples: [] },
        ],
      },
    ],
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
    this.logicalMode = false;
  }

  now() {
    return this.time;
  }

  startAccompaniment(at, options = {}) {
    this.accompanimentStarts.push({ at, ...options });
  }

  noteOn(event, pointerId, at) {
    const voiceId = `${event.id}:${pointerId}:${this.voiceCounter++}`;
    this.noteOns.push({ eventId: event.id, pointerId, at, voiceId });
    return voiceId;
  }

  noteOff(voiceId, at, reason) {
    this.noteOffs.push({ voiceId, at, reason });
  }

  stopAll(at, reason) {
    this.stopCalls.push({ at, reason });
  }

  setLogicalMode(enabled) {
    this.logicalMode = Boolean(enabled);
  }
}
