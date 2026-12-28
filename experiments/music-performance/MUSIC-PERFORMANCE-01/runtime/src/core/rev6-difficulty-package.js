import {
  DIFFICULTY_CALIBRATION_SCHEMA,
  validateDifficultyCalibration,
  validateDifficultyState,
} from "./difficulty.js";
import { PERFORMANCE_EVENT_CONTRACT_VERSION, validatePerformancePlan } from "./performance-events.js";

export const REV6_DIFFICULTY_COLLECTION_META = "r4d-rev6-difficulty-collection";
export const REV6_DIFFICULTY_COLLECTION_SCHEMA = "r4d.music-performance.rev6-difficulty-collection.v1";
export const REV6_DIFFICULTY_LEVEL_SCHEMA = "r4d.music-performance.rev6-difficulty-level.v1";
export const REV6_DIFFICULTY_ADAPTER_VERSION = "rev6-difficulty-v003-adapter-1";

const EPSILON = 1e-9;
const EXPECTED_PACKAGE_IDS = Object.freeze([
  "r4d-music-shchedryk-industrial-rev5-01",
  "r4d-music-jingle-western-rev5-01",
  "r4d-music-mozart-power-rev5-01",
  "r4d-music-mozart-orchestra-rev5-01",
  "r4d-music-jingle-swing-rev5-01",
  "r4d-music-dog-waltz-polka-rev5-01",
  "r4d-music-mountain-king-rev2-slice-01",
  "r4d-music-rondo-alla-turca-rev2-01",
  "r4d-music-wellerman-rev2-01",
]);

export class Rev6DifficultyConflictError extends Error {
  constructor(message, { values, proposal, facts }) {
    super(message);
    this.name = "Rev6DifficultyConflictError";
    this.values = Object.freeze({ ...values });
    this.proposal = Object.freeze({ ...proposal });
    this.facts = Object.freeze({ ...facts });
  }
}

export async function loadRev6DifficultyCollection({ url, fetchImpl = globalThis.fetch.bind(globalThis), cryptoImpl = globalThis.crypto }) {
  if (!url) return null;
  const collectionUrl = new URL(url, globalThis.location?.href ?? "https://r4d.invalid/");
  const collection = await fetchJsonWithHash(collectionUrl, null, fetchImpl, cryptoImpl);
  validateCollection(collection);
  const levels = new Map();
  for (const entry of collection.levels) {
    const manifestUrl = new URL(entry.manifestRelativePath, collectionUrl);
    const manifest = await fetchJsonWithHash(manifestUrl, entry.manifestSha256, fetchImpl, cryptoImpl);
    validateLevelManifest(manifest, entry);
    levels.set(runtimePackageId(manifest), Object.freeze({
      collectionEntry: Object.freeze({ ...entry }),
      manifest,
      manifestUrl: manifestUrl.href,
    }));
  }
  const actual = [...levels.keys()].sort();
  const expected = [...EXPECTED_PACKAGE_IDS].sort();
  if (actual.join("\n") !== expected.join("\n")) throw new Error("rev6 collection must map exactly nine stable runtime package IDs");
  return Object.freeze({ collection: Object.freeze(collection), collectionUrl: collectionUrl.href, levels });
}

export function createRev6DifficultyCalibration(levelManifest, catalogEntry) {
  const manifest = validateLevelManifest(levelManifest);
  const packageId = runtimePackageId(manifest);
  if (catalogEntry?.id && catalogEntry.id !== packageId) throw new Error("rev6 calibration package identity does not match catalog");
  const frequencyLevels = manifest.frequencyLevels.map((entry) => {
    const actionIds = flattenActionPlan(entry.actionPlan);
    return Object.freeze({
      level: entry.level,
      momentIds: Object.freeze(actionIds.map((id) => canonicalMomentId(manifest, id))),
      momentsPerMinute: frequencyRate(manifest, actionIds),
    });
  });
  const fingerWorkLevels = manifest.coordinationLevels.map((coordination) => Object.freeze({
    level: coordination.level,
    layouts: Object.freeze(manifest.frequencyLevels.map((frequency) => Object.freeze({
      frequencyLevel: frequency.level,
      moments: Object.freeze(buildFingerMoments(manifest, frequency, coordination)),
    }))),
  }));
  const tempoLevels = manifest.tempoLevels.map((entry) => Object.freeze({
    level: entry.level,
    authoredTempoScale: tempoScale(entry, manifest),
    preservesPitch: true,
    preservesLayout: true,
    scalesAuthoredTempoMap: true,
  }));
  return validateDifficultyCalibration({
    schema: DIFFICULTY_CALIBRATION_SCHEMA,
    calibrationId: manifest.calibrationId,
    packageId,
    packageVersion: catalogEntry?.manifestSha256 ?? manifest.sourcePackageSha256 ?? manifest.sourceMotifEventsSha256,
    frequencyLevels,
    fingerWorkLevels,
    tempoLevels,
  });
}

