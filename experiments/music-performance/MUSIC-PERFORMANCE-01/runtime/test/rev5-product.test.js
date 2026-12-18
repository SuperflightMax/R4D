import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import {
  adaptShchedrykRuntimeHandoff,
  ASTRA_PHRASE_CONTRACT,
  ASTRA_RUNTIME_PACKAGE_SCHEMA,
  buildTriggeredPhraseSchedule,
  validateAstraRuntimePackage,
} from "../src/core/astra-package.js";
import {
  AUTHORED_TEMPO_MAP_SCHEMA,
  AuthoredTempoMap,
  AuthoredTempoTransport,
} from "../src/core/authored-tempo-map.js";
import {
  REV5_ASTRA_PACKAGE_IDS,
  REV5_CONTROL_PACKAGE_IDS,
  REV5_DEFAULT_PACKAGE_ID,
  REV5_LEVELS,
  resolveRev5InitialPackageId,
  validateRev5LevelRegistry,
} from "../src/core/rev5-levels.js";
import { defaultPackageSettings, RuntimeSettingsStore } from "../src/core/settings-store.js";
import {
  buildPrivateAstraFullCatalogEntry,
  buildPrivateAstraFullManifest,
  buildPrivateShchedrykCatalogEntry,
  buildPrivateShchedrykManifest,
  PRIVATE_SHCHEDRYK_RISK_GATE_SHA256,
  PRIVATE_SHCHEDRYK_SCORE_SHA256,
} from "../src/core/private-astra-overlay.js";
import { createAuthoredPerformancePlan } from "../src/core/performance-events.js";
import { createConfigurablePerformancePlan } from "../src/core/configurable-layout.js";

test("rev5 registry keeps the three controls unchanged and gives all six Astra arrangements stable identities", () => {
  const registry = validateRev5LevelRegistry();
  assert.equal(registry.length, 9);
  assert.deepEqual(registry.slice(0, 3).map((entry) => entry.id), REV5_CONTROL_PACKAGE_IDS);
  assert.deepEqual(registry.slice(3).map((entry) => entry.id), REV5_ASTRA_PACKAGE_IDS);
  assert.equal(resolveRev5InitialPackageId(null), REV5_DEFAULT_PACKAGE_ID);
  assert.equal(resolveRev5InitialPackageId(REV5_CONTROL_PACKAGE_IDS[2]), REV5_CONTROL_PACKAGE_IDS[2]);
  assert.equal(REV5_LEVELS.filter((entry) => entry.compositionFamily === "mozart-turkish-march").length, 2);
  assert.equal(REV5_LEVELS.filter((entry) => entry.compositionFamily === "jingle-bells").length, 2);
});

test("rev5 defaults to Shchedryk and package-scoped saves survive Mozart/Jingle A to B to A and reload", () => {
  const storage = new MemoryStorage();
  const initial = new RuntimeSettingsStore(storage);
  assert.equal(initial.lastPackageId, REV5_DEFAULT_PACKAGE_ID);

  const mozartPower = REV5_ASTRA_PACKAGE_IDS[2];
  const mozartOrchestra = REV5_ASTRA_PACKAGE_IDS[3];
  const jingleWestern = REV5_ASTRA_PACKAGE_IDS[1];
  const jingleSwing = REV5_ASTRA_PACKAGE_IDS[4];
  const defaults = packageDefaults();
  initial.updateGlobal({ hitLinePercent: 69 });
  initial.updatePackage(mozartPower, defaults, { bpm: 111, soloGain: 0.71 });
  initial.updatePackage(mozartOrchestra, defaults, { bpm: 93, soloGain: 0.82 });
  initial.updatePackage(jingleWestern, defaults, { bpm: 105, accompanimentGain: 0.61 });
  initial.updatePackage(jingleSwing, defaults, { bpm: 117, accompanimentGain: 0.74 });
  initial.setLastPackageId(mozartPower);

  const reopened = new RuntimeSettingsStore(storage);
  assert.equal(reopened.lastPackageId, mozartPower);
  assert.equal(reopened.global.hitLinePercent, 69);
  assert.equal(reopened.package(mozartPower, defaults).bpm, 111);
  assert.equal(reopened.package(mozartOrchestra, defaults).bpm, 93);
  assert.equal(reopened.package(jingleWestern, defaults).accompanimentGain, 0.61);
  assert.equal(reopened.package(jingleSwing, defaults).accompanimentGain, 0.74);
  reopened.setLastPackageId(mozartOrchestra);
  reopened.setLastPackageId(mozartPower);
  assert.equal(new RuntimeSettingsStore(storage).package(mozartPower, defaults).soloGain, 0.71);
});

