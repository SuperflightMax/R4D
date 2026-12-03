import { validateManualTempoCapability } from "./tempo-control.js";

export const REV2_MUSIC_PACKAGE_CONTRACT_VERSION = 3;

const SHA256 = /^[a-f0-9]{64}$/;
const REQUIRED_DATA_KEYS = Object.freeze(["actions", "accompaniment", "instruments"]);
const REQUIRED_ROLES = Object.freeze([
  "soloShort",
  "soloHold",
  "celloSpiccato",
  "celloSustain",
  "piano",
  "timpani",
]);
const FORBIDDEN_RUNTIME_PATH = /(?:^|\/)(?:qa-reference-only|renders?|source)(?:\/|$)|\.(?:wav|ogg)$/i;

export class Rev2PackageError extends Error {
  constructor(message) {
    super(message);
    this.name = "Rev2PackageError";
  }
}

export function validateRev2RuntimeManifest(value) {
  record(value, "rev2 package");
  exactKeys(
    value,
    [
      "contractVersion",
      "id",
      "title",
      "durationBeats",
      "manualTempo",
      "data",
      "source",
      "rights",
      "runtimeFiles",
    ],
    "rev2 package",
  );
  assert(value.contractVersion === REV2_MUSIC_PACKAGE_CONTRACT_VERSION, "rev2 package contractVersion must be 3");
  text(value.id, "rev2 package.id");
  text(value.title, "rev2 package.title");
  positive(value.durationBeats, "rev2 package.durationBeats");
  const manualTempo = validateManualTempoCapability(value.manualTempo);
  assert(manualTempo.audioStrategy === "event-timeline", "rev2 package must use event-timeline tempo");

  record(value.data, "rev2 package.data");
  exactKeys(value.data, REQUIRED_DATA_KEYS, "rev2 package.data");
  const data = Object.fromEntries(
    REQUIRED_DATA_KEYS.map((key) => [key, validateDataReference(value.data[key], `rev2 package.data.${key}`)]),
  );

  record(value.source, "rev2 package.source");
  exactKeys(value.source, ["musicCommit", "packageManifestSha256"], "rev2 package.source");
  sha(value.source.packageManifestSha256, "rev2 package.source.packageManifestSha256");
  text(value.source.musicCommit, "rev2 package.source.musicCommit");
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
    assert(file?.sha256 === reference.sha256, `data reference ${reference.url} is not pinned by runtimeFiles`);
  }

  return Object.freeze({
    ...value,
    manualTempo,
    data: Object.freeze(data),
    runtimeFiles: Object.freeze(runtimeFiles),
  });
}

export function validateRev2HandoffData(manifest, { actions, accompaniment, instruments }) {
  for (const [name, value] of Object.entries({ actions, accompaniment, instruments })) {
    record(value, name);
    assert(value.packageId === manifest.id, `${name}.packageId does not match manifest`);
  }

  assert(actions.schema === "r4d.music-performance.motif-actions.rev2", "unexpected motif action schema");
  assert(actions.gameActionCount === actions.actions?.length, "gameActionCount mismatch");
  assert(actions.sourceSoloEventCount === 76, "Mountain King source note count must be 76");
  assert(actions.normalTapReleaseControlsDuration === false, "normal taps must have musical release");
  assert(actions.specialHoldReleaseControlsDuration === true, "special holds must use input release");
  assert(actions.automaticSoloPlaybackAllowedInRuntime === false, "automatic solo playback is forbidden");
  validateAuthoredActions(actions.actions);

  assert(
    accompaniment.schema === "r4d.music-performance.accompaniment-events.rev2",
    "unexpected accompaniment schema",
  );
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
  for (const role of REQUIRED_ROLES) {
    const zones = instruments.roles?.[role];
    assert(Array.isArray(zones) && zones.length > 0, `instrument role ${role} is empty`);
    for (const [index, zone] of zones.entries()) validateSampleZone(zone, `${role}[${index}]`, manifest);
  }
  for (const id of ["articulated", "natural"]) {
    positive(instruments.releaseProfiles?.[id]?.gainRampSeconds, `release profile ${id}`);
  }

  return Object.freeze({
    actions: Object.freeze({ ...actions, actions: Object.freeze(actions.actions) }),
    accompaniment: Object.freeze(accompaniment),
    instruments: Object.freeze(instruments),
  });
}

export function rev2SampleZones(instruments) {
  const unique = new Map();
  for (const zones of Object.values(instruments.roles)) {
    for (const zone of zones) unique.set(zone.assetPath, zone);
  }
  return Object.freeze([...unique.values()]);
}

function validateAuthoredActions(actions) {
  assert(Array.isArray(actions) && actions.length === 24, "Mountain King requires exactly 24 authored actions");
  const ids = new Set();
  let noteCount = 0;
  const lanePattern = [1, 3, 2, 4];
  for (const [index, action] of actions.entries()) {
    const path = `actions[${index}]`;
    assert(action.id === `mk-action-${String(index + 1).padStart(2, "0")}`, `${path}.id is not canonical`);
    assert(!ids.has(action.id), `${path}.id duplicates ${action.id}`);
    ids.add(action.id);
    assert(action.expectedBeat === index * 2, `${path}.expectedBeat is not canonical`);
    assert(action.lane === lanePattern[index % lanePattern.length], `${path}.lane is not authored pattern`);
    const expectedHand = action.lane <= 2 ? "left" : "right";
    assert(action.hand === expectedHand, `${path}.hand disagrees with authored lane`);
    const expectedType = [8, 16, 24].includes(index + 1) ? "hold" : "motif";
    assert(action.type === expectedType, `${path}.type is not canonical`);
    assert(Array.isArray(action.notes) && action.notes.length > 0, `${path}.notes is empty`);
    noteCount += action.notes.length;
    for (const [noteIndex, note] of action.notes.entries()) {
      validateActionNote(note, `${path}.notes[${noteIndex}]`);
      assert(noteIndex === 0 ? note.offsetBeats === 0 : note.offsetBeats > action.notes[noteIndex - 1].offsetBeats, `${path}.notes offsets are not increasing`);
      assert(note.articulation === (action.type === "hold" ? "hold" : "short"), `${path}.notes articulation mismatch`);
    }
  }
  assert(noteCount === 76, `authored actions preserve ${noteCount} notes instead of 76`);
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

function sha(value, path) {
  assert(typeof value === "string" && SHA256.test(value), `${path} must be lowercase SHA-256`);
}

function text(value, path) {
  assert(typeof value === "string" && value.trim(), `${path} must be non-empty text`);
}

function positive(value, path) {
  assert(Number.isFinite(value) && value > 0, `${path} must be positive`);
}

function record(value, path) {
  assert(value && typeof value === "object" && !Array.isArray(value), `${path} must be an object`);
}

function assert(condition, message) {
  if (!condition) throw new Rev2PackageError(message);
}
