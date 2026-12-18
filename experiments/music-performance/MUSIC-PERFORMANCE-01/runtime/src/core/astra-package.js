import { AuthoredTempoMap, validateAuthoredTempoMap } from "./authored-tempo-map.js";
import { REV5_ASTRA_PACKAGE_IDS, REV5_DEFAULT_PACKAGE_ID } from "./rev5-levels.js";

export const ASTRA_RUNTIME_PACKAGE_SCHEMA = "r4d.music-performance.astra-runtime-package.rev5";
export const ASTRA_PHRASE_CONTRACT = Object.freeze({
  trigger: "trusted-input-immediate",
  internalTiming: "relative-to-actual-input-no-catch-up",
  shortReleaseControlsDuration: false,
  holdReleaseControlsDuration: true,
  missBehavior: "silent-no-queue",
});

const SHA256 = /^[a-f0-9]{64}$/;
const PRIVATE_OR_SOURCE_PATH = /(?:^|\/)(?:source|sources|private|project|bank|qa-reference)(?:\/|$)|\.(?:zip|flac|sf2)$/i;
const NON_PUBLIC_AUDIO_PATH = /\.(?:wav|ogg)$/i;

export function validateAstraRuntimePackage(value) {
  record(value, "Astra package");
  exactKeys(value, [
    "schema", "packageId", "title", "durationBeats", "manualTempo", "tempoMap", "roles", "phraseContract",
    "actions", "backingEvents", "preview", "runtimeFiles", "soundProvenance", "handoff",
  ], "Astra package");
  assert(value.schema === ASTRA_RUNTIME_PACKAGE_SCHEMA, "unsupported Astra runtime package schema");
  assert(REV5_ASTRA_PACKAGE_IDS.includes(value.packageId), "Astra package id is not registered for rev5");
  text(value.title, "Astra package.title");
  positive(value.durationBeats, "Astra package.durationBeats");

  const tempoMap = validateAuthoredTempoMap(value.tempoMap);
  assert(tempoMap.durationBeats === value.durationBeats, "Astra package duration disagrees with its tempo map");
  const manualTempo = validateManualTempo(value.manualTempo, tempoMap.referenceBpm);
  validatePhraseContract(value.phraseContract);
  const roles = validateRoles(value.roles);
  const soundProvenance = validateSoundProvenance(value.soundProvenance);
  const handoff = validateHandoff(value.handoff);
  const runtimeFiles = validateRuntimeFiles(value.runtimeFiles, value.packageId, soundProvenance.privateLocalOverlay);
  const actions = validateActions(value.actions, value.durationBeats, roles.player, runtimeFiles);
  const backingEvents = validateBacking(value.backingEvents, value.durationBeats, roles.backing, runtimeFiles);
  const preview = validatePreview(value.preview, value.durationBeats, runtimeFiles);

  return Object.freeze({
    ...value,
    manualTempo,
    tempoMap,
    roles,
    actions,
    backingEvents,
    preview,
    runtimeFiles,
    phraseContract: ASTRA_PHRASE_CONTRACT,
    soundProvenance,
    handoff,
  });
}

export function adaptShchedrykRuntimeHandoff(value) {
  const packageData = validateAstraRuntimePackage(value);
  assert(packageData.packageId === REV5_DEFAULT_PACKAGE_ID, "Shchedryk adapter only accepts the registered Shchedryk package");
  return Object.freeze({
    id: packageData.packageId,
    title: packageData.title,
    durationBeats: packageData.durationBeats,
    manualTempo: packageData.manualTempo,
    tempoMap: new AuthoredTempoMap(packageData.tempoMap),
    actions: packageData.actions,
    backingEvents: packageData.backingEvents,
    preview: packageData.preview,
    runtimeFiles: packageData.runtimeFiles,
    roles: packageData.roles,
    soundProvenance: packageData.soundProvenance,
  });
}

