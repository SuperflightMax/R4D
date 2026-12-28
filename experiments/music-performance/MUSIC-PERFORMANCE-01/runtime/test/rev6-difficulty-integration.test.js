import assert from "node:assert/strict";
import test from "node:test";

import { createLegacyDifficultyState } from "../src/core/difficulty.js";
import {
  buildRev6PerformancePlan,
  createRev6DifficultyCalibration,
  listRev6AttemptBaseAssetIds,
  listRev6RuntimeAssets,
  resolveRev6Difficulty,
  Rev6DifficultyConflictError,
} from "../src/core/rev6-difficulty-package.js";

test("real-handoff adapter gives ten additive attack levels, independent finger layouts and exact authored tempo scales", () => {
  const manifest = levelFixture();
  const entry = catalogEntry();
  const calibration = createRev6DifficultyCalibration(manifest, entry);
  assert.deepEqual(calibration.frequencyLevels.map((level) => level.momentIds.length), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(calibration.tempoLevels.map((level) => level.authoredTempoScale), [.6, .65, .7, .75, .8, .85, .9, .95, 1, 1.05]);
  const fixedFrequency = calibration.fingerWorkLevels.map((level) => level.layouts[4].moments);
  assert.ok(fixedFrequency.every((moments) => moments.map((moment) => moment.momentId).join() === fixedFrequency[0].map((moment) => moment.momentId).join()));
  for (let index = 1; index < fixedFrequency.length; index += 1) {
    assert.notDeepEqual(fixedFrequency[index], fixedFrequency[index - 1]);
  }
});

test("linked 1 through 10 builds deterministic real plans and uses first authored attack, not coarse window start", () => {
  const manifest = levelFixture();
  const entry = catalogEntry();
  for (let level = 1; level <= 10; level += 1) {
    const state = calibratedState(manifest.calibrationId, level, true);
    const left = buildRev6PerformancePlan({
      levelManifest: manifest,
      runtimeManifest: runtimeManifest(),
      catalogEntry: entry,
      difficultyState: state,
    });
    const right = buildRev6PerformancePlan({
      levelManifest: manifest,
      runtimeManifest: runtimeManifest(),
      catalogEntry: entry,
      difficultyState: state,
    });
    assert.deepEqual(left.plan, right.plan);
    assert.equal(left.facts.momentCount, level);
    assert.equal(left.plan.actions[0].beat, manifest.moments[0].firstAttackBeat);
    assert.equal(left.plan.actions[0].rev6.expectedAttackSeconds, manifest.moments[0].firstAttackSeconds);
  }
  const hardest = buildRev6PerformancePlan({
    levelManifest: manifest,
    runtimeManifest: runtimeManifest(),
    catalogEntry: entry,
    difficultyState: calibratedState(manifest.calibrationId, 10, true),
  });
  assert.equal(hardest.facts.pairCount, 1);
  const pair = hardest.plan.actions.filter((action) => action.rev6.momentId === "moment-10");
  assert.deepEqual(pair.map((action) => action.hand), ["left", "right"]);
  assert.notEqual(pair[0].notes[0].assetId, pair[1].notes[0].assetId);
  assert.deepEqual(pair[0].rev6.sourceAttackIds, ["attack-10-left"]);
  assert.deepEqual(pair[1].rev6.sourceAttackIds, ["attack-10-right"]);
});

test("unavailable independent pair split reports nearest values without mutating the draft", () => {
  const manifest = levelFixture();
  const original = calibratedState(manifest.calibrationId, 1, false, { fingerWork: 10, tempo: 4 });
  const snapshot = structuredClone(original);
  assert.throws(
    () => resolveRev6Difficulty(manifest, catalogEntry(), original),
    (error) => {
      assert.ok(error instanceof Rev6DifficultyConflictError);
      assert.deepEqual(error.values, { frequency: 1, fingerWork: 10, tempo: 4 });
      assert.deepEqual(error.proposal, { frequency: 10, fingerWork: 10, tempo: 4 });
      assert.match(error.message, /раздельных музыкальных пар/);
      return true;
    },
  );
  assert.deepEqual(original, snapshot);
});

test("asset allowlist contains only exact new WAV identities; reused public phrases are not duplicated", () => {
  const manifest = levelFixture();
  manifest.moments[0].audioMode = "reuse-public-v009-phrase";
  manifest.moments[0].audio = { mode: "reuse-public-v009-phrase", path: "assets/audio/x/motif.mp3", sha256: "1".repeat(64), bytes: 10, mime: "audio/mpeg" };
  const assets = listRev6RuntimeAssets(manifest);
  assert.equal(assets.length, 11);
  assert.ok(assets.every((asset) => asset.relativePath.endsWith(".wav")));
  assert.ok(assets.every((asset) => /^rev6:/.test(asset.id)));
});

test("selected attempt closure contains only its played phrases plus backing and aligned previews", () => {
  const manifest = levelFixture();
  manifest.moments[0].audioMode = "reuse-public-v009-phrase";
  manifest.moments[1].audioMode = "reuse-public-v009-phrase";
  const runtime = runtimeManifest();
  runtime.runtimeFiles = [
    ...runtime.authoredActions.map((action) => ({ id: action.notes[0].assetId, kind: "audio" })),
    { id: "reference", kind: "audio" },
    { id: "player-role-reference", kind: "audio" },
    { id: "backing", kind: "audio" },
    { id: "unused", kind: "audio" },
  ];
  runtime.backingEvents = [{ assetId: "backing" }];
  runtime.preview = { referenceAssetId: "reference" };
  const built = buildRev6PerformancePlan({
    levelManifest: manifest,
    runtimeManifest: runtime,
    catalogEntry: catalogEntry(),
    difficultyState: calibratedState(manifest.calibrationId, 5, true),
  });
  assert.deepEqual(listRev6AttemptBaseAssetIds(runtime, built.plan), [
    "backing",
    "motif:group-1",
    "motif:group-2",
    "motif:group-3",
    "motif:group-4",
    "motif:group-5",
    "player-role-reference",
    "reference",
  ]);
  assert.ok(!listRev6AttemptBaseAssetIds(runtime, built.plan).includes("unused"));
  assert.equal(built.runtimeAssets.length, 0);
});

function calibratedState(calibrationId, level, linked, overrides = {}) {
  const base = createLegacyDifficultyState();
  const values = linked
    ? { frequency: level, fingerWork: level, tempo: level }
    : { frequency: level, fingerWork: level, tempo: level, ...overrides };
  return {
    ...base,
    values,
    linked,
    lastUserChanged: "tempo",
    manualProfile: { frequency: false, fingerWork: false, tempo: false },
    manualTuning: false,
    calibrationId,
  };
}

function catalogEntry() {
  return {
    id: "r4d-music-shchedryk-industrial-rev5-01",
    manifestSha256: "a".repeat(64),
    manualTempo: { defaultBpm: 100 },
  };
}

function runtimeManifest() {
  return {
    runtimeMode: "astra-public-full",
    authoredActions: Array.from({ length: 10 }, (_, index) => ({
      id: `group-${index + 1}`,
      expectedBeat: index + 1,
      lane: index % 2 ? 3 : 1,
      hand: index % 2 ? "right" : "left",
      type: "motif",
      notes: [{
        id: `clip-${index + 1}`,
        assetId: `motif:group-${index + 1}`,
        offsetBeats: 0,
        durationBeats: 1,
        velocity: .7,
        phraseClip: true,
        clipLeadingSeconds: .25,
        internalEvents: [{ midi: 60 + index }],
      }],
    })),
  };
}

function levelFixture() {
  const moments = Array.from({ length: 10 }, (_, index) => {
    const number = index + 1;
    const events = number === 10
      ? [
        { id: "attack-10-left", beat: 12, attackSeconds: 6, offsetSeconds: 0, durationSeconds: .4, midi: 60, velocity: 90 },
        { id: "attack-10-right", beat: 12, attackSeconds: 6, offsetSeconds: 0, durationSeconds: .5, midi: 67, velocity: 90 },
      ]
      : [{ id: `attack-${number}`, beat: number, attackSeconds: number / 2, offsetSeconds: 0, durationSeconds: .4, midi: 60 + index, velocity: 90 }];
    return {
      id: `moment-${number}`,
      sourceGroupId: `group-${number}`,
      firstAttackBeat: number === 10 ? 12 : number,
      firstAttackSeconds: number === 10 ? 6 : number / 2,
      lastAttackSeconds: number === 10 ? 6 : number / 2,
      lastReleaseSeconds: number === 10 ? 6.5 : number / 2 + .4,
      rawAttackCount: events.length,
      eventCount: events.length,
      events,
      audioMode: "new-subdivision-from-exact-player-role",
      audio: audio(`moment-${number}`),
      measuredAssetOnsetMilliseconds: 0,
      holdEligibility: number === 6 ? "candidate" : "ordinary-tap",
    };
  });
  const sourceGroups = moments.map((moment, index) => ({
    id: `group-${index + 1}`,
    startBeat: index === 9 ? 10 : moment.firstAttackBeat,
    windowStartSeconds: index === 9 ? 5 : moment.firstAttackSeconds,
    firstAttackSeconds: moment.firstAttackSeconds,
    firstAttackOffsetFromWindowMilliseconds: index === 9 ? 1000 : 0,
    coarsePublicAudio: { id: `motif:group-${index + 1}`, path: `assets/audio/x/group-${index + 1}.mp3`, sha256: "f".repeat(64), bytes: 20 },
    momentIds: [moment.id],
  }));
  const pair = {
    id: "pair-10",
    momentId: "moment-10",
    attackSeconds: 6,
    left: { eventIds: ["attack-10-left"], audio: audio("pair-left") },
    right: { eventIds: ["attack-10-right"], audio: audio("pair-right") },
    sumResidualPeak: 0,
    missingSideBehavior: "silent",
  };
  return {
    schema: "r4d.music-performance.rev6-difficulty-level.v1",
    calibrationId: "rev6-shchedryk-fixture-v003",
    sourcePackageId: "astra-shchedryk-industrial-full-v001",
    publicRuntimePackageId: "r4d-music-shchedryk-industrial-rev5-01",
    title: "Fixture",
    sourcePackageSha256: "a".repeat(64),
    tempoMap: { referenceBpm: 100, durationBeats: 20, segments: [{ startBeat: 0, bpm: 100 }], pauses: [] },
    tempoLevels: Array.from({ length: 10 }, (_, index) => ({ level: index + 1, authorTempoPercent: 60 + index * 5 })),
    sourceGroups,
    moments,
    pairCandidates: [pair],
    frequencyLevels: Array.from({ length: 10 }, (_, index) => ({
      level: index + 1,
      actionMomentCount: index + 1,
      splitSourceGroupCount: 0,
      actionPlan: sourceGroups.slice(0, index + 1).map((group) => ({ sourceGroupId: group.id, actionIds: [group.id] })),
    })),
    coordinationLevels: Array.from({ length: 10 }, (_, index) => ({
      level: index + 1,
      sameHandRunLimit: Math.min(3, index + 1),
      laneTransferIntensity: index / 9,
      enabledPairCandidateIds: index === 9 ? [pair.id] : [],
      pairCandidateCount: index === 9 ? 1 : 0,
      pairFallback: "authored repeats/transfers",
    })),
    validation: {},
    limitations: [],
  };
}

function audio(id) {
  return {
    relativePath: `levels/fixture/${id}.wav`,
    bytes: 100,
    sha256: id.padEnd(64, "0").slice(0, 64).replace(/[^a-f0-9]/g, "a"),
    sampleRate: 44100,
    channels: 2,
    frames: 44100,
    durationSeconds: 1,
    format: "WAV",
    subtype: "PCM_24",
  };
}
