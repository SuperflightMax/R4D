import {
  ASTRA_PHRASE_CONTRACT,
  ASTRA_RUNTIME_PACKAGE_SCHEMA,
  validateAstraRuntimePackage,
} from "./astra-package.js";
import { AUTHORED_TEMPO_MAP_SCHEMA } from "./authored-tempo-map.js";
import { REV5_ASTRA_PACKAGE_IDS, REV5_DEFAULT_PACKAGE_ID, rev5LevelById } from "./rev5-levels.js";

export const PRIVATE_ASTRA_MUSIC_COMMIT = "12241c2e49416b0e9bd5591345baf8dafce73bd7";
export const PRIVATE_ASTRA_FULL_MUSIC_COMMIT = "2378350b5c41ebfcea158015f5b34dec1805379a";
export const PRIVATE_ASTRA_COLLECTION_ID = "music-rev5-astra-full-six-v001";
export const PRIVATE_ASTRA_AGGREGATE_SHA256 = "dadc3c72eec8245106b66b4e718233b261453ed573458f6a2d806e653fa49311";
export const PRIVATE_ASTRA_VALIDATION_SHA256 = "00ffd87f3d61d3015fcfb882a9ee38aa824261c940ea3de6772b885100fff336";
export const PRIVATE_SHCHEDRYK_SOURCE_PACKAGE_ID = "music-rev5-astra-shchedryk-industrial-risk-v001";
export const PRIVATE_SHCHEDRYK_RISK_GATE_SHA256 = "b42cd81ba5d393300fcd7f924ac49a36c65df856ba2f047e8489a6cf3ad7767b";
export const PRIVATE_SHCHEDRYK_SCORE_SHA256 = "3a300448c7fccb63b0dc51dc7d91e41f5eabf2ebd20570d590d93f881bc1cdb4";
export const PRIVATE_ASTRA_CATALOG_URL = "./__private-astra__/catalog.json";
export const PRIVATE_ASTRA_MANIFEST_URL = "./__private-astra__/manifest.json";

const RENDER_SHIFT_SECONDS = 0.12;
const HOLD_MOTIF_ID = "shchedryk-role-02";
const LANES = Object.freeze([1, 3, 2, 4]);
const FULL_LANES = Object.freeze([1, 2, 3, 4, 3, 4, 1, 2, 1, 3, 2, 4]);
const SOURCE_TO_RUNTIME_ID = Object.freeze({
  "astra-shchedryk-industrial-full-v001": REV5_ASTRA_PACKAGE_IDS[0],
  "astra-jingle-western-surf-full-v001": REV5_ASTRA_PACKAGE_IDS[1],
  "astra-mozart-power-full-v001": REV5_ASTRA_PACKAGE_IDS[2],
  "astra-mozart-orchestra-full-v001": REV5_ASTRA_PACKAGE_IDS[3],
  "astra-jingle-swing-full-v001": REV5_ASTRA_PACKAGE_IDS[4],
  "astra-dog-polka-full-v001": REV5_ASTRA_PACKAGE_IDS[5],
});