export function buildTriggeredPhraseSchedule(action, {
  tempoMap,
  tapAudioTime,
  manualBpm,
  phraseSourceOffsetSeconds = 0,
  playedNoteIds = [],
} = {}) {
  record(action, "action");
  const map = tempoMap instanceof AuthoredTempoMap ? tempoMap : new AuthoredTempoMap(tempoMap);
  finite(tapAudioTime, "tap audio time");
  positive(manualBpm, "manual BPM");
  finite(phraseSourceOffsetSeconds, "phrase source offset");
  assert(phraseSourceOffsetSeconds >= 0, "phrase source offset must be non-negative");
  const scale = manualBpm / map.referenceBpm;
  const played = new Set(playedNoteIds);
  const actionSourceSeconds = map.sourceSecondsAtBeat(action.expectedBeat);
  const schedule = [];
  for (const note of action.notes) {
    if (played.has(note.id)) continue;
    const noteSourceOffset = map.sourceSecondsAtBeat(action.expectedBeat + note.offsetBeats) - actionSourceSeconds;
    if (noteSourceOffset < phraseSourceOffsetSeconds - 1e-9) continue;
    const durationSourceSeconds = map.sourceDurationSeconds(
      action.expectedBeat + note.offsetBeats,
      action.expectedBeat + note.offsetBeats + note.durationBeats,
    );
    schedule.push(Object.freeze({
      noteId: note.id,
      roleId: note.roleId,
      assetId: note.assetId,
      attackAudioTime: tapAudioTime + (noteSourceOffset - phraseSourceOffsetSeconds) / scale,
      durationSeconds: action.type === "hold" ? null : durationSourceSeconds / scale,
      releaseControlled: action.type === "hold",
      velocity: note.velocity,
    }));
  }
  return Object.freeze(schedule);
}

function validateManualTempo(value, referenceBpm) {
  record(value, "Astra package.manualTempo");
  exactKeys(value, ["minBpm", "maxBpm", "stepBpm", "defaultBpm", "preservesPitch", "scalesAuthoredTempoMap", "lockedToAuthoredMap"], "Astra package.manualTempo");
  for (const key of ["minBpm", "maxBpm", "stepBpm", "defaultBpm"]) positive(value[key], `Astra package.manualTempo.${key}`);
  if (value.lockedToAuthoredMap) assert(value.minBpm === value.maxBpm, "locked Astra tempo must expose one authored value");
  else assert(value.minBpm < value.maxBpm, "Astra manual BPM range is empty");
  assert(value.defaultBpm >= value.minBpm && value.defaultBpm <= value.maxBpm, "Astra default BPM is outside its range");
  assert(value.defaultBpm === referenceBpm, "Astra default BPM must represent the authored 100% tempo map");
  assert(value.preservesPitch === true, "Astra manual tempo must preserve pitch");
  assert(value.scalesAuthoredTempoMap === true, "Astra manual tempo must scale rather than replace the authored map");
  return Object.freeze({ ...value, lockedToAuthoredMap: Boolean(value.lockedToAuthoredMap) });
}

function validatePhraseContract(value) {
  record(value, "Astra package.phraseContract");
  exactKeys(value, Object.keys(ASTRA_PHRASE_CONTRACT), "Astra package.phraseContract");
  for (const [key, expected] of Object.entries(ASTRA_PHRASE_CONTRACT)) {
    assert(value[key] === expected, `Astra phrase contract ${key} is invalid`);
  }
}

function validateRoles(value) {
  record(value, "Astra package.roles");
  exactKeys(value, ["player", "backing", "backingContainsPlayerRole", "automaticPlayerRole"], "Astra package.roles");
  const player = stringList(value.player, "Astra package.roles.player");
  const backing = stringList(value.backing, "Astra package.roles.backing");
  assert(value.backingContainsPlayerRole === false, "Astra backing must exclude the player's role");
  assert(value.automaticPlayerRole === false, "Astra runtime must not autoplay the player's role");
  assert(player.every((role) => !backing.includes(role)), "Astra player and backing roles must be disjoint");
  return Object.freeze({ player, backing, backingContainsPlayerRole: false, automaticPlayerRole: false });
}