test("quick restart rehydrates the saved package BPM before preparing the next attempt", () => {
  const storage = new MemoryStorage();
  const store = new RuntimeSettingsStore(storage);
  const defaults = packageDefaults();
  const shchedryk = REV5_DEFAULT_PACKAGE_ID;
  const jingleSwing = REV5_ASTRA_PACKAGE_IDS[4];
  store.updatePackage(shchedryk, defaults, { bpm: 130 });
  store.updatePackage(jingleSwing, defaults, { bpm: 135 });

  assert.equal(store.package(shchedryk, defaults).bpm, 130);
  assert.equal(store.package(jingleSwing, defaults).bpm, 135);
  assert.equal(new RuntimeSettingsStore(storage).package(shchedryk, defaults).bpm, 130);

  const app = fs.readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(app, /restartButton\.addEventListener\("click", restartWithSavedPackageSettings\)/);
  assert.match(app, /async function restartWithSavedPackageSettings\(\)\s*\{\s*renderPackageOptions\(false\);\s*await prepareAndStart\(\);\s*\}/);
});

test("authored tempo map preserves internal changes and pauses while manual BPM scales the whole performance", () => {
  const map = new AuthoredTempoMap(tempoMapFixture());
  assert.equal(map.sourceSecondsAtBeat(4), 2);
  assert.equal(map.sourceSecondsAtBeat(6), 5);
  assert.equal(map.sourceSecondsAtBeat(8), 7);
  assert.equal(map.beatAtSourceSeconds(4.5), 6);
  assert.equal(map.beatAtSourceSeconds(5), 6);
  assert.ok(Math.abs(map.sourceSecondsAtBeat(10) - 7.6666666667) < 1e-9);

  let audioTime = 10;
  const transport = new AuthoredTempoTransport({ now: () => audioTime, tempoMap: map });
  transport.startAt(10, 0);
  audioTime = 12;
  assert.equal(transport.beatAt(), 4);
  audioTime = 13;
  assert.equal(transport.beatAt(), 5);
  assert.equal(transport.setBpmAt(60, audioTime), 5);
  assert.equal(transport.tempoScale, 0.5);
  assert.equal(transport.audioTimeForFutureBeat(6, audioTime), 17);
  assert.equal(transport.audioTimeForFutureBeat(4, audioTime), null);
  const frozen = transport.pauseAt(14);
  audioTime = 40;
  assert.equal(transport.beatAt(), frozen);
  transport.resumeAt(40);
  audioTime = 41;
  assert.ok(transport.beatAt() > frozen);
  assert.equal(transport.preservesPitch, true);
  transport.setBeat(map.durationBeats, audioTime);
  audioTime += 1;
  assert.ok(transport.beatAt() > map.durationBeats, "post-window transport must advance so an attempt can complete");
});

test("manual step uses the same authored clock and does not advance through a pause twice", () => {
  const transport = new AuthoredTempoTransport({ now: () => 0, tempoMap: tempoMapFixture() });
  transport.startAt(0);
  transport.pauseAt(0);
  assert.equal(transport.advanceSeconds(4), 6);
  assert.equal(transport.advanceSeconds(0.5), 6);
  assert.equal(transport.advanceSeconds(0.5), 6);
  assert.ok(transport.advanceSeconds(0.25) > 6);
});