export function buildPrivateShchedrykManifest({
  riskGate,
  score,
  riskGateSha256 = PRIVATE_SHCHEDRYK_RISK_GATE_SHA256,
} = {}) {
  assert(riskGate?.packageId === PRIVATE_SHCHEDRYK_SOURCE_PACKAGE_ID, "unexpected Shchedryk risk package id");
  assert(riskGateSha256 === PRIVATE_SHCHEDRYK_RISK_GATE_SHA256, "Shchedryk risk-gate hash is not the Music handoff hash");
  assert(riskGate.source?.scoreSha256 === PRIVATE_SHCHEDRYK_SCORE_SHA256, "Shchedryk score hash is not the Music handoff hash");
  assert(Array.isArray(riskGate.motifGroups) && riskGate.motifGroups.length === 10, "Shchedryk risk gate must contain ten motifs");
  const tempos = normalizeTempos(score?.score?.tempos);
  assert(tempos.length > 0 && tempos[0].startBeat === 0, "Shchedryk score has no authored tempo origin");

  const windowStartSeconds = riskGate.riskWindow?.startSeconds;
  const windowEndSeconds = riskGate.riskWindow?.endSeconds;
  assert(Number.isFinite(windowStartSeconds) && Number.isFinite(windowEndSeconds) && windowEndSeconds > windowStartSeconds, "Shchedryk risk window is invalid");
  const windowStartBeat = beatAtSourceSeconds(windowStartSeconds, tempos);
  const windowEndBeat = beatAtSourceSeconds(windowEndSeconds, tempos);
  const durationBeats = windowEndBeat - windowStartBeat;
  const tempoSegments = [{ startBeat: 0, bpm: bpmAtBeat(windowStartBeat, tempos) }];
  for (const tempo of tempos) {
    if (tempo.startBeat <= windowStartBeat || tempo.startBeat >= windowEndBeat) continue;
    tempoSegments.push({ startBeat: tempo.startBeat - windowStartBeat, bpm: tempo.bpm });
  }

  const outputFiles = [
    fileFromOutput("reference", riskGate.outputs.fullReference),
    fileFromOutput("player-role-reference", riskGate.outputs.playerRole),
    fileFromOutput("backing", riskGate.outputs.backing),
  ];
  const motifFiles = riskGate.motifGroups.map((motif) => fileFromOutput(`motif:${motif.id}`, motif.audio));
  const runtimeFiles = Object.freeze([...outputFiles, ...motifFiles].map(({ name, ...file }) => Object.freeze({
    ...file,
    path: `assets/audio/${REV5_DEFAULT_PACKAGE_ID}/private-risk/${name}`,
  })));

  const actions = riskGate.motifGroups.map((motif, index) => {
    const lane = LANES[index % LANES.length];
    const type = motif.id === HOLD_MOTIF_ID ? "hold" : "motif";
    const expectedBeat = motif.startBeat - windowStartBeat;
    const duration = motif.endBeat - motif.startBeat;
    return Object.freeze({
      id: motif.id,
      expectedBeat,
      lane,
      hand: lane <= 2 ? "left" : "right",
      type,
      missBehavior: ASTRA_PHRASE_CONTRACT.missBehavior,
      notes: Object.freeze([Object.freeze({
        id: `${motif.id}-clip`,
        roleId: "player-role",
        assetId: `motif:${motif.id}`,
        offsetBeats: 0,
        durationBeats: duration,
        velocity: Math.max(...motif.events.map((event) => event.velocity)) / 127,
        phraseClip: true,
        clipLeadingSeconds: motif.clipLeadingSecondsBeforeFirstAttack,
        internalEvents: Object.freeze(motif.events.map((event) => Object.freeze({ ...event }))),
      })]),
    });
  });

  const referenceBpm = tempoSegments[0].bpm;
  const manifest = {
    schema: ASTRA_RUNTIME_PACKAGE_SCHEMA,
    packageId: REV5_DEFAULT_PACKAGE_ID,
    title: "Щедрик · индастриал-метал · private risk slice",
    durationBeats,
    manualTempo: {
      minBpm: referenceBpm,
      maxBpm: referenceBpm,
      stepBpm: 1,
      defaultBpm: referenceBpm,
      preservesPitch: true,
      scalesAuthoredTempoMap: true,
      lockedToAuthoredMap: true,
    },
    tempoMap: {
      schema: AUTHORED_TEMPO_MAP_SCHEMA,
      referenceBpm,
      durationBeats,
      segments: tempoSegments,
      pauses: [],
    },
    roles: {
      player: ["player-role"],
      backing: ["backing"],
      backingContainsPlayerRole: false,
      automaticPlayerRole: false,
    },
    phraseContract: { ...ASTRA_PHRASE_CONTRACT },
    actions,
    backingEvents: [{
      id: "risk-window-backing",
      roleId: "backing",
      assetId: "backing",
      attackBeat: 0,
      durationBeats,
      gain: 1,
    }],
    preview: {
      startBeat: actions[0].expectedBeat,
      durationBeats: Math.min(8, durationBeats - actions[0].expectedBeat),
      referenceAssetId: "reference",
      modes: ["reference", "solo", "backing", "together"],
      alignedFromSamePosition: true,
      separateTransport: true,
    },
    runtimeFiles,
    soundProvenance: {
      origin: "authored-astra-arrangement",
      oscillatorsOrGeneratedTones: false,
      sourceArchivesPublished: false,
      privateLocalOverlay: true,
    },
    handoff: {
      kind: "risk-slice",
      musicCommit: PRIVATE_ASTRA_MUSIC_COMMIT,
      sourcePackageId: PRIVATE_SHCHEDRYK_SOURCE_PACKAGE_ID,
      riskGateSha256,
      scoreSha256: PRIVATE_SHCHEDRYK_SCORE_SHA256,
      windowSeconds: [windowStartSeconds, windowEndSeconds],
    },
  };
  return validateAstraRuntimePackage(manifest);
}