function validateActions(value, durationBeats, playerRoles, runtimeFiles) {
  assert(Array.isArray(value) && value.length > 0, "Astra package.actions must not be empty");
  const ids = new Set();
  const simultaneousHands = new Set();
  return Object.freeze(value.map((action, index) => {
    const path = `Astra package.actions[${index}]`;
    record(action, path);
    exactKeys(action, ["id", "expectedBeat", "lane", "hand", "type", "missBehavior", "notes"], path);
    text(action.id, `${path}.id`);
    assert(!ids.has(action.id), `${path}.id is duplicated`);
    ids.add(action.id);
    finite(action.expectedBeat, `${path}.expectedBeat`);
    assert(action.expectedBeat >= 0 && action.expectedBeat <= durationBeats, `${path}.expectedBeat is outside the performance`);
    assert(Number.isInteger(action.lane) && action.lane >= 1 && action.lane <= 4, `${path}.lane must be 1..4`);
    const expectedHand = action.lane <= 2 ? "left" : "right";
    assert(action.hand === expectedHand, `${path}.hand disagrees with its lane`);
    assert(action.type === "motif" || action.type === "hold", `${path}.type must be motif or hold`);
    assert(action.missBehavior === ASTRA_PHRASE_CONTRACT.missBehavior, `${path} must stay silent and unqueued when missed`);
    const handAtBeat = `${action.expectedBeat}:${action.hand}`;
    assert(!simultaneousHands.has(handAtBeat), `${path} creates two simultaneous actions for one hand`);
    simultaneousHands.add(handAtBeat);
    assert(Array.isArray(action.notes) && action.notes.length > 0, `${path}.notes must not be empty`);
    if (action.type === "hold") assert(action.notes.length === 1, `${path}.hold must contain one release-controlled note`);
    let previousOffset = -1;
    const notes = action.notes.map((note, noteIndex) => {
      const notePath = `${path}.notes[${noteIndex}]`;
      record(note, notePath);
      allowedKeys(note, [
        "id", "roleId", "assetId", "offsetBeats", "durationBeats", "velocity",
        "phraseClip", "clipLeadingSeconds", "internalEvents",
      ], notePath);
      for (const required of ["id", "roleId", "assetId", "offsetBeats", "durationBeats", "velocity"]) {
        assert(Object.hasOwn(note, required), `${notePath}.${required} is required`);
      }
      text(note.id, `${notePath}.id`);
      assert(playerRoles.includes(note.roleId), `${notePath}.roleId is not an authored player role`);
      assert(runtimeFiles.some((file) => file.id === note.assetId && file.kind === "audio"), `${notePath}.assetId is not an allowed audio file`);
      finite(note.offsetBeats, `${notePath}.offsetBeats`);
      assert(note.offsetBeats >= 0 && note.offsetBeats > previousOffset, `${notePath}.offsetBeats must increase`);
      if (noteIndex === 0) assert(note.offsetBeats === 0, `${path} first attack must occur on the trusted tap`);
      previousOffset = note.offsetBeats;
      positive(note.durationBeats, `${notePath}.durationBeats`);
      assert(action.expectedBeat + note.offsetBeats + note.durationBeats <= durationBeats + 1e-9, `${notePath} extends past the performance`);
      assert(Number.isFinite(note.velocity) && note.velocity > 0 && note.velocity <= 1, `${notePath}.velocity must be 0..1`);
      if (note.phraseClip !== undefined) assert(note.phraseClip === true, `${notePath}.phraseClip must be true when present`);
      if (note.phraseClip) {
        finite(note.clipLeadingSeconds, `${notePath}.clipLeadingSeconds`);
        assert(note.clipLeadingSeconds >= 0, `${notePath}.clipLeadingSeconds must be non-negative`);
        assert(Array.isArray(note.internalEvents) && note.internalEvents.length > 0, `${notePath}.internalEvents must not be empty`);
        for (const [eventIndex, event] of note.internalEvents.entries()) validateInternalEvent(event, `${notePath}.internalEvents[${eventIndex}]`);
      }
      return Object.freeze({
        ...note,
        ...(note.internalEvents ? { internalEvents: Object.freeze(note.internalEvents.map((event) => Object.freeze({ ...event }))) } : {}),
      });
    });
    return Object.freeze({ ...action, notes: Object.freeze(notes) });
  }));
}