test("Shchedryk adapter accepts authored phrases/backing and schedules a multi-note phrase from the actual tap", () => {
  const handoff = astraFixture();
  const adapted = adaptShchedrykRuntimeHandoff(handoff);
  assert.equal(adapted.id, REV5_DEFAULT_PACKAGE_ID);
  assert.equal(adapted.roles.automaticPlayerRole, false);
  assert.equal(adapted.preview.separateTransport, true);
  assert.equal(adapted.actions[0].notes.length, 3);

  const schedule = buildTriggeredPhraseSchedule(adapted.actions[0], {
    tempoMap: adapted.tempoMap,
    tapAudioTime: 10,
    manualBpm: 50,
  });
  assert.deepEqual(schedule.map((note) => Number(note.attackAudioTime.toFixed(3))), [10, 10.3, 10.6]);
  assert.equal(schedule[0].releaseControlled, false);
  assert.equal(Number(schedule[0].durationSeconds.toFixed(3)), 0.3);

  const rescheduled = buildTriggeredPhraseSchedule(adapted.actions[0], {
    tempoMap: adapted.tempoMap,
    tapAudioTime: 20,
    manualBpm: 50,
    phraseSourceOffsetSeconds: 0.2,
    playedNoteIds: ["phrase-note-01"],
  });
  assert.deepEqual(rescheduled.map((note) => note.noteId), ["phrase-note-03"]);
  assert.equal(Number(rescheduled[0].attackAudioTime.toFixed(3)), 20.2);

  const hold = buildTriggeredPhraseSchedule(adapted.actions[1], {
    tempoMap: adapted.tempoMap,
    tapAudioTime: 30,
    manualBpm: 100,
  });
  assert.equal(hold[0].attackAudioTime, 30);
  assert.equal(hold[0].durationSeconds, null);
  assert.equal(hold[0].releaseControlled, true);
});

test("Astra seam rejects hidden solo, technical tones and private source material", () => {
  const hiddenSolo = astraFixture();
  hiddenSolo.roles = { ...hiddenSolo.roles, automaticPlayerRole: true };
  assert.throws(() => validateAstraRuntimePackage(hiddenSolo), /must not autoplay/);

  const tones = astraFixture();
  tones.soundProvenance = { ...tones.soundProvenance, oscillatorsOrGeneratedTones: true };
  assert.throws(() => validateAstraRuntimePackage(tones), /technical tones/);

  const sourceArchive = astraFixture();
  sourceArchive.runtimeFiles = sourceArchive.runtimeFiles.map((file, index) => index === 0
    ? { ...file, path: `assets/audio/${sourceArchive.packageId}/sources/private.zip` }
    : file);
  assert.throws(() => validateAstraRuntimePackage(sourceArchive), /private or source asset/);

  const wrongArrangement = astraFixture();
  wrongArrangement.packageId = REV5_ASTRA_PACKAGE_IDS[1];
  wrongArrangement.runtimeFiles = wrongArrangement.runtimeFiles.map((file) => ({
    ...file,
    path: file.path.replace(REV5_DEFAULT_PACKAGE_ID, wrongArrangement.packageId),
  }));
  assert.throws(() => adaptShchedrykRuntimeHandoff(wrongArrangement), /only accepts/);
});