export function buildPrivateShchedrykCatalogEntry(manifestSha256, manifest) {
  assert(/^[a-f0-9]{64}$/.test(manifestSha256), "private Shchedryk manifest hash is invalid");
  return Object.freeze({
    id: REV5_DEFAULT_PACKAGE_ID,
    title: "Щедрик · индастриал-метал · PRIVATE",
    manifest: PRIVATE_ASTRA_MANIFEST_URL,
    manifestSha256,
    defaultTempoId: "authored-tempo-map",
    tempoOptions: Object.freeze([{ id: "authored-tempo-map", label: "Авторская карта · 100%", tempoBpm: manifest.manualTempo.defaultBpm }]),
    defaultTimbreId: "authored-astra-role",
    timbreOptions: Object.freeze([{ id: "authored-astra-role", label: "Astra · Steel / Keys / Bells" }]),
    defaultReleaseId: "source-tail",
    releaseOptions: Object.freeze([{ id: "source-tail", label: "Авторское затухание" }]),
    manualTempo: Object.freeze({
      audioStrategy: "event-timeline",
      preservesPitch: true,
      accompanimentFollowsBpm: true,
      soloFollowsBpm: true,
      minBpm: manifest.manualTempo.defaultBpm,
      maxBpm: manifest.manualTempo.defaultBpm,
      stepBpm: 1,
      defaultBpm: manifest.manualTempo.defaultBpm,
      lockedToAuthoredMap: true,
    }),
  });
}