function validateBacking(value, durationBeats, backingRoles, runtimeFiles) {
  assert(Array.isArray(value) && value.length > 0, "Astra package.backingEvents must not be empty");
  return Object.freeze(value.map((event, index) => {
    const path = `Astra package.backingEvents[${index}]`;
    record(event, path);
    exactKeys(event, ["id", "roleId", "assetId", "attackBeat", "durationBeats", "gain"], path);
    text(event.id, `${path}.id`);
    assert(backingRoles.includes(event.roleId), `${path}.roleId is not an authored backing role`);
    assert(runtimeFiles.some((file) => file.id === event.assetId && file.kind === "audio"), `${path}.assetId is not an allowed audio file`);
    finite(event.attackBeat, `${path}.attackBeat`);
    positive(event.durationBeats, `${path}.durationBeats`);
    assert(event.attackBeat >= 0 && event.attackBeat + event.durationBeats <= durationBeats + 1e-9, `${path} is outside the performance`);
    assert(Number.isFinite(event.gain) && event.gain >= 0 && event.gain <= 2, `${path}.gain must be 0..2`);
    return Object.freeze({ ...event });
  }));
}

function validatePreview(value, durationBeats, runtimeFiles) {
  record(value, "Astra package.preview");
  exactKeys(value, ["startBeat", "durationBeats", "referenceAssetId", "modes", "alignedFromSamePosition", "separateTransport"], "Astra package.preview");
  finite(value.startBeat, "Astra package.preview.startBeat");
  positive(value.durationBeats, "Astra package.preview.durationBeats");
  assert(value.startBeat >= 0 && value.startBeat + value.durationBeats <= durationBeats, "Astra preview is outside the performance");
  assert(runtimeFiles.some((file) => file.id === value.referenceAssetId && file.kind === "audio"), "Astra preview reference is not allowed");
  assert(Array.isArray(value.modes) && JSON.stringify(value.modes) === JSON.stringify(["reference", "solo", "backing", "together"]), "Astra preview must expose aligned reference/solo/backing/together modes");
  assert(value.alignedFromSamePosition === true, "Astra preview modes must share one musical position");
  assert(value.separateTransport === true, "Astra preview must not advance gameplay clocks");
  return Object.freeze({ ...value, modes: Object.freeze([...value.modes]) });
}

function validateRuntimeFiles(value, packageId, privateLocalOverlay) {
  assert(Array.isArray(value) && value.length > 0, "Astra package.runtimeFiles must not be empty");
  const ids = new Set();
  const paths = new Set();
  return Object.freeze(value.map((file, index) => {
    const path = `Astra package.runtimeFiles[${index}]`;
    record(file, path);
    exactKeys(file, ["id", "path", "sha256", "bytes", "kind"], path);
    text(file.id, `${path}.id`);
    assert(!ids.has(file.id), `${path}.id is duplicated`);
    ids.add(file.id);
    text(file.path, `${path}.path`);
    assert(file.path.startsWith(`assets/audio/${packageId}/`), `${path}.path must stay inside its runtime package`);
    assert(!file.path.includes("\\") && !file.path.includes("..") && !PRIVATE_OR_SOURCE_PATH.test(file.path), `${path}.path contains a private or source asset`);
    assert(privateLocalOverlay || !NON_PUBLIC_AUDIO_PATH.test(file.path), `${path}.path is not a public web-ready asset`);
    assert(!paths.has(file.path), `${path}.path is duplicated`);
    paths.add(file.path);
    assert(SHA256.test(file.sha256), `${path}.sha256 must be lowercase SHA-256`);
    assert(Number.isInteger(file.bytes) && file.bytes > 0, `${path}.bytes must be positive`);
    assert(file.kind === "audio" || file.kind === "data", `${path}.kind must be audio or data`);
    if (file.kind === "audio") {
      const allowedAudio = file.path.endsWith(".mp3") || (privateLocalOverlay && file.path.endsWith(".wav"));
      assert(allowedAudio, `${path} audio must be MP3, or exact WAV inside the private local overlay`);
    }
    if (file.kind === "data") assert(file.path.endsWith(".json"), `${path} data must be JSON`);
    return Object.freeze({ ...file });
  }));
}

