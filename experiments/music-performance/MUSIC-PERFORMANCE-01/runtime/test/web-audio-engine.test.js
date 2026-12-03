import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { WebAudioMusicEngine } from "../src/audio/web-audio-engine.js";
import { makePackage } from "./fixtures.js";

test("note-on uses only prepared buffers and performs no fetch or decode", async () => {
  const accompanimentBytes = new TextEncoder().encode("accompaniment");
  const sampleBytes = new TextEncoder().encode("solo-sample");
  const releaseBytes = new TextEncoder().encode("release-sample");
  const manifestSource = makePackage({
    tempoOptions: [
      {
        id: "original-60",
        label: "Original 60 BPM",
        tempoBpm: 60,
        accompaniment: {
          url: "./accompaniment.mp3",
          sha256: hash(accompanimentBytes),
          containsSolo: false,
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
            url: "./solo.mp3",
            sha256: hash(sampleBytes),
            rootMidi: 60,
            minMidi: 48,
            maxMidi: 72,
            releaseSeconds: 0.1,
          },
        ],
        releaseProfiles: [
          {
            id: "natural",
            label: "Natural",
            gainRampSeconds: 0.42,
            releaseSampleGain: 0.2,
            samples: [
              {
                id: "release-c4",
                url: "./release.mp3",
                sha256: hash(releaseBytes),
                rootMidi: 60,
                minMidi: 0,
                maxMidi: 127,
                gain: 1,
              },
            ],
          },
        ],
      },
    ],
    events: [{ id: "n-1", beat: 1, durationBeats: 0.5, midi: 60, kind: "short" }],
  });
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifestSource));
  const files = new Map([
    ["https://runtime.test/assets/audio/test-piece/manifest.json", manifestBytes],
    ["https://runtime.test/assets/audio/test-piece/accompaniment.mp3", accompanimentBytes],
    ["https://runtime.test/assets/audio/test-piece/solo.mp3", sampleBytes],
    ["https://runtime.test/assets/audio/test-piece/release.mp3", releaseBytes],
  ]);
  const context = new FakeAudioContext();
  let fetchCount = 0;
  const engine = new WebAudioMusicEngine({
    contextFactory: () => context,
    cryptoImpl: webcrypto,
    fetchImpl: async (url) => {
      fetchCount += 1;
      const bytes = files.get(url);
      return {
        ok: Boolean(bytes),
        status: bytes ? 200 : 404,
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      };
    },
  });

  const previousLocation = globalThis.location;
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: new URL("https://runtime.test/index.html"),
  });

  try {
    await engine.activate();
    await engine.preparePackage({
      id: "test-piece",
      title: "Test Piece",
      manifest: "./assets/audio/test-piece/manifest.json",
      manifestSha256: hash(manifestBytes),
      defaultTempoId: "original-60",
      tempoOptions: [{ id: "original-60", label: "Original 60 BPM", tempoBpm: 60 }],
      defaultTimbreId: "test-timbre",
      timbreOptions: [{ id: "test-timbre", label: "Test timbre" }],
      defaultReleaseId: "natural",
      releaseOptions: [{ id: "natural", label: "Natural" }],
    }, { tempoId: "original-60", timbreId: "test-timbre", releaseId: "natural" });
    const fetchesAfterPrepare = fetchCount;
    const decodesAfterPrepare = context.decodeCount;

    engine.startAccompaniment(0.1);
    const voiceId = engine.noteOn(manifestSource.events[0], 7, 0.2);
    engine.noteOff(voiceId, 0.4);

    assert.equal(fetchCount, fetchesAfterPrepare);
    assert.equal(context.decodeCount, decodesAfterPrepare);
    assert.equal(fetchesAfterPrepare, 4);
    assert.equal(decodesAfterPrepare, 3);
    assert.equal(context.startedSources.filter((entry) => entry.type === "start").length, 3);

    engine.noteOn(manifestSource.events[0], 8, 2);
    engine.stopAll(0.5, "reset");
    const futureSource = context.startedSources.find((entry) => entry.type === "start" && entry.at === 2).source;
    assert.ok(
      context.startedSources.some(
        (entry) => entry.type === "stop" && entry.source === futureSource && entry.at < 2,
      ),
      "reset must cancel a future motif note before its scheduled attack",
    );
    assert.equal(fetchCount, fetchesAfterPrepare);
    assert.equal(context.decodeCount, decodesAfterPrepare);
  } finally {
    if (previousLocation === undefined) delete globalThis.location;
    else Object.defineProperty(globalThis, "location", { configurable: true, value: previousLocation });
  }
});