test("private Shchedryk overlay preserves exact Music motifs and exposes one locked authored chart without public files", () => {
  const riskGate = privateRiskFixture();
  const manifest = buildPrivateShchedrykManifest({
    riskGate,
    score: { score: { tempos: [[0, 108], [32, 112], [64, 105], [78, 96], [80, 106], [96, 114]] } },
  });
  assert.equal(manifest.actions.length, 10);
  assert.deepEqual(manifest.actions.map((action) => action.id), riskGate.motifGroups.map((motif) => motif.id));
  assert.equal(manifest.actions.flatMap((action) => action.notes[0].internalEvents).length, 40);
  assert.deepEqual(manifest.actions.filter((action) => action.type === "hold").map((action) => action.id), ["shchedryk-role-02"]);
  assert.equal(manifest.manualTempo.lockedToAuthoredMap, true);
  assert.equal(manifest.roles.automaticPlayerRole, false);
  assert.equal(manifest.soundProvenance.privateLocalOverlay, true);
  assert.equal(manifest.runtimeFiles.length, 13);
  assert.ok(manifest.runtimeFiles.every((file) => file.path.endsWith(".wav")));
  assert.ok(manifest.tempoMap.segments.length > 1);

  const runtimeManifest = { ...manifest, id: manifest.packageId, authoredActions: manifest.actions, runtimeMode: "astra-private-risk" };
  const plan = createAuthoredPerformancePlan(runtimeManifest, { leadBeats: 4 });
  assert.equal(plan.actions.length, 10);
  assert.equal(plan.actions[0].kind, "motif");
  assert.equal(plan.actions[0].notes[0].phraseClip, true);
  assert.equal(plan.actions[1].kind, "hold");

  const catalogEntry = buildPrivateShchedrykCatalogEntry("a".repeat(64), manifest);
  assert.equal(catalogEntry.manualTempo.minBpm, catalogEntry.manualTempo.maxBpm);
  assert.equal(catalogEntry.manualTempo.lockedToAuthoredMap, true);
});

test("full Astra adapter preserves phrases, full tail, authored tempo changes and configurable asset identity", () => {
  const packageData = privateFullFixture();
  const manifest = buildPrivateAstraFullManifest({ packageData, packageManifestSha256: "a".repeat(64) });
  assert.equal(manifest.packageId, "r4d-music-dog-waltz-polka-rev5-01");
  assert.equal(manifest.actions.length, 2);
  assert.equal(manifest.actions.flatMap((action) => action.notes[0].internalEvents).length, 3);
  assert.ok(manifest.durationBeats > manifest.actions.at(-1).expectedBeat + manifest.actions.at(-1).notes[0].durationBeats);
  assert.equal(manifest.tempoMap.segments.length, 2);
  assert.deepEqual(manifest.tempoMap.pauses, [{ beat: 0, durationSeconds: 0.12 }]);
  assert.ok(Math.abs(new AuthoredTempoMap(manifest.tempoMap).sourceSecondsAtBeat(manifest.durationBeats) - packageData.source.durationSeconds) < 1e-9);
  assert.equal(manifest.manualTempo.lockedToAuthoredMap, false);
  assert.equal(manifest.handoff.kind, "full-package");
  assert.equal(manifest.roles.automaticPlayerRole, false);
  assert.equal(manifest.runtimeFiles.length, 5);

  const entry = buildPrivateAstraFullCatalogEntry("b".repeat(64), manifest);
  assert.equal(entry.manualTempo.audioStrategy, "pitch-preserving-stretch");
  const settings = defaultPackageSettings(entry);
  assert.equal(settings.layoutPreset, "custom");
  const runtimeManifest = { ...manifest, id: manifest.packageId, authoredActions: manifest.actions, runtimeMode: "astra-private-full" };
  const built = createConfigurablePerformancePlan(runtimeManifest, settings, { leadBeats: 4 });
  assert.equal(built.plan.sourceNoteCount, 2);
  assert.deepEqual(
    built.plan.actions.flatMap((action) => action.notes.map((note) => note.assetId)).sort(),
    ["motif:phrase-001", "motif:phrase-002"],
  );
});

function packageDefaults() {
  return defaultPackageSettings({
    manualTempo: { defaultBpm: 100 },
    defaultTimbreId: "authored-arrangement",
    defaultReleaseId: "authored-release",
  });
}

