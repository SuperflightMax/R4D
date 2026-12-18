import {
  ASTRA_PHRASE_CONTRACT,
  ASTRA_RUNTIME_PACKAGE_SCHEMA,
  validateAstraRuntimePackage,
} from "./astra-package.js";
import { AUTHORED_TEMPO_MAP_SCHEMA } from "./authored-tempo-map.js";
import { REV5_DEFAULT_PACKAGE_ID } from "./rev5-levels.js";

export const PRIVATE_ASTRA_MUSIC_COMMIT = "12241c2e49416b0e9bd5591345baf8dafce73bd7";
export const PRIVATE_SHCHEDRYK_SOURCE_PACKAGE_ID = "music-rev5-astra-shchedryk-industrial-risk-v001";
export const PRIVATE_SHCHEDRYK_RISK_GATE_SHA256 = "b42cd81ba5d393300fcd7f924ac49a36c65df856ba2f047e8489a6cf3ad7767b";
export const PRIVATE_SHCHEDRYK_SCORE_SHA256 = "3a300448c7fccb63b0dc51dc7d91e41f5eabf2ebd20570d590d93f881bc1cdb4";
export const PRIVATE_ASTRA_CATALOG_URL = "./__private-astra__/catalog.json";
export const PRIVATE_ASTRA_MANIFEST_URL = "./__private-astra__/manifest.json";

const RENDER_SHIFT_SECONDS = 0.12;
const HOLD_MOTIF_ID = "shchedryk-role-02";
const LANES = Object.freeze([1, 3, 2, 4]);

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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