test("rev2 event timeline prepares every sample before play and stays offline on note-on", async () => {
  const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const packagePath = "assets/audio/r4d-music-mountain-king-rev2-slice-01";
  const catalog = JSON.parse(fs.readFileSync(path.join(runtimeRoot, "package-catalog.json"), "utf8"));
  const entry = catalog.packages.find((item) => item.id === "r4d-music-mountain-king-rev2-slice-01");
  const context = new FakeAudioContext();
  let fetchCount = 0;
  const engine = new WebAudioMusicEngine({
    contextFactory: () => context,
    cryptoImpl: webcrypto,
    fetchImpl: async (url) => {
      fetchCount += 1;
      const pathname = decodeURIComponent(new URL(url).pathname).replace(/^\//, "");
      const filename = path.join(runtimeRoot, ...pathname.split("/"));
      const bytes = fs.existsSync(filename) ? fs.readFileSync(filename) : null;
      return {
        ok: Boolean(bytes),
        status: bytes ? 200 : 404,
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      };
    },
  });
  const previousLocation = globalThis.location;
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: new URL("https://runtime.test/index.html"),
  });

  try {
    await engine.activate();
    const manifest = await engine.preparePackage(entry, {
      tempoId: "manual-event-timeline",
      manualBpm: 96,
      timbreId: "vsco2ce-solo-violin",
      releaseId: "natural",
    });
    const fetchesAfterPrepare = fetchCount;
    const decodesAfterPrepare = context.decodeCount;
    const firstNote = manifest.authoredActions[0].notes[0];

    engine.startAccompaniment(1);
    engine.noteOn(
      {
        id: "mk-action-01-note-01",
        actionId: "mk-action-01",
        midi: firstNote.midi,
        articulation: firstNote.articulation,
        velocity: firstNote.velocity,
        durationSeconds: firstNote.durationBeats * 60 / 96,
      },
      9,
      1.2,
    );

    assert.equal(fetchesAfterPrepare, 40);
    assert.equal(decodesAfterPrepare, 36);
    assert.equal(fetchCount, fetchesAfterPrepare);
    assert.equal(context.decodeCount, decodesAfterPrepare);
    assert.equal(context.startedSources.filter((item) => item.type === "start").length, 185);
    assert.equal(engine.preparedOptions.tempo.tempoBpm, 96);
    assert.equal(manifest.authoredActions.length, 24);
    assert.equal(manifest.authoredActions.flatMap((action) => action.notes).length, 76);
    assert.ok(manifest.id.startsWith("r4d-music-mountain-king-rev2"));
    assert.ok(fs.existsSync(path.join(runtimeRoot, packagePath, "manifest.json")));
    engine.stopAll(1.3, "reset");
  } finally {
    if (previousLocation === undefined) delete globalThis.location;
    else Object.defineProperty(globalThis, "location", { configurable: true, value: previousLocation });
  }
});

function hash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

class FakeAudioContext {
  constructor() {
    this.state = "suspended";
    this.currentTime = 0;
    this.destination = {};
    this.decodeCount = 0;
    this.startedSources = [];
    this.listeners = new Map();
  }

  addEventListener(name, listener) {
    this.listeners.set(name, listener);
  }

  async resume() {
    this.state = "running";
    this.listeners.get("statechange")?.();
  }

  async suspend() {
    this.state = "suspended";
    this.listeners.get("statechange")?.();
  }

  async decodeAudioData() {
    this.decodeCount += 1;
    return { duration: 1 };
  }

  createBufferSource() {
    const context = this;
    return {
      buffer: null,
      loop: false,
      loopStart: 0,
      loopEnd: 0,
      playbackRate: { value: 1 },
      connect(node) {
        return node;
      },
      start(at) {
        context.startedSources.push({ type: "start", at, source: this });
      },
      stop(at) {
        context.startedSources.push({ type: "stop", at, source: this });
      },
      onended: null,
    };
  }

  createGain() {
    return {
      gain: {
        value: 1,
        cancelScheduledValues() {},
        setValueAtTime(value) {
          this.value = value;
        },
        exponentialRampToValueAtTime(value) {
          this.value = value;
        },
        linearRampToValueAtTime(value) {
          this.value = value;
        },
      },
      connect(node) {
        return node;
      },
    };
  }

  createDelay() {
    return {
      delayTime: { value: 0 },
      connect(node) {
        return node;
      },
    };
  }

  createBiquadFilter() {
    return {
      type: "lowpass",
      frequency: { value: 0 },
      Q: { value: 0 },
      connect(node) {
        return node;
      },
    };
  }

  createStereoPanner() {
    return {
      pan: { value: 0 },
      connect(node) {
        return node;
      },
    };
  }
}