export function buildPrivateAstraFullManifest({
  packageData,
  packageManifestSha256,
  aggregateManifestSha256 = PRIVATE_ASTRA_AGGREGATE_SHA256,
  validationSha256 = PRIVATE_ASTRA_VALIDATION_SHA256,
} = {}) {
  record(packageData, "full Astra package");
  const runtimeId = SOURCE_TO_RUNTIME_ID[packageData.packageId];
  assert(runtimeId, `unexpected full Astra package ${packageData.packageId}`);
  assert(packageData.privatePackage === true && packageData.runtimeIntegrated === false, "full Astra handoff must remain private and unintegrated");
  assert(packageData.publicationRights === "BLOCKED_PENDING_WRITTEN_PERMISSION", "full Astra package rights status changed");
  assert(/^[a-f0-9]{64}$/.test(packageManifestSha256), "full Astra package manifest hash is invalid");
  assert(aggregateManifestSha256 === PRIVATE_ASTRA_AGGREGATE_SHA256, "full Astra aggregate manifest hash changed");
  assert(validationSha256 === PRIVATE_ASTRA_VALIDATION_SHA256, "full Astra validation hash changed");
  assert(Array.isArray(packageData.tempoMap) && packageData.tempoMap.length > 0, "full Astra tempo map is missing");
  assert(Array.isArray(packageData.tapRelativeGroups?.groups) && packageData.tapRelativeGroups.groups.length > 0, "full Astra phrase groups are missing");
  assert(packageData.tapRelativeGroups.groups.length === packageData.tapRelativeGroups.count, "full Astra phrase count changed");
  assert(packageData.tapRelativeGroups.groups.reduce((sum, group) => sum + group.eventCount, 0) === packageData.role.eventCount, "full Astra phrase events do not cover the role exactly once");

  const leadSeconds = Number(packageData.tempoMap[0].sourceSeconds ?? 0);
  const tempoSegments = packageData.tempoMap.map((point, index) => {
    assert(Number.isFinite(point.beat) && point.beat >= 0, `tempo point ${index} beat is invalid`);
    assert(Number.isFinite(point.bpm) && point.bpm > 0, `tempo point ${index} BPM is invalid`);
    assert(Number.isFinite(point.sourceSeconds) && point.sourceSeconds >= 0, `tempo point ${index} source time is invalid`);
    return Object.freeze({ startBeat: point.beat, bpm: point.bpm });
  });
  assert(tempoSegments[0].startBeat === 0, "full Astra tempo map must begin at beat zero");
  const durationSeconds = packageData.source.durationSeconds;
  const lastTempo = packageData.tempoMap.at(-1);
  const durationBeats = lastTempo.beat + ((durationSeconds - lastTempo.sourceSeconds) * lastTempo.bpm) / 60;
  assert(durationBeats > packageData.tapRelativeGroups.groups.at(-1).endBeat, "full Astra duration does not include its musical tail");

  const outputs = packageData.browserDelivery?.outputs;
  record(outputs, "full Astra browser outputs");
  const runtimeFiles = [
    fullFile(runtimeId, "reference", outputs.fullReference),
    fullFile(runtimeId, "player-role-reference", outputs.playerRole),
    fullFile(runtimeId, "backing", outputs.backing),
    ...packageData.tapRelativeGroups.groups.map((group) => fullFile(runtimeId, `motif:${group.id}`, group.audio)),
  ];
  const actions = packageData.tapRelativeGroups.groups.map((group, index) => {
    const lane = FULL_LANES[index % FULL_LANES.length];
    const longestEvent = Math.max(...group.events.map((event) => event.durationSeconds));
    const explicitHold = group.events.length === 1 && longestEvent >= 0.75 && index % 4 === 1;
    return Object.freeze({
      id: group.id,
      expectedBeat: group.startBeat,
      lane,
      hand: lane <= 2 ? "left" : "right",
      type: explicitHold ? "hold" : "motif",
      missBehavior: ASTRA_PHRASE_CONTRACT.missBehavior,
      notes: Object.freeze([Object.freeze({
        id: `${group.id}-clip`,
        roleId: "player-role",
        assetId: `motif:${group.id}`,
        offsetBeats: 0,
        durationBeats: group.endBeat - group.startBeat,
        velocity: Math.max(...group.events.map((event) => event.velocity)) / 127,
        phraseClip: true,
        clipLeadingSeconds: group.assetLeadingSecondsBeforeFirstAttack,
        internalEvents: Object.freeze(group.events.map((event) => Object.freeze({ ...event }))),
      })]),
    });
  });
  const referenceBpm = tempoSegments[0].bpm;
  const minBpm = Math.max(40, Math.round(referenceBpm * 0.8));
  const maxBpm = Math.min(240, Math.round(referenceBpm * 1.2));
  const level = rev5LevelById(runtimeId);
  const manifest = {
    schema: ASTRA_RUNTIME_PACKAGE_SCHEMA,
    packageId: runtimeId,
    title: level?.title ?? packageData.title,
    durationBeats,
    manualTempo: {
      minBpm,
      maxBpm,
      stepBpm: 1,
      defaultBpm: referenceBpm,
      preservesPitch: true,
      scalesAuthoredTempoMap: true,
      lockedToAuthoredMap: false,
    },
    tempoMap: {
      schema: AUTHORED_TEMPO_MAP_SCHEMA,
      referenceBpm,
      durationBeats,
      segments: tempoSegments,
      pauses: leadSeconds > 0 ? [{ beat: 0, durationSeconds: leadSeconds }] : [],
    },
    roles: {
      player: ["player-role"],
      backing: ["backing"],
      backingContainsPlayerRole: false,
      automaticPlayerRole: false,
    },
    phraseContract: { ...ASTRA_PHRASE_CONTRACT },
    actions,
    backingEvents: [{ id: "full-backing", roleId: "backing", assetId: "backing", attackBeat: 0, durationBeats, gain: 1 }],
    preview: {
      startBeat: actions[0].expectedBeat,
      durationBeats: Math.min(8, durationBeats - actions[0].expectedBeat),
      referenceAssetId: "reference",
      modes: ["reference", "solo", "backing", "together"],
      alignedFromSamePosition: true,
      separateTransport: true,
    },
    runtimeFiles,
    soundProvenance: {
      origin: "authored-astra-arrangement",
      oscillatorsOrGeneratedTones: false,
      sourceArchivesPublished: false,
      privateLocalOverlay: true,
    },
    handoff: {
      kind: "full-package",
      musicCommit: PRIVATE_ASTRA_FULL_MUSIC_COMMIT,
      collectionId: PRIVATE_ASTRA_COLLECTION_ID,
      aggregateManifestSha256,
      validationSha256,
      sourcePackageId: packageData.packageId,
      packageManifestSha256,
      scoreSha256: packageData.source.scoreSha256,
      durationSeconds,
      sourceLeadSeconds: leadSeconds,
      phraseCount: actions.length,
      roleEventCount: packageData.role.eventCount,
      anchors: Object.freeze(packageData.anchors.map((anchor) => anchor.id)),
    },
  };
  return validateAstraRuntimePackage(manifest);
}