export function resolveRev6Difficulty(levelManifest, catalogEntry, stateValue) {
  const manifest = validateLevelManifest(levelManifest);
  const state = validateDifficultyState(stateValue);
  const calibration = createRev6DifficultyCalibration(manifest, catalogEntry);
  if (state.calibrationId !== manifest.calibrationId) throw new Error("difficulty state belongs to a different calibration");
  const frequency = manifest.frequencyLevels[state.values.frequency - 1];
  const coordination = manifest.coordinationLevels[state.values.fingerWork - 1];
  const tempo = manifest.tempoLevels[state.values.tempo - 1];
  const directMoments = new Set(flattenActionPlan(frequency.actionPlan).map((id) => directMomentId(manifest, id)).filter(Boolean));
  const requestedPairs = manifest.pairCandidates.filter((pair) => coordination.enabledPairCandidateIds.includes(pair.id));
  const availablePairs = requestedPairs.filter((pair) => directMoments.has(pair.momentId));
  if (!state.linked && state.values.frequency === 1 && state.values.fingerWork === 10 && requestedPairs.length) {
    const nearestFrequency = nearestFrequencyForPairs(manifest, requestedPairs);
    throw new Rev6DifficultyConflictError(
      `Работа пальцев 10 требует ${requestedPairs.length} раздельных музыкальных пар, но частота 1 оставляет их внутри coarse-фраз.`,
      {
        values: state.values,
        proposal: { ...state.values, frequency: nearestFrequency },
        facts: { requestedPairCount: requestedPairs.length, availablePairCount: availablePairs.length },
      },
    );
  }
  const calibrationLayout = Object.freeze({
    frequencyLevel: frequency.level,
    moments: Object.freeze(buildFingerMoments(manifest, frequency, coordination)),
  });
  return Object.freeze({
    packageId: runtimePackageId(manifest),
    calibrationId: manifest.calibrationId,
    values: state.values,
    frequency,
    coordination,
    tempo,
    tempoScale: tempoScale(tempo, manifest),
    layout: calibrationLayout,
    requestedPairCount: requestedPairs.length,
    availablePairCount: availablePairs.length,
    identity: `${manifest.calibrationId}:${state.values.frequency}-${state.values.fingerWork}-${state.values.tempo}:${REV6_DIFFICULTY_ADAPTER_VERSION}`,
  });
}

