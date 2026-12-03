import { validateManualTempoCapability } from "./tempo-control.js";

export const REV2_MUSIC_PACKAGE_CONTRACT_VERSION = 3;

const SHA256 = /^[a-f0-9]{64}$/;
const REQUIRED_DATA_KEYS = Object.freeze(["actions", "accompaniment", "instruments"]);
const OPTIONAL_DATA_KEYS = Object.freeze(["harmonica", "spatial"]);
const REQUIRED_ACCOMPANIMENT_ROLES = Object.freeze(["celloSpiccato", "celloSustain", "piano", "timpani"]);
const FORBIDDEN_RUNTIME_PATH = /(?:^|\/)(?:qa-reference-only|renders?|source)(?:\/|$)|\.(?:wav|ogg)$/i;
const PACKAGE_PROFILES = Object.freeze({
  "r4d-music-mountain-king-rev2-slice-01": Object.freeze({
    prefix: "mk-action-", pad: 2, actions: 24, notes: 76, left: 12, right: 12,
    holds: Object.freeze(["mk-action-08", "mk-action-16", "mk-action-24"]), mountainBeatGrid: true,
  }),
  "r4d-music-rondo-alla-turca-rev2-01": Object.freeze({
    prefix: "rondo-action-", pad: 3, actions: 53, notes: 128, left: 27, right: 26,
    holds: Object.freeze(["rondo-action-016", "rondo-action-032", "rondo-action-048"]), adjacentHandsAlternate: true,
  }),
  "r4d-music-wellerman-rev2-01": Object.freeze({
    prefix: "wellerman-action-", pad: 3, actions: 23, notes: 51, left: 12, right: 11,
    holds: Object.freeze(["wellerman-action-016", "wellerman-action-017"]), adjacentHandsAlternate: true,
    deliberateRest: Object.freeze({ fromBeat: 28, toBeat: 33 }),
  }),
});

export class Rev2PackageError extends Error {
  constructor(message) {
    super(message);
    this.name = "Rev2PackageError";
  }
}

