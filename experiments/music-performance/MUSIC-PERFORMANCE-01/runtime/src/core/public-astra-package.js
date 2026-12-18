import {
  ASTRA_PHRASE_CONTRACT,
  ASTRA_RUNTIME_PACKAGE_SCHEMA,
  validateAstraRuntimePackage,
} from "./astra-package.js";
import { AUTHORED_TEMPO_MAP_SCHEMA } from "./authored-tempo-map.js";
import { REV5_ASTRA_PACKAGE_IDS, rev5LevelById } from "./rev5-levels.js";

export const PUBLIC_ASTRA_AUDIO_PACKAGE_SCHEMA = "r4d.music-performance.public-audio-package.v009";
export const PUBLIC_ASTRA_COLLECTION_ID = "r4d-music-astra-v009-audio-01";
export const PUBLIC_ASTRA_RIGHTS_SCOPE = "open-review-exact-six-astra-masters-and-runtime-derivatives-only";

const FULL_LANES = Object.freeze([1, 2, 3, 4, 3, 4, 1, 2, 1, 3, 2, 4]);
const SHA256 = /^[a-f0-9]{64}$/;

export function buildPublicAstraRuntimeManifest(publicPackage, identity) {
  record(publicPackage, "public Astra package");
  record(identity, "public Astra derivative identity");
  assert(publicPackage.schema === PUBLIC_ASTRA_AUDIO_PACKAGE_SCHEMA, "unsupported public Astra audio schema");
  assert(REV5_ASTRA_PACKAGE_IDS.includes(publicPackage.packageId), "public Astra package id is not registered");
  assert(publicPackage.rightsScope === PUBLIC_ASTRA_RIGHTS_SCOPE, "public Astra rights scope changed");
  assert(identity.collectionId === PUBLIC_ASTRA_COLLECTION_ID, "public Astra collection id changed");
  assert(identity.rightsScope === PUBLIC_ASTRA_RIGHTS_SCOPE, "public Astra derivative rights scope changed");
  for (const key of ["allowlistSha256", "catalogSha256", "validationSha256", "publicPackageManifestSha256"]) {
    assert(SHA256.test(identity[key]), `public Astra ${key} is invalid`);
  }
  assert(publicPackage.runtimeContract?.trigger === ASTRA_PHRASE_CONTRACT.trigger, "public Astra trigger contract changed");
  assert(publicPackage.runtimeContract?.internalTiming === ASTRA_PHRASE_CONTRACT.internalTiming, "public Astra phrase timing changed");
  assert(publicPackage.runtimeContract?.missBehavior === ASTRA_PHRASE_CONTRACT.missBehavior, "public Astra miss contract changed");
  assert(publicPackage.runtimeContract?.pitchInvariantTempoRequiresRuntimeStretch === true, "public Astra pitch-preserving tempo contract is absent");
  assert(publicPackage.roles?.backingContainsPlayerRole === false, "public Astra backing contains the player role");
  assert(publicPackage.roles?.automaticPlayerRole === false, "public Astra must not autoplay the player role");
  assert(Array.isArray(publicPackage.phrases) && publicPackage.phrases.length > 0, "public Astra phrases are absent");
  assert(Array.isArray(publicPackage.tempoMap) && publicPackage.tempoMap.length > 0, "public Astra tempo map is absent");

  const leadSeconds = number(publicPackage.tempoMap[0].sourceSeconds, "public Astra source lead");
  const tempoSegments = publicPackage.tempoMap.map((point, index) => {
    const startBeat = number(point.beat, `public Astra tempo ${index} beat`);
    const bpm = number(point.bpm, `public Astra tempo ${index} BPM`);
    const sourceSeconds = number(point.sourceSeconds, `public Astra tempo ${index} source seconds`);
    assert(startBeat >= 0 && bpm > 0 && sourceSeconds >= 0, `public Astra tempo ${index} is invalid`);
    return Object.freeze({ startBeat, bpm });
  });
  assert(tempoSegments[0].startBeat === 0, "public Astra tempo map must begin at beat zero");
  const durationSeconds = number(publicPackage.durationSeconds, "public Astra duration");
  const lastTempo = publicPackage.tempoMap.at(-1);
  const durationBeats = lastTempo.beat + ((durationSeconds - lastTempo.sourceSeconds) * lastTempo.bpm) / 60;
  assert(durationBeats > publicPackage.phrases.at(-1).endBeat, "public Astra duration omits its musical tail");

  const coreAssets = publicPackage.coreAssets;
  record(coreAssets, "public Astra core assets");
  const assetRecords = [coreAssets.reference, coreAssets["player-role-reference"], coreAssets.backing];
  assert(assetRecords.every(Boolean), "public Astra core assets are incomplete");
  const runtimeFiles = Object.freeze([
    ...assetRecords,
    ...publicPackage.phrases.map((phrase) => phrase.audio),
  ].map(runtimeFile));
  const actions = Object.freeze(publicPackage.phrases.map((phrase, index) => {
    assert(Array.isArray(phrase.events) && phrase.events.length > 0, `${phrase.id} has no player events`);
    const lane = FULL_LANES[index % FULL_LANES.length];
    const longestEvent = Math.max(...phrase.events.map((event) => event.durationSeconds));
    const explicitHold = phrase.events.length === 1 && longestEvent >= 0.75 && index % 4 === 1;
    return Object.freeze({
      id: phrase.id,
      expectedBeat: phrase.startBeat,
      lane,
      hand: lane <= 2 ? "left" : "right",
      type: explicitHold ? "hold" : "motif",
      missBehavior: ASTRA_PHRASE_CONTRACT.missBehavior,
      notes: Object.freeze([Object.freeze({
        id: `${phrase.id}-clip`,
        roleId: "player-role",
        assetId: phrase.assetId,
        offsetBeats: 0,
        durationBeats: phrase.endBeat - phrase.startBeat,
        velocity: Math.max(...phrase.events.map((event) => event.velocity)) / 127,
        phraseClip: true,
        clipLeadingSeconds: phrase.assetLeadingSecondsBeforeFirstAttack,
        internalEvents: Object.freeze(phrase.events.map((event) => Object.freeze({ ...event }))),
      })]),
    });
  }));
  const referenceBpm = tempoSegments[0].bpm;
  const level = rev5LevelById(publicPackage.packageId);
  const anchors = (publicPackage.anchors ?? []).map((anchor) => anchor.id);
  const roleEventCount = publicPackage.phrases.reduce((sum, phrase) => sum + phrase.eventCount, 0);
  return validateAstraRuntimePackage({
    schema: ASTRA_RUNTIME_PACKAGE_SCHEMA,
    packageId: publicPackage.packageId,
    title: level?.title ?? publicPackage.title,
    durationBeats,
    manualTempo: {
      minBpm: Math.max(40, Math.round(referenceBpm * 0.8)),
      maxBpm: Math.min(240, Math.round(referenceBpm * 1.2)),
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
    roles: { player: ["player-role"], backing: ["backing"], backingContainsPlayerRole: false, automaticPlayerRole: false },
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
      privateLocalOverlay: false,
    },
    handoff: {
      kind: "public-derivative",
      collectionId: identity.collectionId,
      rightsScope: identity.rightsScope,
      allowlistSha256: identity.allowlistSha256,
      catalogSha256: identity.catalogSha256,
      validationSha256: identity.validationSha256,
      publicPackageManifestSha256: identity.publicPackageManifestSha256,
      durationSeconds,
      sourceLeadSeconds: leadSeconds,
      phraseCount: actions.length,
      roleEventCount,
      anchors,
    },
  });
}

export function buildPublicAstraCatalogEntry(manifestSha256, manifest) {
  assert(SHA256.test(manifestSha256), "public Astra runtime manifest hash is invalid");
  return Object.freeze({
    id: manifest.packageId,
    title: manifest.title,
    manifest: `./assets/audio/astra-rev5/manifests/${manifest.packageId}.json`,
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

function runtimeFile(file) {
  record(file, "public Astra audio asset");
  assert(typeof file.id === "string" && file.id, "public Astra asset id is missing");
  assert(typeof file.path === "string" && file.path.endsWith(".mp3"), `${file.id} is not a public MP3`);
  assert(file.mime === "audio/mpeg", `${file.id} MIME is not audio/mpeg`);
  assert(Number.isInteger(file.bytes) && file.bytes > 0, `${file.id} byte count is invalid`);
  assert(SHA256.test(file.sha256), `${file.id} SHA-256 is invalid`);
  return Object.freeze({ id: file.id, path: file.path, sha256: file.sha256, bytes: file.bytes, kind: "audio" });
}

function record(value, label) {
  assert(value && typeof value === "object" && !Array.isArray(value), `${label} must be an object`);
}

function number(value, label) {
  assert(Number.isFinite(value), `${label} must be finite`);
  return value;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