export function buildRev6PerformancePlan({
  levelManifest,
  runtimeManifest,
  catalogEntry,
  difficultyState,
  leadBeats = 4,
  missWindowBeats = 1.05,
}) {
  const manifest = validateLevelManifest(levelManifest);
  const resolved = resolveRev6Difficulty(manifest, catalogEntry, difficultyState);
  const runtimeActions = new Map((runtimeManifest.authoredActions ?? []).map((action) => [action.id, action]));
  const momentById = new Map(manifest.moments.map((moment) => [moment.id, moment]));
  const groupById = new Map(manifest.sourceGroups.map((group) => [group.id, group]));
  const pairByMoment = new Map(
    manifest.pairCandidates
      .filter((pair) => resolved.coordination.enabledPairCandidateIds.includes(pair.id))
      .map((pair) => [pair.momentId, pair]),
  );
  const runtimeAssets = new Map();
  const actions = [];
  for (const fingerMoment of resolved.layout.moments) {
    const actionRef = fingerMoment.actionRef ?? fingerMoment.momentId;
    const moment = momentById.get(actionRef) ?? null;
    const group = groupById.get(actionRef) ?? null;
    const directMoment = moment ?? (group?.momentIds.length === 1 ? momentById.get(group.momentIds[0]) : null);
    const pair = directMoment ? pairByMoment.get(directMoment.id) : null;
    for (const [sideIndex, attack] of fingerMoment.attacks.entries()) {
      const source = actionSource({ manifest, runtimeActions, moment: directMoment ?? moment, group: pair ? null : group, pair, sideIndex, runtimeAssets });
      const kind = source.hold ? "hold" : source.phraseClip ? "motif" : source.notes.length > 1 ? "motif" : "note";
      const actionId = fingerMoment.attacks.length === 2 ? `${fingerMoment.momentId}:${attack.hand}` : fingerMoment.momentId;
      const durationBeats = kind === "hold" ? source.notes[0].durationBeats : null;
      actions.push(Object.freeze({
        id: actionId,
        beat: source.expectedBeat,
        kind,
        authoredType: source.hold ? "hold" : source.phraseClip ? "motif" : "note",
        hand: attack.hand,
        lane: attack.lane - 1,
        durationBeats,
        musicalDurationBeats: Math.max(...source.notes.map((note) => note.offsetBeats + note.durationBeats)),
        notes: Object.freeze(source.notes),
        spawnBeat: source.expectedBeat - leadBeats,
        deadlineBeat: source.expectedBeat + missWindowBeats,
        expectedEndBeat: source.expectedBeat + (durationBeats ?? 0),
        phraseClip: source.phraseClip,
        rev6: Object.freeze({
          momentId: fingerMoment.momentId,
          sourceFirstAttackSeconds: source.firstAttackSeconds,
          expectedAttackSeconds: source.firstAttackSeconds,
          musicalBeat: source.expectedBeat,
          sourceAttackIds: Object.freeze(source.sourceAttackIds),
          holdReleaseSeconds: source.holdReleaseSeconds,
          holdCandidate: Boolean(source.holdCandidate),
          pairSide: fingerMoment.attacks.length === 2 ? attack.hand : null,
          calibrationId: manifest.calibrationId,
        }),
      }));
    }
  }
  actions.sort((left, right) => left.beat - right.beat || left.lane - right.lane || left.id.localeCompare(right.id));
  const finalActions = isAstra(manifest) ? applySafeAstraHolds(actions) : Object.freeze(actions);
  const plan = validatePerformancePlan(Object.freeze({
    contractVersion: PERFORMANCE_EVENT_CONTRACT_VERSION,
    sourcePackageId: runtimePackageId(manifest),
    patternId: resolved.identity,
    difficulty: "easy",
    sourceNoteCount: finalActions.reduce((sum, action) => sum + action.notes.length, 0),
    actions: finalActions,
  }), { allowAuthoredPattern: true });
  return Object.freeze({
    plan,
    resolved,
    runtimeAssets: Object.freeze([...runtimeAssets.values()]),
    facts: Object.freeze(analyzeRev6Plan(plan, resolved)),
  });
}

export function analyzeRev6Plan(plan, resolved) {
  const moments = new Set(plan.actions.map((action) => action.rev6.momentId));
  const pairs = [...moments].filter((id) => plan.actions.filter((action) => action.rev6.momentId === id).length === 2).length;
  let repeats = 0;
  let transfers = 0;
  let maxSeries = 0;
  let series = 0;
  let previous = null;
  for (const action of plan.actions) {
    if (previous && previous.hand === action.hand) {
      repeats += 1;
      if (previous.lane !== action.lane) transfers += 1;
      series += 1;
    } else series = 1;
    maxSeries = Math.max(maxSeries, series);
    previous = action;
  }
  return {
    momentCount: moments.size,
    actionCount: plan.actions.length,
    pairCount: pairs,
    holdCount: plan.actions.filter((action) => action.kind === "hold").length,
    repeatCount: repeats,
    transferCount: transfers,
    maxSameHandSeries: maxSeries,
    requestedPairCount: resolved.requestedPairCount,
    tempoScale: resolved.tempoScale,
  };
}

export function listRev6RuntimeAssets(levelManifest) {
  const manifest = validateLevelManifest(levelManifest);
  if (!isAstra(manifest)) return Object.freeze([]);
  const assets = new Map();
  for (const moment of manifest.moments) {
    if (moment.audioMode === "reuse-public-v009-phrase") continue;
    assets.set(`rev6:${moment.id}`, runtimeAsset(`rev6:${moment.id}`, moment.audio));
  }
  for (const pair of manifest.pairCandidates) {
    assets.set(`rev6:${pair.id}:left`, runtimeAsset(`rev6:${pair.id}:left`, pair.left.audio));
    assets.set(`rev6:${pair.id}:right`, runtimeAsset(`rev6:${pair.id}:right`, pair.right.audio));
  }
  return Object.freeze([...assets.values()]);
}