function validateSoundProvenance(value) {
  record(value, "Astra package.soundProvenance");
  exactKeys(value, ["origin", "oscillatorsOrGeneratedTones", "sourceArchivesPublished", "privateLocalOverlay"], "Astra package.soundProvenance");
  assert(value.origin === "authored-astra-arrangement", "Astra runtime sound must come from the authored arrangement");
  assert(value.oscillatorsOrGeneratedTones === false, "technical tones are not product sound");
  assert(value.sourceArchivesPublished === false, "private Astra source archives must not enter the webroot");
  return Object.freeze({ ...value, privateLocalOverlay: Boolean(value.privateLocalOverlay) });
}

function validateHandoff(value) {
  record(value, "Astra package.handoff");
  if (value.kind === "risk-slice") {
    exactKeys(value, ["kind", "musicCommit", "sourcePackageId", "riskGateSha256", "scoreSha256", "windowSeconds"], "Astra package.handoff");
    assert(value.musicCommit === "12241c2e49416b0e9bd5591345baf8dafce73bd7", "Astra risk package must pin the exact Music handoff commit");
    assert(value.sourcePackageId === "music-rev5-astra-shchedryk-industrial-risk-v001", "unexpected private Shchedryk source package");
    assert(SHA256.test(value.riskGateSha256), "Astra handoff risk gate SHA-256 is invalid");
    assert(SHA256.test(value.scoreSha256), "Astra handoff score SHA-256 is invalid");
    assert(Array.isArray(value.windowSeconds) && value.windowSeconds.length === 2, "Astra handoff window must contain start/end seconds");
    finite(value.windowSeconds[0], "Astra handoff window start");
    finite(value.windowSeconds[1], "Astra handoff window end");
    assert(value.windowSeconds[0] >= 0 && value.windowSeconds[1] > value.windowSeconds[0], "Astra handoff window is invalid");
    return Object.freeze({ ...value, windowSeconds: Object.freeze([...value.windowSeconds]) });
  }
  if (value.kind === "public-derivative") {
    exactKeys(value, [
      "kind", "collectionId", "rightsScope", "allowlistSha256", "catalogSha256", "validationSha256",
      "publicPackageManifestSha256", "durationSeconds", "sourceLeadSeconds", "phraseCount", "roleEventCount", "anchors",
    ], "Astra package.handoff");
    assert(value.collectionId === "r4d-music-astra-v009-audio-01", "public Astra collection id changed");
    assert(value.rightsScope === "open-review-exact-six-astra-masters-and-runtime-derivatives-only", "public Astra rights scope changed");
    for (const key of ["allowlistSha256", "catalogSha256", "validationSha256", "publicPackageManifestSha256"]) {
      assert(SHA256.test(value[key]), `public Astra handoff ${key} is invalid`);
    }
    positive(value.durationSeconds, "public Astra handoff durationSeconds");
    finite(value.sourceLeadSeconds, "public Astra handoff sourceLeadSeconds");
    assert(value.sourceLeadSeconds >= 0, "public Astra source lead must be non-negative");
    assert(Number.isInteger(value.phraseCount) && value.phraseCount > 0, "public Astra phraseCount is invalid");
    assert(Number.isInteger(value.roleEventCount) && value.roleEventCount >= value.phraseCount, "public Astra roleEventCount is invalid");
    return Object.freeze({ ...value, anchors: stringList(value.anchors, "public Astra handoff anchors") });
  }
  assert(value.kind === "full-package", "Astra handoff kind is invalid");
  exactKeys(value, [
    "kind", "musicCommit", "collectionId", "aggregateManifestSha256", "validationSha256",
    "sourcePackageId", "packageManifestSha256", "scoreSha256", "durationSeconds",
    "sourceLeadSeconds", "phraseCount", "roleEventCount", "anchors",
  ], "Astra package.handoff");
  assert(value.musicCommit === "2378350b5c41ebfcea158015f5b34dec1805379a", "full Astra package must pin the exact Music handoff commit");
  assert(value.collectionId === "music-rev5-astra-full-six-v001", "full Astra collection id changed");
  for (const key of ["aggregateManifestSha256", "validationSha256", "packageManifestSha256", "scoreSha256"]) {
    assert(SHA256.test(value[key]), `Astra handoff ${key} is invalid`);
  }
  text(value.sourcePackageId, "Astra handoff sourcePackageId");
  positive(value.durationSeconds, "Astra handoff durationSeconds");
  finite(value.sourceLeadSeconds, "Astra handoff sourceLeadSeconds");
  assert(value.sourceLeadSeconds >= 0, "Astra handoff sourceLeadSeconds must be non-negative");
  assert(Number.isInteger(value.phraseCount) && value.phraseCount > 0, "Astra handoff phraseCount is invalid");
  assert(Number.isInteger(value.roleEventCount) && value.roleEventCount >= value.phraseCount, "Astra handoff roleEventCount is invalid");
  const anchors = stringList(value.anchors, "Astra handoff anchors");
  return Object.freeze({ ...value, anchors });
}