function tempoMapFixture() {
  return {
    schema: AUTHORED_TEMPO_MAP_SCHEMA,
    referenceBpm: 120,
    durationBeats: 12,
    segments: [
      { startBeat: 0, bpm: 120 },
      { startBeat: 4, bpm: 60 },
      { startBeat: 8, bpm: 180 },
    ],
    pauses: [{ beat: 6, durationSeconds: 1 }],
  };
}

function astraFixture() {
  const packageId = REV5_DEFAULT_PACKAGE_ID;
  const files = [
    runtimeFile("solo-steel", `assets/audio/${packageId}/solo/steel.mp3`, "a"),
    runtimeFile("solo-bells", `assets/audio/${packageId}/solo/bells.mp3`, "b"),
    runtimeFile("backing-mix", `assets/audio/${packageId}/backing/backing.mp3`, "c"),
    runtimeFile("reference", `assets/audio/${packageId}/preview/reference.mp3`, "d"),
    runtimeFile("event-data", `assets/audio/${packageId}/data/events.json`, "e", "data"),
  ];
  return {
    schema: ASTRA_RUNTIME_PACKAGE_SCHEMA,
    packageId,
    title: "Щедрик · индастриал-метал",
    durationBeats: 16,
    manualTempo: {
      minBpm: 70,
      maxBpm: 130,
      stepBpm: 1,
      defaultBpm: 100,
      preservesPitch: true,
      scalesAuthoredTempoMap: true,
      lockedToAuthoredMap: false,
    },
    tempoMap: {
      schema: AUTHORED_TEMPO_MAP_SCHEMA,
      referenceBpm: 100,
      durationBeats: 16,
      segments: [{ startBeat: 0, bpm: 100 }, { startBeat: 8, bpm: 120 }],
      pauses: [{ beat: 12, durationSeconds: 0.5 }],
    },
    roles: {
      player: ["steel-theme", "bells-theme"],
      backing: ["rhythm-section"],
      backingContainsPlayerRole: false,
      automaticPlayerRole: false,
    },
    phraseContract: { ...ASTRA_PHRASE_CONTRACT },
    actions: [
      {
        id: "shchedryk-action-001",
        expectedBeat: 2,
        lane: 1,
        hand: "left",
        type: "motif",
        missBehavior: "silent-no-queue",
        notes: [
          phraseNote("phrase-note-01", "steel-theme", "solo-steel", 0),
          phraseNote("phrase-note-02", "steel-theme", "solo-steel", 0.25),
          phraseNote("phrase-note-03", "bells-theme", "solo-bells", 0.5),
        ],
      },
      {
        id: "shchedryk-action-002",
        expectedBeat: 6,
        lane: 3,
        hand: "right",
        type: "hold",
        missBehavior: "silent-no-queue",
        notes: [phraseNote("hold-note-01", "steel-theme", "solo-steel", 0, 2)],
      },
    ],
    backingEvents: [
      { id: "backing-001", roleId: "rhythm-section", assetId: "backing-mix", attackBeat: 0, durationBeats: 16, gain: 0.8 },
    ],
    preview: {
      startBeat: 2,
      durationBeats: 4,
      referenceAssetId: "reference",
      modes: ["reference", "solo", "backing", "together"],
      alignedFromSamePosition: true,
      separateTransport: true,
    },
    runtimeFiles: files,
    soundProvenance: {
      origin: "authored-astra-arrangement",
      oscillatorsOrGeneratedTones: false,
      sourceArchivesPublished: false,
      privateLocalOverlay: false,
    },
    handoff: {
      kind: "risk-slice",
      musicCommit: "12241c2e49416b0e9bd5591345baf8dafce73bd7",
      sourcePackageId: "music-rev5-astra-shchedryk-industrial-risk-v001",
      riskGateSha256: "f".repeat(64),
      scoreSha256: "e".repeat(64),
      windowSeconds: [7.5, 55.75],
    },
  };
}