export function listRev6AttemptBaseAssetIds(runtimeManifest, plan) {
  if (!runtimeManifest || !Array.isArray(runtimeManifest.runtimeFiles)) {
    throw new TypeError("rev6 attempt closure requires runtime files");
  }
  if (!plan || !Array.isArray(plan.actions)) throw new TypeError("rev6 attempt closure requires a performance plan");
  const audioIds = new Set(runtimeManifest.runtimeFiles.filter((file) => file.kind === "audio").map((file) => file.id));
  const required = new Set();
  for (const action of plan.actions) {
    for (const note of action.notes ?? []) {
      if (typeof note.assetId === "string" && !note.assetId.startsWith("rev6:")) required.add(note.assetId);
    }
  }
  for (const event of runtimeManifest.backingEvents ?? []) required.add(event.assetId);
  if (runtimeManifest.preview?.referenceAssetId) required.add(runtimeManifest.preview.referenceAssetId);
  if (audioIds.has("player-role-reference")) required.add("player-role-reference");
  const unknown = [...required].filter((id) => !audioIds.has(id));
  if (unknown.length) throw new Error(`rev6 attempt closure references unknown base assets: ${unknown.join(", ")}`);
  return Object.freeze([...required].sort((left, right) => left.localeCompare(right)));
}

function runtimeAsset(id, audio) {
  return Object.freeze({
    id,
    relativePath: audio.relativePath,
    sha256: audio.sha256,
    bytes: audio.bytes,
    mime: "audio/wav",
  });
}

function actionSource({ manifest, runtimeActions, moment, group, pair, sideIndex, runtimeAssets }) {
  if (group) {
    const contained = group.momentIds.map((id) => findMoment(manifest, id));
    const first = contained[0];
    if (isAstra(manifest)) {
      const runtime = runtimeActions.get(group.id);
      if (!runtime?.notes?.[0]) throw new Error(`runtime phrase ${group.id} is missing`);
      const note = runtime.notes[0];
      return {
        expectedBeat: momentBeat(first),
        firstAttackSeconds: momentSeconds(first),
        sourceAttackIds: contained.flatMap(momentAttackIds),
        holdReleaseSeconds: Math.max(...contained.map((item) => momentReleaseSeconds(manifest, item))),
        phraseClip: true,
        hold: false,
        holdCandidate: contained.length === 1 && contained[0].holdEligibility !== "ordinary-tap",
        notes: [runtimePhraseNote(note, `${group.id}:coarse`, false)],
      };
    }
    return rev2MomentSource(manifest, contained, group.id, explicitHold(manifest, contained));
  }
  if (!moment) throw new Error("rev6 action is neither a source group nor a playable moment");
  if (isAstra(manifest)) {
    const pairSide = pair ? (sideIndex === 0 ? pair.left : pair.right) : null;
    const audio = pairSide?.audio ?? moment.audio;
    const reusesPublicPhrase = !pair && moment.audioMode === "reuse-public-v009-phrase";
    const assetId = reusesPublicPhrase
      ? `motif:${moment.sourceGroupId}`
      : pair
        ? `rev6:${pair.id}:${sideIndex === 0 ? "left" : "right"}`
        : `rev6:${moment.id}`;
    if (!reusesPublicPhrase) {
      runtimeAssets.set(assetId, Object.freeze({
        id: assetId,
        relativePath: audio.relativePath,
        sha256: audio.sha256,
        bytes: audio.bytes,
        mime: "audio/wav",
      }));
    }
    const sourceAttackIds = pairSide?.eventIds ?? momentAttackIds(moment);
    const midi = representativeMidi(moment, sourceAttackIds);
    const holdCandidate = !pair && moment.holdEligibility !== "ordinary-tap" && sourceAttackIds.length === momentAttackIds(moment).length;
    const hold = false;
    return {
      expectedBeat: momentBeat(moment),
      firstAttackSeconds: momentSeconds(moment),
      sourceAttackIds,
      holdReleaseSeconds: momentReleaseSeconds(manifest, moment),
      phraseClip: true,
      hold,
      holdCandidate,
      notes: [Object.freeze({
        sourceId: pair ? `${pair.id}:${sideIndex === 0 ? "left" : "right"}` : moment.id,
        noteName: null,
        offsetBeats: 0,
        durationBeats: Math.max(0.125, durationBeatsFromMoment(manifest, moment)),
        midi,
        kind: hold ? "hold" : "short",
        articulation: hold ? "hold" : "short",
        velocity: representativeVelocity(moment, sourceAttackIds),
        gain: 1,
        assetId,
        phraseClip: true,
        clipLeadingSeconds: Math.max(0, Number(moment.measuredAssetOnsetMilliseconds ?? 0) / 1000),
        internalEvents: Object.freeze(moment.events.map((event) => Object.freeze({ ...event }))),
      })],
    };
  }
  return rev2MomentSource(manifest, [moment], moment.id, manifest.explicitHoldMomentIds?.includes(moment.id));
}