function validateInternalEvent(value, path) {
  record(value, path);
  exactKeys(value, ["track", "relativeAttackSeconds", "durationSeconds", "midi", "velocity"], path);
  text(value.track, `${path}.track`);
  finite(value.relativeAttackSeconds, `${path}.relativeAttackSeconds`);
  positive(value.durationSeconds, `${path}.durationSeconds`);
  assert(value.relativeAttackSeconds >= 0, `${path}.relativeAttackSeconds must be non-negative`);
  assert(Number.isInteger(value.midi) && value.midi >= 0 && value.midi <= 127, `${path}.midi is invalid`);
  assert(Number.isInteger(value.velocity) && value.velocity > 0 && value.velocity <= 127, `${path}.velocity is invalid`);
}

function stringList(value, path) {
  assert(Array.isArray(value) && value.length > 0, `${path} must not be empty`);
  const result = [...new Set(value)];
  assert(result.length === value.length, `${path} contains duplicates`);
  for (const item of result) text(item, path);
  return Object.freeze(result);
}

function exactKeys(value, keys, path) {
  const expected = new Set(keys);
  for (const key of Object.keys(value)) assert(expected.has(key), `${path}.${key} is not allowed`);
  for (const key of keys) assert(Object.hasOwn(value, key), `${path}.${key} is required`);
}

function allowedKeys(value, keys, path) {
  const allowed = new Set(keys);
  for (const key of Object.keys(value)) assert(allowed.has(key), `${path}.${key} is not allowed`);
}

function record(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${name} must be an object`);
}

function text(value, name) { assert(typeof value === "string" && value.trim(), `${name} must be non-empty text`); }
function finite(value, name) { assert(Number.isFinite(value), `${name} must be finite`); }
function positive(value, name) { finite(value, name); assert(value > 0, `${name} must be positive`); }
function assert(condition, message) { if (!condition) throw new Error(message); }