export function buildPrivateAstraFullCatalogEntry(manifestSha256, manifest) {
  assert(/^[a-f0-9]{64}$/.test(manifestSha256), "full Astra runtime manifest hash is invalid");
  return Object.freeze({
    id: manifest.packageId,
    title: `${manifest.title} · PRIVATE`,
    manifest: `./__private-astra__/manifests/${manifest.packageId}.json`,
    manifestSha256,
    defaultTempoId: "authored-tempo-map",
    tempoOptions: Object.freeze([{ id: "authored-tempo-map", label: "Авторская карта · 100%", tempoBpm: manifest.manualTempo.defaultBpm }]),
    defaultTimbreId: "authored-astra-role",
    timbreOptions: Object.freeze([{ id: "authored-astra-role", label: "Astra · authored arrangement" }]),
    defaultReleaseId: "source-tail",
    releaseOptions: Object.freeze([{ id: "source-tail", label: "Авторское затухание" }]),
    manualTempo: Object.freeze({
      audioStrategy: "pitch-preserving-stretch",
      preservesPitch: true,
      accompanimentFollowsBpm: true,
      soloFollowsBpm: true,
      minBpm: manifest.manualTempo.minBpm,
      maxBpm: manifest.manualTempo.maxBpm,
      stepBpm: 1,
      defaultBpm: manifest.manualTempo.defaultBpm,
      lockedToAuthoredMap: false,
    }),
  });
}

export function sourceBeatWindow(manifest) {
  return Object.freeze({
    startBeat: beatAtSourceSeconds(manifest.handoff.windowSeconds[0], manifest.tempoMap.segments),
    durationBeats: manifest.durationBeats,
  });
}

function normalizeTempos(value) {
  assert(Array.isArray(value) && value.length > 0, "score tempos must not be empty");
  return value.map((item) => {
    assert(Array.isArray(item) && item.length === 2, "score tempo must be [beat, bpm]");
    const startBeat = Number(item[0]);
    const bpm = Number(item[1]);
    assert(Number.isFinite(startBeat) && startBeat >= 0 && Number.isFinite(bpm) && bpm > 0, "score tempo is invalid");
    return Object.freeze({ startBeat, bpm });
  }).sort((left, right) => left.startBeat - right.startBeat);
}

function beatAtSourceSeconds(sourceSeconds, tempos) {
  let remaining = Math.max(0, sourceSeconds - RENDER_SHIFT_SECONDS);
  for (const [index, tempo] of tempos.entries()) {
    const nextBeat = tempos[index + 1]?.startBeat;
    if (nextBeat === undefined) return tempo.startBeat + (remaining * tempo.bpm) / 60;
    const segmentSeconds = ((nextBeat - tempo.startBeat) * 60) / tempo.bpm;
    if (remaining <= segmentSeconds) return tempo.startBeat + (remaining * tempo.bpm) / 60;
    remaining -= segmentSeconds;
  }
  throw new Error("could not resolve authored source time");
}

function bpmAtBeat(beat, tempos) {
  return [...tempos].reverse().find((tempo) => tempo.startBeat <= beat)?.bpm ?? tempos[0].bpm;
}

function fileFromOutput(id, output) {
  assert(output && typeof output === "object", `risk output ${id} is missing`);
  const name = String(output.path).split(/[\\/]/).at(-1);
  assert(name && name.toLowerCase().endsWith(".wav"), `risk output ${id} is not an exact WAV`);
  assert(/^[a-f0-9]{64}$/.test(output.sha256), `risk output ${id} SHA-256 is invalid`);
  assert(Number.isInteger(output.bytes) && output.bytes > 0, `risk output ${id} size is invalid`);
  return Object.freeze({ id, name, sha256: output.sha256, bytes: output.bytes, kind: "audio" });
}

function fullFile(runtimeId, id, output) {
  assert(output && typeof output === "object", `full Astra output ${id} is missing`);
  assert(typeof output.relativePath === "string" && output.relativePath.toLowerCase().endsWith(".wav"), `full Astra output ${id} is not WAV`);
  assert(!output.relativePath.includes("\\") && !output.relativePath.includes(".."), `full Astra output ${id} path is invalid`);
  assert(/^[a-f0-9]{64}$/.test(output.sha256), `full Astra output ${id} SHA-256 is invalid`);
  assert(Number.isInteger(output.bytes) && output.bytes > 0, `full Astra output ${id} size is invalid`);
  return Object.freeze({
    id,
    path: `assets/audio/${runtimeId}/private-full/${output.relativePath}`,
    sha256: output.sha256,
    bytes: output.bytes,
    kind: "audio",
  });
}

function record(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${name} must be an object`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