function rev2MomentSource(manifest, moments, sourceId, hold) {
  const firstBeat = momentBeat(moments[0]);
  const notes = moments.flatMap((moment) => {
    const localOrigin = moment.notes[0]?.offsetBeats ?? 0;
    return moment.notes.map((note, noteIndex) => Object.freeze({
    sourceId: `${moment.id}:${noteIndex + 1}`,
    noteName: note.note,
    offsetBeats: momentBeat(moment) - firstBeat + note.offsetBeats - localOrigin,
    durationBeats: note.durationBeats,
    midi: note.midi,
    kind: hold ? "hold" : "short",
    articulation: hold ? "hold" : "short",
    velocity: note.velocity,
    gain: 1,
    }));
  });
  return {
    expectedBeat: firstBeat,
    firstAttackSeconds: momentSeconds(moments[0]),
    sourceAttackIds: notes.map((note) => note.sourceId),
    holdReleaseSeconds: Math.max(...moments.map((moment) => momentReleaseSeconds(manifest, moment))),
    phraseClip: false,
    hold: Boolean(hold),
    holdCandidate: Boolean(hold),
    notes,
  };
}

function applySafeAstraHolds(actions) {
  return Object.freeze(actions.map((action) => {
    if (!action.rev6.holdCandidate || action.rev6.pairSide || action.notes.length !== 1) return action;
    const release = action.rev6.holdReleaseSeconds;
    const blocked = actions.some((candidate) => candidate.id !== action.id
      && candidate.hand === action.hand
      && candidate.rev6.expectedAttackSeconds > action.rev6.expectedAttackSeconds + EPSILON
      && candidate.rev6.expectedAttackSeconds < release - EPSILON);
    if (blocked) return action;
    const note = Object.freeze({ ...action.notes[0], kind: "hold", articulation: "hold" });
    return Object.freeze({
      ...action,
      kind: "hold",
      authoredType: "hold",
      durationBeats: note.durationBeats,
      notes: Object.freeze([note]),
      expectedEndBeat: action.beat + note.durationBeats,
    });
  }));
}

function buildFingerMoments(manifest, frequency, coordination) {
  const pairByMoment = new Map(
    manifest.pairCandidates
      .filter((pair) => coordination.enabledPairCandidateIds.includes(pair.id))
      .map((pair) => [pair.momentId, pair]),
  );
  const ids = flattenActionPlan(frequency.actionPlan);
  const result = [];
  let previousHand = coordination.level % 2 ? "right" : "left";
  let run = 0;
  const handCounts = { left: 0, right: 0 };
  for (const [index, id] of ids.entries()) {
    const pairMomentId = directMomentId(manifest, id);
    const pair = pairMomentId ? pairByMoment.get(pairMomentId) : null;
    if (pair) {
      result.push(Object.freeze({
        momentId: canonicalMomentId(manifest, id),
        actionRef: id,
        attacks: Object.freeze([
          Object.freeze({ sourceAttackId: `${pair.id}:left`, hand: "left", lane: laneFor("left", handCounts.left++, coordination, index) }),
          Object.freeze({ sourceAttackId: `${pair.id}:right`, hand: "right", lane: laneFor("right", handCounts.right++, coordination, index) }),
        ]),
      }));
      previousHand = index % 2 ? "left" : "right";
      run = 0;
      continue;
    }
    const limit = Math.max(1, coordination.sameHandRunLimit);
    const wantsRepeat = coordination.level > 1 && ((index + coordination.level) % Math.max(3, 12 - coordination.level) === 0);
    let hand = wantsRepeat && run < limit ? previousHand : previousHand === "left" ? "right" : "left";
    if (hand === previousHand) run += 1;
    else run = 1;
    previousHand = hand;
    const sourceAttackId = findMoment(manifest, id)
      ? momentAttackIds(findMoment(manifest, id)).join("+")
      : groupAttackIds(manifest, id).join("+");
    result.push(Object.freeze({
      momentId: canonicalMomentId(manifest, id),
      actionRef: id,
      attacks: Object.freeze([Object.freeze({
        sourceAttackId: sourceAttackId || id,
        hand,
        lane: laneFor(hand, handCounts[hand]++, coordination, index),
      })]),
    }));
  }
  return result;
}