function runtimeFile(id, path, hex, kind = "audio") {
  return { id, path, sha256: hex.repeat(64), bytes: 100, kind };
}

function phraseNote(id, roleId, assetId, offsetBeats, durationBeats = 0.25) {
  return { id, roleId, assetId, offsetBeats, durationBeats, velocity: 0.8 };
}

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
}

function privateRiskFixture() {
  const output = (name, hashCharacter) => ({
    path: `K:\\private\\${name}.wav`,
    bytes: 100,
    sha256: hashCharacter.repeat(64),
    durationSeconds: 48.25,
  });
  const starts = [16, 20, 64, 68, 72, 76, 84, 88, 92, 96];
  return {
    packageId: "music-rev5-astra-shchedryk-industrial-risk-v001",
    source: { scoreSha256: PRIVATE_SHCHEDRYK_SCORE_SHA256 },
    riskWindow: { startSeconds: 7.5, endSeconds: 55.75 },
    outputs: {
      fullReference: output("reference", "1"),
      playerRole: output("player", "2"),
      backing: output("backing", "3"),
    },
    motifGroups: starts.map((startBeat, index) => ({
      id: `shchedryk-role-${String(index + 1).padStart(2, "0")}`,
      startBeat,
      endBeat: startBeat + 4,
      clipLeadingSecondsBeforeFirstAttack: 0.025,
      events: [0, 0.55, 0.83, 1.11].map((relativeAttackSeconds, eventIndex) => ({
        track: index < 2 ? "Steel" : "Bells",
        relativeAttackSeconds,
        durationSeconds: 0.2 + eventIndex * 0.1,
        midi: 65 + eventIndex,
        velocity: 90 + eventIndex,
      })),
      audio: output(`motif-${index + 1}`, (index + 4).toString(16)),
    })),
    riskGateSha256: PRIVATE_SHCHEDRYK_RISK_GATE_SHA256,
  };
}

function privateFullFixture() {
  const audio = (relativePath, hashCharacter) => ({
    relativePath,
    bytes: 100,
    sha256: hashCharacter.repeat(64),
    durationSeconds: 5,
  });
  const groups = [
    {
      id: "phrase-001", startBeat: 0, endBeat: 2, assetLeadingSecondsBeforeFirstAttack: 0.005,
      eventCount: 2,
      events: [
        { track: "Xylophone", relativeAttackSeconds: 0, durationSeconds: 0.4, midi: 72, velocity: 100 },
        { track: "Xylophone", relativeAttackSeconds: 0.5, durationSeconds: 0.3, midi: 74, velocity: 95 },
      ],
      audio: audio("player-motifs/phrase-001.wav", "4"),
    },
    {
      id: "phrase-002", startBeat: 2, endBeat: 4, assetLeadingSecondsBeforeFirstAttack: 0.005,
      eventCount: 1,
      events: [{ track: "Xylophone", relativeAttackSeconds: 0, durationSeconds: 0.9, midi: 76, velocity: 105 }],
      audio: audio("player-motifs/phrase-002.wav", "5"),
    },
  ];
  return {
    packageId: "astra-dog-polka-full-v001",
    title: "Flohwalzer — Circus Escape Polka",
    privatePackage: true,
    runtimeIntegrated: false,
    publicationRights: "BLOCKED_PENDING_WRITTEN_PERMISSION",
    source: { durationSeconds: 5, scoreSha256: "6".repeat(64) },
    browserDelivery: { outputs: {
      fullReference: audio("full-reference.wav", "1"),
      playerRole: audio("player-role.wav", "2"),
      backing: audio("backing.wav", "3"),
    } },
    tempoMap: [
      { beat: 0, bpm: 120, sourceSeconds: 0.12 },
      { beat: 4, bpm: 132, sourceSeconds: 2.12 },
    ],
    role: { eventCount: 3 },
    tapRelativeGroups: { count: 2, groups },
    anchors: [{ id: "xylophone-12s" }],
  };
}
