import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { WebAudioMusicEngine } from "../src/audio/web-audio-engine.js";
import { makePackage } from "./fixtures.js";
import {
  buildPrivateAstraFullCatalogEntry,
  buildPrivateAstraFullManifest,
  buildPrivateShchedrykCatalogEntry,
  buildPrivateShchedrykManifest,
  PRIVATE_SHCHEDRYK_SCORE_SHA256,
} from "../src/core/private-astra-overlay.js";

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

test("all rev2 pieces prepare both timbres and releases before play and stay offline on note-on", async () => {
  const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const catalog = JSON.parse(fs.readFileSync(path.join(runtimeRoot, "package-catalog.json"), "utf8"));
  const previousLocation = globalThis.location;
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: new URL("https://runtime.test/index.html"),
  });

  try {
    const releaseSeconds = { articulated: 0.16, natural: 0.42 };
    for (const entry of catalog.packages) {
      const manifestSource = JSON.parse(fs.readFileSync(path.join(runtimeRoot, entry.manifest.replace(/^\.\//, "")), "utf8"));
      const audioFiles = manifestSource.runtimeFiles.filter((item) => item.kind === "audio").length;
      const accompaniment = JSON.parse(fs.readFileSync(
        path.join(runtimeRoot, "assets/audio", entry.id, manifestSource.data.accompaniment.url.replace(/^\.\//, "")),
        "utf8",
      ));
      const accompanimentEvents = Object.values(accompaniment.tracks).flat().length;

      for (const timbreId of entry.timbreOptions.map((item) => item.id)) {
        for (const releaseId of entry.releaseOptions.map((item) => item.id)) {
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

          await engine.activate();
          const manifest = await engine.preparePackage(entry, {
            tempoId: "manual-event-timeline",
            manualBpm: entry.manualTempo.defaultBpm,
            timbreId,
            releaseId,
          });
          const fetchesAfterPrepare = fetchCount;
          const decodesAfterPrepare = context.decodeCount;
          const hold = manifest.authoredActions.find((action) => action.type === "hold");
          const note = hold.notes[0];

          engine.startAccompaniment(1);
          assert.equal(
            context.startedSources.filter((item) => item.type === "start").length,
            accompanimentEvents,
            `${entry.id}: hands-off accompaniment must contain no solo source`,
          );
          const voiceId = engine.noteOn({
            id: `${hold.id}-note-01`,
            actionId: hold.id,
            midi: note.midi,
            articulation: note.articulation,
            velocity: note.velocity,
            durationSeconds: note.durationBeats * 60 / entry.manualTempo.defaultBpm,
          }, 9, 1.2);
          engine.noteOff(voiceId, 1.4);

          assert.equal(fetchesAfterPrepare, 1 + Object.keys(manifestSource.data).length + audioFiles, entry.id);
          assert.equal(decodesAfterPrepare, audioFiles, entry.id);
          assert.equal(fetchCount, fetchesAfterPrepare, `${entry.id}: note-on fetched a resource`);
          assert.equal(context.decodeCount, decodesAfterPrepare, `${entry.id}: note-on decoded a resource`);
          assert.equal(
            context.startedSources.filter((item) => item.type === "start").length,
            accompanimentEvents + 1 + (timbreId === "vcsl-hohner-special20-c-rev2" ? 1 : 0),
            `${entry.id}:${timbreId}:${releaseId}`,
          );
          assert.equal(engine.preparedOptions.tempo.tempoBpm, entry.manualTempo.defaultBpm, entry.id);
          assert.equal(engine.preparedOptions.timbre.id, timbreId, entry.id);
          assert.equal(engine.preparedOptions.release.id, releaseId, entry.id);
          assert.equal(engine.preparedOptions.release.gainRampSeconds, releaseSeconds[releaseId], entry.id);
          assert.equal(
            engine.preparedOptions.release.sampleRole,
            timbreId === "vcsl-hohner-special20-c-rev2" ? `harmonicaRelease${releaseId === "natural" ? "Natural" : "Articulated"}` : null,
            entry.id,
          );
          engine.stopAll(1.5, "reset");
        }
      }
    }
  } finally {
    if (previousLocation === undefined) delete globalThis.location;
    else Object.defineProperty(globalThis, "location", { configurable: true, value: previousLocation });
  }
});

test("private Shchedryk prepares every exact WAV before input and resumes a phrase without replaying its attack", async () => {
  const audioBytes = new Map();
  const output = (id, name) => {
    const bytes = new TextEncoder().encode(`private-audio:${id}`);
    audioBytes.set(id, bytes);
    return { path: `K:\\private\\${name}.wav`, bytes: bytes.byteLength, sha256: hash(bytes), durationSeconds: 4 };
  };
  const starts = [16, 20, 64, 68, 72, 76, 84, 88, 92, 96];
  const riskGate = {
    packageId: "music-rev5-astra-shchedryk-industrial-risk-v001",
    source: { scoreSha256: PRIVATE_SHCHEDRYK_SCORE_SHA256 },
    riskWindow: { startSeconds: 7.5, endSeconds: 55.75 },
    outputs: {
      fullReference: output("reference", "reference"),
      playerRole: output("player-role-reference", "player"),
      backing: output("backing", "backing"),
    },
    motifGroups: starts.map((startBeat, index) => {
      const id = `shchedryk-role-${String(index + 1).padStart(2, "0")}`;
      return {
        id,
        startBeat,
        endBeat: startBeat + 4,
        clipLeadingSecondsBeforeFirstAttack: 0.025,
        events: [{ track: "Steel", relativeAttackSeconds: 0, durationSeconds: 0.5, midi: 65, velocity: 100 }],
        audio: output(`motif:${id}`, `motif-${index + 1}`),
      };
    }),
  };
  const manifestSource = buildPrivateShchedrykManifest({
    riskGate,
    score: { score: { tempos: [[0, 108], [32, 112], [64, 105], [78, 96], [80, 106], [96, 114]] } },
  });
  const manifestBytes = new TextEncoder().encode(`${JSON.stringify(manifestSource, null, 2)}\n`);
  const entry = buildPrivateShchedrykCatalogEntry(hash(manifestBytes), manifestSource);
  const files = new Map([["https://runtime.test/__private-astra__/manifest.json", manifestBytes]]);
  for (const file of manifestSource.runtimeFiles) {
    files.set(`https://runtime.test/__private-astra__/${file.path}`, audioBytes.get(file.id));
  }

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
  Object.defineProperty(globalThis, "location", { configurable: true, value: new URL("https://runtime.test/index.html?privateAstraOverlay=1") });
  try {
    await engine.activate();
    const manifest = await engine.preparePackage(entry, {
      tempoId: entry.defaultTempoId,
      manualBpm: entry.manualTempo.defaultBpm,
      timbreId: entry.defaultTimbreId,
      releaseId: entry.defaultReleaseId,
    });
    const fetchesAfterPrepare = fetchCount;
    const decodesAfterPrepare = context.decodeCount;
    assert.equal(fetchesAfterPrepare, 14);
    assert.equal(decodesAfterPrepare, 13);
    assert.equal(manifest.runtimeMode, "astra-private-risk");

    engine.startAccompaniment(0.1);
    const motif = manifest.authoredActions[0];
    const motifNote = motif.notes[0];
    engine.noteOn({
      id: motifNote.id,
      actionId: motif.id,
      kind: "short",
      assetId: motifNote.assetId,
      clipLeadingSeconds: motifNote.clipLeadingSeconds,
      velocity: motifNote.velocity,
    }, 7, 0.2);
    engine.stopAll(0.4, "intentional-control");
    assert.equal(engine.resumeInterruptedPhrases(0.5), 1);
    const resumed = context.startedSources.filter((entry) => entry.type === "start").at(-1);
    assert.equal(Number(resumed.offset.toFixed(3)), 0.225);
    engine.stopAll(0.55, "reset");

    const hold = manifest.authoredActions.find((action) => action.type === "hold");
    const holdNote = hold.notes[0];
    const holdVoice = engine.noteOn({
      id: holdNote.id,
      actionId: hold.id,
      kind: "hold",
      assetId: holdNote.assetId,
      clipLeadingSeconds: holdNote.clipLeadingSeconds,
      velocity: holdNote.velocity,
    }, 8, 0.6);
    engine.noteOff(holdVoice, 0.8, "pointerup");
    engine.stopAll(0.9, "intentional-control");
    assert.equal(engine.resumeInterruptedPhrases(1), 0);

    const preview = engine.preview("together", { when: 1.1 });
    assert.equal(preview.scheduledSources, 2);
    engine.stopPreview(1.2);
    assert.equal(fetchCount, fetchesAfterPrepare);
    assert.equal(context.decodeCount, decodesAfterPrepare);
  } finally {
    if (previousLocation === undefined) delete globalThis.location;
    else Object.defineProperty(globalThis, "location", { configurable: true, value: previousLocation });
  }
});

test("full Astra reuses decoded buffers for pitch-preserving BPM and keeps tap playback at rate one", async () => {
  const audioBytes = new Map();
  const output = (id, relativePath) => {
    const bytes = new TextEncoder().encode(`full-astra:${id}`);
    audioBytes.set(id, bytes);
    return { relativePath, bytes: bytes.byteLength, sha256: hash(bytes), durationSeconds: 5 };
  };
  const groups = [
    {
      id: "phrase-001", startBeat: 0, endBeat: 2, assetLeadingSecondsBeforeFirstAttack: 0.005, eventCount: 2,
      events: [
        { track: "Xylophone", relativeAttackSeconds: 0, durationSeconds: 0.4, midi: 72, velocity: 100 },
        { track: "Xylophone", relativeAttackSeconds: 0.5, durationSeconds: 0.3, midi: 74, velocity: 95 },
      ],
      audio: output("motif:phrase-001", "player-motifs/phrase-001.wav"),
    },
    {
      id: "phrase-002", startBeat: 2, endBeat: 4, assetLeadingSecondsBeforeFirstAttack: 0.005, eventCount: 1,
      events: [{ track: "Xylophone", relativeAttackSeconds: 0, durationSeconds: 0.9, midi: 76, velocity: 105 }],
      audio: output("motif:phrase-002", "player-motifs/phrase-002.wav"),
    },
  ];
  const manifestSource = buildPrivateAstraFullManifest({
    packageManifestSha256: "a".repeat(64),
    packageData: {
      packageId: "astra-dog-polka-full-v001",
      title: "Flohwalzer — Circus Escape Polka",
      privatePackage: true,
      runtimeIntegrated: false,
      publicationRights: "BLOCKED_PENDING_WRITTEN_PERMISSION",
      source: { durationSeconds: 5, scoreSha256: "6".repeat(64) },
      browserDelivery: { outputs: {
        fullReference: output("reference", "full-reference.wav"),
        playerRole: output("player-role-reference", "player-role.wav"),
        backing: output("backing", "backing.wav"),
      } },
      tempoMap: [{ beat: 0, bpm: 120, sourceSeconds: 0.12 }, { beat: 4, bpm: 132, sourceSeconds: 2.12 }],
      role: { eventCount: 3 },
      tapRelativeGroups: { count: 2, groups },
      anchors: [{ id: "xylophone-12s" }],
    },
  });
  const manifestBytes = new TextEncoder().encode(`${JSON.stringify(manifestSource, null, 2)}\n`);
  const entry = buildPrivateAstraFullCatalogEntry(hash(manifestBytes), manifestSource);
  const files = new Map([[`https://runtime.test/__private-astra__/manifests/${manifestSource.packageId}.json`, manifestBytes]]);
  for (const file of manifestSource.runtimeFiles) files.set(`https://runtime.test/__private-astra__/${file.path}`, audioBytes.get(file.id));

  const context = new FakeAudioContext();
  let fetchCount = 0;
  const engine = new WebAudioMusicEngine({
    contextFactory: () => context,
    cryptoImpl: webcrypto,
    fetchImpl: async (url) => {
      fetchCount += 1;
      const bytes = files.get(url);
      return { ok: Boolean(bytes), status: bytes ? 200 : 404, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
    },
  });
  const previousLocation = globalThis.location;
  Object.defineProperty(globalThis, "location", { configurable: true, value: new URL("https://runtime.test/index.html?privateAstraOverlay=1") });
  try {
    await engine.activate();
    const manifest = await engine.preparePackage(entry, {
      tempoId: entry.defaultTempoId,
      manualBpm: entry.manualTempo.defaultBpm,
      timbreId: entry.defaultTimbreId,
      releaseId: entry.defaultReleaseId,
    });
    const fetchesAfterPrepare = fetchCount;
    const decodesAfterPrepare = context.decodeCount;
    assert.equal(manifest.runtimeMode, "astra-private-full");
    await engine.prepareTempo(entry.manualTempo.minBpm);
    assert.equal(fetchCount, fetchesAfterPrepare);
    assert.equal(context.decodeCount, decodesAfterPrepare);
    assert.equal(engine.preparedOptions.tempo.tempoBpm, entry.manualTempo.minBpm);

    engine.updatePerformanceOptions({
      bpm: entry.manualTempo.minBpm,
      timbreId: entry.defaultTimbreId,
      releaseId: entry.defaultReleaseId,
    });
    engine.startAccompaniment(0.1);
    const phrase = manifest.authoredActions[0];
    const note = phrase.notes[0];
    engine.noteOn({
      id: note.id,
      actionId: phrase.id,
      kind: "short",
      assetId: note.assetId,
      clipLeadingSeconds: note.clipLeadingSeconds,
      velocity: note.velocity,
    }, 9, 0.2);
    const starts = context.startedSources.filter((item) => item.type === "start").slice(-2);
    assert.ok(starts.every((item) => item.source.playbackRate.value === 1));
    assert.ok(starts.every((item) => item.source.buffer.duration > 1));

    const previewStartCount = context.startedSources.filter((item) => item.type === "start").length;
    assert.equal(engine.preview("reference", { when: 1.1 }).scheduledSources, 1);
    assert.equal(engine.preview("solo", { when: 1.2 }).scheduledSources, 1);
    assert.equal(engine.preview("accompaniment", { when: 1.3 }).scheduledSources, 1);
    assert.equal(engine.preview("together", { when: 1.4 }).scheduledSources, 2);
    const previewStarts = context.startedSources.filter((item) => item.type === "start").slice(previewStartCount);
    assert.equal(previewStarts.length, 5);
    assert.ok(previewStarts.every((item) => item.source.playbackRate.value === 1));
    assert.equal(previewStarts.at(-2).offset, previewStarts.at(-1).offset);
    assert.equal(previewStarts.at(-2).duration, previewStarts.at(-1).duration);
    assert.equal(fetchCount, fetchesAfterPrepare);
    assert.equal(context.decodeCount, decodesAfterPrepare);
  } finally {
    if (previousLocation === undefined) delete globalThis.location;
    else Object.defineProperty(globalThis, "location", { configurable: true, value: previousLocation });
  }
});

test("public Astra resolves allowlisted MP3 from the static payload root and performs no tap-path fetch or decode", async () => {
  const audioBytes = new Map();
  const output = (id, relativePath) => {
    const bytes = new TextEncoder().encode(`public-astra:${id}`);
    audioBytes.set(id, bytes);
    return { relativePath, bytes: bytes.byteLength, sha256: hash(bytes), durationSeconds: 5 };
  };
  const groups = [{
    id: "phrase-001", startBeat: 0, endBeat: 2, assetLeadingSecondsBeforeFirstAttack: 0, eventCount: 1,
    events: [{ track: "Player", relativeAttackSeconds: 0, durationSeconds: 0.4, midi: 72, velocity: 100 }],
    audio: output("motif:phrase-001", "player-motifs/phrase-001.wav"),
  }];
  const privateManifest = buildPrivateAstraFullManifest({
    packageManifestSha256: "b".repeat(64),
    packageData: {
      packageId: "astra-dog-polka-full-v001",
      title: "Flohwalzer — Circus Escape Polka",
      privatePackage: true,
      runtimeIntegrated: false,
      publicationRights: "BLOCKED_PENDING_WRITTEN_PERMISSION",
      source: { durationSeconds: 5, scoreSha256: "6".repeat(64) },
      browserDelivery: { outputs: {
        fullReference: output("reference", "full-reference.wav"),
        playerRole: output("player-role-reference", "player-role.wav"),
        backing: output("backing", "backing.wav"),
      } },
      tempoMap: [{ beat: 0, bpm: 120, sourceSeconds: 0 }],
      role: { eventCount: 1 },
      tapRelativeGroups: { count: 1, groups },
      anchors: [{ id: "public-anchor" }],
    },
  });
  const unusedBytes = new TextEncoder().encode("public-astra:unused-phrase");
  audioBytes.set("unused-phrase", unusedBytes);
  const manifestSource = {
    ...privateManifest,
    runtimeFiles: [
      ...privateManifest.runtimeFiles.map((file) => ({ ...file, path: file.path.replace(/\.wav$/, ".mp3") })),
      {
        id: "unused-phrase",
        kind: "audio",
        path: `${privateManifest.runtimeFiles[0].path.split("/").slice(0, 3).join("/")}/unused-phrase.mp3`,
        sha256: hash(unusedBytes),
        bytes: unusedBytes.byteLength,
      },
    ],
    soundProvenance: { ...privateManifest.soundProvenance, privateLocalOverlay: false },
    handoff: {
      kind: "public-derivative",
      collectionId: "r4d-music-astra-v009-audio-01",
      rightsScope: "open-review-exact-six-astra-masters-and-runtime-derivatives-only",
      allowlistSha256: "1".repeat(64),
      catalogSha256: "2".repeat(64),
      validationSha256: "3".repeat(64),
      publicPackageManifestSha256: "4".repeat(64),
      durationSeconds: privateManifest.handoff.durationSeconds,
      sourceLeadSeconds: privateManifest.handoff.sourceLeadSeconds,
      phraseCount: privateManifest.handoff.phraseCount,
      roleEventCount: privateManifest.handoff.roleEventCount,
      anchors: privateManifest.handoff.anchors,
    },
  };
  const manifestBytes = new TextEncoder().encode(`${JSON.stringify(manifestSource, null, 2)}\n`);
  const privateEntry = buildPrivateAstraFullCatalogEntry(hash(manifestBytes), manifestSource);
  const entry = {
    ...privateEntry,
    title: manifestSource.title,
    manifest: `./assets/audio/astra-rev5/manifests/${manifestSource.packageId}.json`,
  };
  const files = new Map([[`https://runtime.test/assets/audio/astra-rev5/manifests/${manifestSource.packageId}.json`, manifestBytes]]);
  for (const file of manifestSource.runtimeFiles) files.set(`https://runtime.test/${file.path}`, audioBytes.get(file.id));
  const difficultyBytes = new TextEncoder().encode("rev6-difficulty-pcm-fixture");
  files.set("https://runtime.test/assets/audio/rev6-difficulty/levels/fixture/moment-01.wav", difficultyBytes);

  const context = new FakeAudioContext();
  let fetchCount = 0;
  const engine = new WebAudioMusicEngine({
    contextFactory: () => context,
    cryptoImpl: webcrypto,
    fetchImpl: async (url) => {
      fetchCount += 1;
      const bytes = files.get(url);
      return { ok: Boolean(bytes), status: bytes ? 200 : 404, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
    },
  });
  const previousLocation = globalThis.location;
  Object.defineProperty(globalThis, "location", { configurable: true, value: new URL("https://runtime.test/index.html") });
  try {
    await engine.activate();
    const progress = [];
    const manifest = await engine.preparePackage(entry, {
      tempoId: entry.defaultTempoId,
      manualBpm: entry.manualTempo.defaultBpm,
      timbreId: entry.defaultTimbreId,
      releaseId: entry.defaultReleaseId,
    }, {
      closureKey: "fixture-attempt",
      onProgress: (snapshot) => progress.push(snapshot),
      resolveAstraClosure: () => ({
        baseAssetIds: ["reference", "player-role-reference", "backing", "motif:phrase-001"],
        additionalAssets: [],
        manualBpm: entry.manualTempo.defaultBpm,
      }),
    });
    assert.equal(manifest.runtimeMode, "astra-public-full");
    assert.equal(fetchCount, 5, "manifest plus four selected-attempt assets");
    assert.equal(context.decodeCount, 4);
    assert.equal(progress.at(-1).loaded, 4);
    assert.equal(progress.at(-1).total, 4);
    await engine.prepareDifficultyAssets({
      calibrationId: "fixture-calibration-v003",
      assetBaseUrl: "https://runtime.test/assets/audio/rev6-difficulty/collection.json",
      manualBpm: entry.manualTempo.defaultBpm,
      assets: [{
        id: "rev6:moment-01",
        relativePath: "levels/fixture/moment-01.wav",
        sha256: hash(difficultyBytes),
        bytes: difficultyBytes.byteLength,
        mime: "audio/wav",
      }],
    });
    assert.doesNotThrow(() => engine.updatePerformanceOptions({
      bpm: engine.preparedOptions.tempo.tempoBpm + 1e-8,
      timbreId: entry.defaultTimbreId,
      releaseId: entry.defaultReleaseId,
    }));
    const fetchesAfterPrepare = fetchCount;
    const decodesAfterPrepare = context.decodeCount;
    engine.startAccompaniment(0.1);
    const action = manifest.authoredActions[0];
    const note = action.notes[0];
    engine.noteOn({
      id: note.id,
      actionId: action.id,
      kind: "short",
      assetId: note.assetId,
      clipLeadingSeconds: note.clipLeadingSeconds,
      velocity: note.velocity,
    }, 14, 0.2);
    engine.noteOn({
      id: "rev6-note",
      actionId: "rev6-action",
      kind: "short",
      assetId: "rev6:moment-01",
      clipLeadingSeconds: 0,
      velocity: .7,
    }, 15, 0.3);
    assert.equal(fetchCount, fetchesAfterPrepare);
    assert.equal(context.decodeCount, decodesAfterPrepare);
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
    const buffer = this.createBuffer(2, 8_000, 8_000);
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let index = 0; index < data.length; index += 1) data[index] = Math.sin((2 * Math.PI * 440 * index) / buffer.sampleRate) * 0.2;
    }
    return buffer;
  }

  createBuffer(numberOfChannels, length, sampleRate) {
    const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
    return {
      numberOfChannels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData(index) { return channels[index]; },
      copyToChannel(source, index) { channels[index].set(source); },
    };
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
      start(at, offset = 0, duration = undefined) {
        context.startedSources.push({ type: "start", at, offset, duration, source: this });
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