function laneFor(hand, count, coordination, index) {
  const base = hand === "left" ? 1 : 3;
  const transferPeriod = Math.max(1, 11 - coordination.level);
  const transfer = coordination.laneTransferIntensity > 0 && Math.floor(count / transferPeriod) % 2;
  return base + transfer;
}

function runtimePhraseNote(note, sourceId, hold) {
  return Object.freeze({
    sourceId,
    noteName: note.note,
    offsetBeats: 0,
    durationBeats: note.durationBeats,
    midi: note.midi ?? note.internalEvents?.[0]?.midi ?? 60,
    kind: hold ? "hold" : "short",
    articulation: hold ? "hold" : "short",
    velocity: note.velocity,
    gain: 1,
    assetId: note.assetId,
    phraseClip: true,
    clipLeadingSeconds: note.clipLeadingSeconds,
    internalEvents: note.internalEvents,
  });
}

function validateCollection(value) {
  record(value, "rev6 collection");
  if (value.schema !== REV6_DIFFICULTY_COLLECTION_SCHEMA) throw new Error("unsupported rev6 collection schema");
  if (!Array.isArray(value.levels) || value.levels.length !== 9) throw new Error("rev6 collection must contain nine levels");
  for (const entry of value.levels) {
    text(entry.calibrationId, "calibrationId");
    text(entry.manifestRelativePath, "manifestRelativePath");
    hash(entry.manifestSha256, "manifestSha256");
  }
  return value;
}

function validateLevelManifest(value, collectionEntry = null) {
  record(value, "rev6 level manifest");
  if (value.schema !== REV6_DIFFICULTY_LEVEL_SCHEMA) throw new Error("unsupported rev6 level schema");
  if (collectionEntry && (value.calibrationId !== collectionEntry.calibrationId)) throw new Error("collection/level calibration identity mismatch");
  text(value.calibrationId, "calibrationId");
  text(runtimePackageId(value), "runtime package id");
  exactLevels(value.frequencyLevels, "frequencyLevels");
  exactLevels(value.coordinationLevels, "coordinationLevels");
  exactLevels(value.tempoLevels, "tempoLevels");
  if (!Array.isArray(value.sourceGroups) || !value.sourceGroups.length) throw new Error("sourceGroups are required");
  if (!Array.isArray(value.moments) || !value.moments.length) throw new Error("moments are required");
  if (!Array.isArray(value.pairCandidates)) throw new Error("pairCandidates must be an array");
  return value;
}

function exactLevels(value, name) {
  if (!Array.isArray(value) || value.length !== 10 || value.some((entry, index) => entry.level !== index + 1)) {
    throw new Error(`${name} must contain ordered levels 1..10`);
  }
}

function runtimePackageId(manifest) {
  return manifest.publicRuntimePackageId ?? manifest.sourcePackageId;
}

function flattenActionPlan(actionPlan) {
  return actionPlan.flatMap((entry) => entry.actionIds);
}

function frequencyRate(manifest, actionIds) {
  const seconds = Math.max(...manifest.moments.map((moment) => momentSeconds(moment))) - Math.min(...manifest.moments.map((moment) => momentSeconds(moment)));
  return actionIds.length * 60 / Math.max(1, seconds);
}

function tempoScale(entry, manifest) {
  if (Number.isFinite(entry.authorTempoPercent)) return entry.authorTempoPercent / 100;
  const source = manifest.tempoLevels.find((level) => level.isOriginalDefault);
  if (!source) throw new Error("rev2 tempo levels require one original default");
  return entry.bpm / source.bpm;
}