export function validateRev2RuntimeManifest(value) {
  record(value, "rev2 package");
  exactKeys(value, [
    "contractVersion", "id", "title", "durationBeats", "manualTempo", "timbres", "data", "source", "rights", "runtimeFiles",
  ], "rev2 package");
  assert(value.contractVersion === REV2_MUSIC_PACKAGE_CONTRACT_VERSION, "rev2 package contractVersion must be 3");
  text(value.id, "rev2 package.id");
  assert(PACKAGE_PROFILES[value.id], `unsupported authored rev2 package ${value.id}`);
  text(value.title, "rev2 package.title");
  positive(value.durationBeats, "rev2 package.durationBeats");
  const manualTempo = validateManualTempoCapability(value.manualTempo);
  assert(manualTempo.audioStrategy === "event-timeline", "rev2 package must use event-timeline tempo");
  const timbres = validateTimbres(value.timbres);

  record(value.data, "rev2 package.data");
  const allowedDataKeys = new Set([...REQUIRED_DATA_KEYS, ...OPTIONAL_DATA_KEYS]);
  for (const key of Object.keys(value.data)) assert(allowedDataKeys.has(key), `rev2 package.data.${key} is not allowed`);
  for (const key of REQUIRED_DATA_KEYS) assert(Object.hasOwn(value.data, key), `rev2 package.data.${key} is required`);
  const data = Object.fromEntries(Object.entries(value.data).map(([key, reference]) => [
    key, validateDataReference(reference, `rev2 package.data.${key}`),
  ]));

  record(value.source, "rev2 package.source");
  const requiredSourceKeys = ["musicCommit", "packageManifestSha256", "sharedTimbreManifestSha256"];
  const allowedSourceKeys = new Set([...requiredSourceKeys, "runtimeAllowlistSha256"]);
  for (const key of Object.keys(value.source)) assert(allowedSourceKeys.has(key), `rev2 package.source.${key} is not allowed`);
  for (const key of requiredSourceKeys) assert(Object.hasOwn(value.source, key), `rev2 package.source.${key} is required`);
  text(value.source.musicCommit, "rev2 package.source.musicCommit");
  sha(value.source.packageManifestSha256, "rev2 package.source.packageManifestSha256");
  sha(value.source.sharedTimbreManifestSha256, "rev2 package.source.sharedTimbreManifestSha256");
  if (value.source.runtimeAllowlistSha256 !== undefined) sha(value.source.runtimeAllowlistSha256, "rev2 package.source.runtimeAllowlistSha256");
  record(value.rights, "rev2 package.rights");
  assert(Array.isArray(value.runtimeFiles) && value.runtimeFiles.length > 0, "rev2 package.runtimeFiles is empty");

  const paths = new Set();
  const runtimeFiles = value.runtimeFiles.map((item, index) => {
    const path = `rev2 package.runtimeFiles[${index}]`;
    record(item, path);
    exactKeys(item, ["path", "sha256", "bytes", "kind"], path);
    localPath(item.path, `${path}.path`);
    assert(!FORBIDDEN_RUNTIME_PATH.test(item.path), `${path}.path is forbidden in runtime`);
    sha(item.sha256, `${path}.sha256`);
    assert(Number.isInteger(item.bytes) && item.bytes > 0, `${path}.bytes must be positive`);
    assert(item.kind === "audio" || item.kind === "data", `${path}.kind must be audio or data`);
    assert(!paths.has(item.path), `${path}.path duplicates ${item.path}`);
    paths.add(item.path);
    return Object.freeze({ ...item });
  });
  for (const reference of Object.values(data)) {
    const file = runtimeFiles.find((item) => item.path === reference.url.replace(/^\.\//, ""));
    assert(file?.kind === "data" && file.sha256 === reference.sha256, `data reference ${reference.url} is not pinned by runtimeFiles`);
  }
  return Object.freeze({ ...value, manualTempo, timbres, data: Object.freeze(data), source: Object.freeze({ ...value.source }), runtimeFiles: Object.freeze(runtimeFiles) });
}

export function validateRev2HandoffData(manifest, { actions, accompaniment, instruments, harmonica, spatial }) {
  for (const [name, value] of Object.entries({ actions, accompaniment, instruments })) {
    record(value, name);
    assert(value.packageId === manifest.id, `${name}.packageId does not match manifest`);
  }
  assert(actions.schema === "r4d.music-performance.motif-actions.rev2", "unexpected motif action schema");
  assert(actions.gameActionCount === actions.actions?.length, "gameActionCount mismatch");
  assert(actions.normalTapReleaseControlsDuration === false, "normal taps must have musical release");
  assert(actions.specialHoldReleaseControlsDuration === true, "special holds must use input release");
  assert(actions.automaticSoloPlaybackAllowedInRuntime === false, "automatic solo playback is forbidden");
  assertTempoMatchesManifest(actions.manualTempoBpm, manifest.manualTempo);
  validateAuthoredActions(manifest.id, actions);

  assert(accompaniment.schema === "r4d.music-performance.accompaniment-events.rev2", "unexpected accompaniment schema");
  assert(accompaniment.arrangement?.containsSoloMelody === false, "accompaniment must exclude solo melody");
  assert(accompaniment.recommendedRuntime?.limiterRequired === false, "unexpected limiter requirement");
  for (const [track, notes] of Object.entries(accompaniment.tracks ?? {})) {
    assert(Array.isArray(notes) && notes.length > 0, `accompaniment track ${track} is empty`);
    assert(accompaniment.playback?.[track], `accompaniment playback ${track} is missing`);
    for (const [index, note] of notes.entries()) validateTimelineNote(note, `${track}[${index}]`);
  }

  assert(instruments.schema === "r4d.music-performance.instrument-map.rev2", "unexpected instrument schema");
  assert(instruments.allSourcesRealSampled === true, "rev2 instruments must be real samples");
  assert(instruments.oscillatorsOrGeneratedTones === false, "oscillator or generated tone is forbidden");
  const combinedInstruments = harmonica === undefined ? instruments : mergeSharedHarmonica(manifest, instruments, harmonica);
  for (const role of REQUIRED_ACCOMPANIMENT_ROLES) validateRole(role, combinedInstruments, manifest);
  for (const timbre of manifest.timbres) {
    validateRole(timbre.shortRole, combinedInstruments, manifest);
    validateRole(timbre.holdRole, combinedInstruments, manifest);
    for (const role of timbre.releaseSampleRoles) validateRole(role, combinedInstruments, manifest);
  }
  for (const id of ["articulated", "natural"]) {
    positive(combinedInstruments.releaseProfiles?.[id]?.gainRampSeconds, `release profile ${id}`);
    const releaseRole = combinedInstruments.releaseProfiles[id].harmonicaReleaseRole;
    if (releaseRole !== undefined) validateRole(releaseRole, combinedInstruments, manifest);
  }
  if (spatial !== undefined) validateSpatialProfile(spatial);
  return Object.freeze({
    actions: Object.freeze({ ...actions, actions: Object.freeze(actions.actions) }),
    accompaniment: Object.freeze(accompaniment), instruments: Object.freeze(combinedInstruments),
    timbres: manifest.timbres, spatial: spatial ? Object.freeze(spatial) : null,
  });
}

export function rev2SampleZones(instruments) {
  const unique = new Map();
  for (const zones of Object.values(instruments.roles)) for (const zone of zones) unique.set(zone.assetPath, zone);
  return Object.freeze([...unique.values()]);
}

function validateAuthoredActions(packageId, source) {
  const profile = PACKAGE_PROFILES[packageId];
  const actions = source.actions;
  assert(Array.isArray(actions) && actions.length === profile.actions, `${packageId} requires exactly ${profile.actions} authored actions`);
  assert(source.sourceSoloEventCount === profile.notes, `${packageId} source note count must be ${profile.notes}`);
  const ids = new Set();
  const handCounts = { left: 0, right: 0 };
  let noteCount = 0;
  for (const [index, action] of actions.entries()) {
    const path = `actions[${index}]`;
    const expectedId = `${profile.prefix}${String(index + 1).padStart(profile.pad, "0")}`;
    assert(action.id === expectedId, `${path}.id is not canonical`);
    assert(!ids.has(action.id), `${path}.id duplicates ${action.id}`);
    ids.add(action.id);
    assert(Number.isFinite(action.expectedBeat) && action.expectedBeat >= 0, `${path}.expectedBeat is invalid`);
    if (index > 0) assert(action.expectedBeat > actions[index - 1].expectedBeat, `${path}.expectedBeat is not increasing`);
    assert(action.lane === [1, 3, 2, 4][index % 4], `${path}.lane is not authored pattern`);
    const expectedHand = action.lane <= 2 ? "left" : "right";
    assert(action.hand === expectedHand, `${path}.hand disagrees with authored lane`);
    handCounts[action.hand] += 1;
    assert(action.type === (profile.holds.includes(action.id) ? "hold" : "motif"), `${path}.type is not canonical`);
    assert(action.scoreUnits === 1, `${path}.scoreUnits must stay one action`);
    text(action.triggerTiming, `${path}.triggerTiming`);
    text(action.missBehavior, `${path}.missBehavior`);
    assert(Array.isArray(action.notes) && action.notes.length > 0, `${path}.notes is empty`);
    if (action.type === "hold") assert(action.notes.length === 1, `${path}.hold must contain one note`);
    noteCount += action.notes.length;
    for (const [noteIndex, note] of action.notes.entries()) {
      validateActionNote(note, `${path}.notes[${noteIndex}]`);
      assert(noteIndex === 0 ? note.offsetBeats === 0 : note.offsetBeats > action.notes[noteIndex - 1].offsetBeats, `${path}.notes offsets are not increasing`);
      assert(note.articulation === (action.type === "hold" ? "hold" : "short"), `${path}.notes articulation mismatch`);
    }
    if (profile.mountainBeatGrid) assert(action.expectedBeat === index * 2, `${path}.expectedBeat is not canonical`);
    if (profile.adjacentHandsAlternate && index > 0) assert(action.hand !== actions[index - 1].hand, `${path}.hand does not alternate`);
  }
  assert(noteCount === profile.notes, `authored actions preserve ${noteCount} notes instead of ${profile.notes}`);
  assert(handCounts.left === profile.left && handCounts.right === profile.right, "authored hand counts are not canonical");
  assert(JSON.stringify(actions.filter((action) => action.type === "hold").map((action) => action.id)) === JSON.stringify(profile.holds), "authored hold IDs are not canonical");
  if (profile.deliberateRest) {
    assert(actions.some((action) => action.expectedBeat === profile.deliberateRest.fromBeat), "deliberate rest start is missing");
    assert(actions.some((action) => action.expectedBeat === profile.deliberateRest.toBeat), "deliberate rest return is missing");
    assert(!actions.some((action) => action.expectedBeat > profile.deliberateRest.fromBeat && action.expectedBeat < profile.deliberateRest.toBeat), "deliberate rest contains an authored action");
  }
}

function validateTimbres(value) {
  assert(Array.isArray(value) && value.length === 2, "rev2 package requires exactly two authored timbres");
  const ids = new Set();
  return Object.freeze(value.map((timbre, index) => {
    const path = `rev2 package.timbres[${index}]`;
    record(timbre, path);
    exactKeys(timbre, ["id", "label", "shortRole", "holdRole", "releaseSampleRoles", "license"], path);
    for (const key of ["id", "label", "shortRole", "holdRole", "license"]) text(timbre[key], `${path}.${key}`);
    assert(!ids.has(timbre.id), `${path}.id duplicates ${timbre.id}`);
    ids.add(timbre.id);
    assert(Array.isArray(timbre.releaseSampleRoles), `${path}.releaseSampleRoles must be an array`);
    for (const role of timbre.releaseSampleRoles) text(role, `${path}.releaseSampleRoles`);
    return Object.freeze({ ...timbre, releaseSampleRoles: Object.freeze([...timbre.releaseSampleRoles]) });
  }));
}

function mergeSharedHarmonica(manifest, instruments, harmonica) {
  record(harmonica, "harmonica");
  assert(harmonica.schema === "r4d.music-performance.shared-timbre-map.v1", "unexpected harmonica mapping schema");
  assert(harmonica.bundleId === "r4d-music-rev2-shared-harmonica-01", "unexpected harmonica bundle");
  assert(harmonica.compatiblePackageIds?.includes(manifest.id), "harmonica mapping does not authorize this package");
  const roles = { ...instruments.roles };
  for (const [role, zones] of Object.entries(harmonica.roles ?? {})) {
    assert(!roles[role], `harmonica role ${role} collides with package instruments`);
    roles[role] = zones;
  }
  const releaseProfiles = {};
  for (const id of ["articulated", "natural"]) releaseProfiles[id] = Object.freeze({ ...instruments.releaseProfiles[id], ...harmonica.releaseProfiles[id] });
  return Object.freeze({ ...instruments, roles: Object.freeze(roles), releaseProfiles: Object.freeze(releaseProfiles) });
}

function validateRole(role, instruments, manifest) {
  const zones = instruments.roles?.[role];
  assert(Array.isArray(zones) && zones.length > 0, `instrument role ${role} is empty`);
  for (const [index, zone] of zones.entries()) validateSampleZone(zone, `${role}[${index}]`, manifest);
}

function validateSpatialProfile(value) {
  record(value, "spatial");
  assert(value.schema === "r4d.music-performance.spatial-processing.v1", "unexpected spatial schema");
  assert(value.id === "moderate-early-reflections-native-webaudio-v1", "unexpected spatial profile");
  assert(String(value.engine).includes("no oscillator"), "spatial profile must not introduce a sound source");
  assert(value.routing?.dry?.gain === 0.9, "spatial dry gain mismatch");
  assert(value.routing?.earlyReflectionA?.gain === 0.1, "spatial reflection A mismatch");
  assert(value.routing?.earlyReflectionB?.gain === 0.07, "spatial reflection B mismatch");
  assert(value.routing?.wetBus?.gain === 0.92, "spatial wet bus mismatch");
  assert(value.toggle?.off?.dry === 1 && value.toggle?.off?.wet === 0, "spatial off contract mismatch");
  assert(value.toggle?.on?.dry === 0.9 && value.toggle?.on?.wet === 1, "spatial on contract mismatch");
}

function assertTempoMatchesManifest(sourceTempo, capability) {
  record(sourceTempo, "actions.manualTempoBpm");
  assert(sourceTempo.minimum === capability.minBpm, "action minimum BPM mismatch");
  assert(sourceTempo.maximum === capability.maxBpm, "action maximum BPM mismatch");
  assert(sourceTempo.default === capability.defaultBpm, "action default BPM mismatch");
  assert(sourceTempo.step === capability.stepBpm, "action BPM step mismatch");
}

function validateActionNote(note, path) {
  assert(Number.isInteger(note.midi) && note.midi >= 0 && note.midi <= 127, `${path}.midi is invalid`);
  text(note.note, `${path}.note`);
  assert(Number.isFinite(note.offsetBeats) && note.offsetBeats >= 0, `${path}.offsetBeats is invalid`);
  positive(note.durationBeats, `${path}.durationBeats`);
  assert(Number.isFinite(note.velocity) && note.velocity > 0 && note.velocity <= 1, `${path}.velocity is invalid`);
  assert(note.articulation === "short" || note.articulation === "hold", `${path}.articulation is invalid`);
}

function validateTimelineNote(note, path) {
  assert(Number.isInteger(note.midi) && note.midi >= 0 && note.midi <= 127, `${path}.midi is invalid`);
  assert(Number.isFinite(note.attackBeat) && note.attackBeat >= 0, `${path}.attackBeat is invalid`);
  positive(note.durationBeats, `${path}.durationBeats`);
  assert(Number.isFinite(note.velocity) && note.velocity > 0 && note.velocity <= 1, `${path}.velocity is invalid`);
}

function validateSampleZone(zone, path, manifest) {
  record(zone, path);
  assert(Number.isInteger(zone.rootMidi) && zone.rootMidi >= 0 && zone.rootMidi <= 127, `${path}.rootMidi is invalid`);
  localPath(zone.assetPath, `${path}.assetPath`);
  sha(zone.sha256, `${path}.sha256`);
  const pinned = manifest.runtimeFiles.find((item) => item.path === zone.assetPath);
  assert(pinned?.kind === "audio" && pinned.sha256 === zone.sha256, `${path}.assetPath is not runtime-authorized`);
}

function validateDataReference(value, path) {
  record(value, path);
  exactKeys(value, ["url", "sha256"], path);
  localPath(value.url, `${path}.url`);
  sha(value.sha256, `${path}.sha256`);
  return Object.freeze({ ...value });
}

function exactKeys(value, keys, path) {
  const allowed = new Set(keys);
  for (const key of Object.keys(value)) assert(allowed.has(key), `${path}.${key} is not allowed`);
  for (const key of keys) assert(Object.hasOwn(value, key), `${path}.${key} is required`);
}

function localPath(value, path) {
  text(value, path);
  assert(!value.includes("\\"), `${path} must use URL slashes`);
  assert(!value.startsWith("/") && !value.includes("..") && !/^[a-z]+:/i.test(value), `${path} must be local`);
}

function sha(value, path) { assert(typeof value === "string" && SHA256.test(value), `${path} must be lowercase SHA-256`); }
function text(value, path) { assert(typeof value === "string" && value.trim(), `${path} must be non-empty text`); }
function positive(value, path) { assert(Number.isFinite(value) && value > 0, `${path} must be positive`); }
function record(value, path) { assert(value && typeof value === "object" && !Array.isArray(value), `${path} must be an object`); }
function assert(condition, message) { if (!condition) throw new Rev2PackageError(message); }