function nearestFrequencyForPairs(manifest, requestedPairs) {
  const needed = new Set(requestedPairs.map((pair) => pair.momentId));
  for (const frequency of manifest.frequencyLevels) {
    const ids = new Set(flattenActionPlan(frequency.actionPlan).map((id) => directMomentId(manifest, id)).filter(Boolean));
    if ([...needed].every((id) => ids.has(id))) return frequency.level;
  }
  return 10;
}

function directMomentId(manifest, actionId) {
  if (findMoment(manifest, actionId)) return actionId;
  const group = manifest.sourceGroups.find((item) => item.id === actionId);
  return group?.momentIds.length === 1 ? group.momentIds[0] : null;
}

function canonicalMomentId(manifest, actionId) {
  if (findMoment(manifest, actionId)) return actionId;
  const group = manifest.sourceGroups.find((item) => item.id === actionId);
  if (!group?.momentIds.length) throw new Error(`unknown rev6 action reference ${actionId}`);
  return group.momentIds[0];
}

function findMoment(manifest, id) {
  return manifest.moments.find((moment) => moment.id === id) ?? null;
}

function groupAttackIds(manifest, groupId) {
  const group = manifest.sourceGroups.find((item) => item.id === groupId);
  return group ? group.momentIds.flatMap((id) => momentAttackIds(findMoment(manifest, id))) : [];
}

function momentAttackIds(moment) {
  if (!moment) return [];
  if (Array.isArray(moment.events)) return moment.events.map((event) => event.id);
  return moment.notes.flatMap((_, index) => `${moment.id}:${index + 1}`);
}

function momentBeat(moment) {
  return Number(moment.firstAttackBeat ?? moment.expectedBeat);
}

function momentSeconds(moment) {
  return Number(moment.firstAttackSeconds ?? moment.expectedSecondsAtDefaultTempo);
}

function representativeMidi(moment, sourceAttackIds) {
  const allowed = new Set(sourceAttackIds);
  return moment.events.find((event) => allowed.has(event.id))?.midi ?? moment.events[0]?.midi ?? 60;
}

function representativeVelocity(moment, sourceAttackIds) {
  const allowed = new Set(sourceAttackIds);
  const value = moment.events.find((event) => allowed.has(event.id))?.velocity ?? moment.events[0]?.velocity ?? 100;
  return Math.min(1, Math.max(0.01, value > 1 ? value / 127 : value));
}

function durationBeatsFromMoment(manifest, moment) {
  const start = momentBeat(moment);
  const seconds = Math.max(0.05, moment.lastReleaseSeconds - moment.firstAttackSeconds);
  const segment = manifest.tempoMap?.segments?.slice().reverse().find((entry) => entry.startBeat <= start + EPSILON);
  const bpm = segment?.bpm ?? manifest.tempoMap?.referenceBpm ?? 100;
  return seconds * bpm / 60;
}

function momentReleaseSeconds(manifest, moment) {
  if (Number.isFinite(moment.lastReleaseSeconds)) return moment.lastReleaseSeconds;
  const original = manifest.tempoLevels?.find((level) => level.isOriginalDefault);
  const bpm = original?.bpm ?? 100;
  const durationBeats = Math.max(...moment.notes.map((note) => note.durationBeats));
  return momentSeconds(moment) + durationBeats * 60 / bpm;
}

function explicitHold(manifest, moments) {
  const holds = new Set(manifest.explicitHoldMomentIds ?? []);
  return moments.length === 1 && holds.has(moments[0].id);
}

function isAstra(manifest) {
  return Array.isArray(manifest.moments[0]?.events);
}

async function fetchJsonWithHash(url, expectedHash, fetchImpl, cryptoImpl) {
  const response = await fetchImpl(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url.href} HTTP ${response.status}`);
  const bytes = await response.arrayBuffer();
  if (expectedHash) {
    const actual = await sha256(bytes, cryptoImpl);
    if (actual !== expectedHash) throw new Error(`${url.href} SHA-256 mismatch`);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function sha256(bytes, cryptoImpl) {
  const digest = await cryptoImpl.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hash(value, name) {
  if (!/^[a-f0-9]{64}$/.test(value ?? "")) throw new Error(`${name} must be SHA-256`);
}

function text(value, name) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} must be non-empty text`);
  return value.trim();
}

function record(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${name} must be an object`);
}
