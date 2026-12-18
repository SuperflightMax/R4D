import { validatePerformancePlan } from "./performance-events.js";
import { LAYOUT_ALGORITHM_VERSION, validatePackageSettings } from "./settings-store.js";
import { isAstraRuntimeMode } from "./astra-catalog-delivery.js";

const EPSILON = 1e-9;
export const V002_SOURCE_COMMIT = "1dd0681a3ce406f97a57c838b6e34da85917ffc2";

export class LayoutConflictError extends Error {
  constructor(conflicts, facts = null) {
    super(conflicts.join("; "));
    this.name = "LayoutConflictError";
    this.conflicts = Object.freeze([...conflicts]);
    this.facts = facts;
  }
}

export function v002ControlIdentity(packageId) {
  return `v002:${V002_SOURCE_COMMIT}:${packageId}:two-thumb-easy-rev2-product-2`;
}

export function createConfigurablePerformancePlan(
  manifest,
  packageSettings,
  { leadBeats, missWindowBeats = 1.05 } = {},
) {
  if (isAstraRuntimeMode(manifest.runtimeMode) && manifest.runtimeMode.endsWith("-risk")) {
    throw new LayoutConflictError(["Shchedryk risk slice сохраняет exact authored motif groups; перестроение откроется только с полным Music package"]);
  }
  if (!Array.isArray(manifest.authoredActions) || !manifest.authoredActions.length) {
    throw new LayoutConflictError(["У пакета нет authored source attacks для перестроения"]);
  }
  const settings = validatePackageSettings(packageSettings);
  const rules = settings.layoutRules;
  const bpm = settings.bpm;
  const warnings = [];
  const atomic = flattenSourceNotes(manifest.authoredActions);
  const selectedHoldIds = chooseHolds(atomic, rules);
  const desiredActions = Math.max(1, Math.round(manifest.durationBeats * rules.targetActionsPerBeat));
  const rawActions = groupAtomicNotes(atomic, selectedHoldIds, rules, desiredActions);
  if (rawActions.length !== desiredActions) {
    warnings.push(`Цель ${desiredActions} действий недостижима при выбранных границах; получилось ${rawActions.length}`);
  }
  const assigned = assignLanes(rawActions, rules, bpm);
  const actions = assigned.map((action, authoredIndex) => freezeRuntimeAction(action, {
    authoredIndex,
    leadBeats,
    missWindowBeats,
  }));
  const plan = validatePerformancePlan(Object.freeze({
    contractVersion: 1,
    sourcePackageId: manifest.id,
    patternId: `${manifest.id}:${LAYOUT_ALGORITHM_VERSION}`,
    difficulty: "easy",
    sourceNoteCount: atomic.length,
    actions: Object.freeze(actions),
  }), { allowAuthoredPattern: true });
  const facts = analyzeLayoutFacts(plan, bpm, manifest.durationBeats);
  const achievedDoubleShare = facts.actions ? (facts.doubleEvents * 2) / facts.actions : 0;
  const achievedHoldShare = facts.actions ? facts.holds / facts.actions : 0;
  if (rules.doublesEnabled && rules.targetDoubleShare > achievedDoubleShare + 0.001) {
    warnings.push(
      `Материал содержит ${facts.doubleEvents} естественных double; target ${percent(rules.targetDoubleShare)} не достигается без сдвига атак`,
    );
  }
  if (rules.holdsEnabled && rules.targetHoldShare > achievedHoldShare + 0.02) {
    warnings.push(`Подходящих hold недостаточно: target ${percent(rules.targetHoldShare)}, факт ${percent(achievedHoldShare)}`);
  }
  const identity = layoutIdentity(manifest.id, rules, plan.actions);
  return Object.freeze({ plan, facts, identity, warnings: Object.freeze(warnings), conflicts: Object.freeze([]) });
}

export function analyzeLayoutFacts(plan, bpm, durationBeats) {
  const actions = [...plan.actions].sort(compareActions);
  let repeats = 0;
  let transfers = 0;
  let alternating = 0;
  let maxSameHandSeries = actions.length ? 1 : 0;
  let series = actions.length ? 1 : 0;
  for (let index = 1; index < actions.length; index += 1) {
    const previous = actions[index - 1];
    const current = actions[index];
    if (previous.hand !== current.hand) {
      alternating += 1;
      series = 1;
    } else {
      series += 1;
      if (previous.lane === current.lane) repeats += 1;
      else transfers += 1;
    }
    maxSameHandSeries = Math.max(maxSameHandSeries, series);
  }
  const byBeat = groupBy(actions, (action) => action.beat.toFixed(9));
  const doubleEvents = [...byBeat.values()].filter(
    (group) => group.length === 2 && new Set(group.map((action) => action.hand)).size === 2,
  ).length;
  const durationSeconds = (durationBeats * 60) / bpm;
  let peakActionsPerSecond = 0;
  for (let index = 0; index < actions.length; index += 1) {
    const start = actions[index].beat;
    let count = 0;
    for (let cursor = index; cursor < actions.length; cursor += 1) {
      if (((actions[cursor].beat - start) * 60) / bpm >= 1 - EPSILON) break;
      count += 1;
    }
    peakActionsPerSecond = Math.max(peakActionsPerSecond, count);
  }
  return Object.freeze({
    actions: actions.length,
    sourceNotes: plan.sourceNoteCount,
    actionsPerSecond: durationSeconds > 0 ? actions.length / durationSeconds : 0,
    peakActionsPerSecond,
    hands: Object.freeze({
      left: actions.filter((action) => action.hand === "left").length,
      right: actions.filter((action) => action.hand === "right").length,
    }),
    alternatingTransitions: alternating,
    sameLaneRepeats: repeats,
    sameHandTransfers: transfers,
    maxSameHandSeries,
    doubleEvents,
    holds: actions.filter((action) => action.kind === "hold").length,
  });
}

export function layoutIdentity(packageId, rules, actions) {
  const signature = JSON.stringify({
    version: LAYOUT_ALGORITHM_VERSION,
    packageId,
    seed: rules.seed,
    rules,
    actions: actions.map((action) => ({
      id: action.id,
      beat: action.beat,
      lane: action.lane,
      kind: action.kind,
      notes: action.notes.map((note) => [note.sourceId, note.offsetBeats]),
    })),
  });
  return `${LAYOUT_ALGORITHM_VERSION}:${fnv1a(signature)}`;
}

function flattenSourceNotes(authoredActions) {
  const notes = [];
  for (const action of authoredActions) {
    for (const [index, note] of action.notes.entries()) {
      notes.push(Object.freeze({
        sourceId: note.id ?? `${action.id}-note-${String(index + 1).padStart(2, "0")}`,
        sourceActionId: action.id,
        beat: action.expectedBeat + note.offsetBeats,
        midi: note.midi ?? note.internalEvents?.[0]?.midi,
        noteName: note.note,
        durationBeats: note.durationBeats,
        velocity: note.velocity,
        articulation: action.type === "hold" ? "hold" : note.articulation,
        assetId: note.assetId,
        phraseClip: Boolean(note.phraseClip),
        clipLeadingSeconds: note.clipLeadingSeconds,
        internalEvents: note.internalEvents,
      }));
    }
  }
  return Object.freeze(notes.sort((left, right) => left.beat - right.beat || left.sourceId.localeCompare(right.sourceId)));
}

function chooseHolds(atomic, rules) {
  if (!rules.holdsEnabled) return new Set();
  const eligible = atomic.filter((note) => note.articulation === "hold");
  const target = Math.min(eligible.length, Math.max(0, Math.round(atomic.length * rules.targetHoldShare)));
  return new Set(
    [...eligible]
      .sort((left, right) => stableTie(rules.seed, left.sourceId) - stableTie(rules.seed, right.sourceId) || left.sourceId.localeCompare(right.sourceId))
      .slice(0, target)
      .map((note) => note.sourceId),
  );
}

function groupAtomicNotes(atomic, selectedHoldIds, rules, desiredActions) {
  const selectedHoldCount = selectedHoldIds.size;
  const regularCount = atomic.length - selectedHoldCount;
  const regularTarget = Math.max(1, desiredActions - selectedHoldCount);
  const idealGroupSize = Math.max(1, Math.min(rules.maxGroupNotes, Math.ceil(regularCount / regularTarget)));
  const actions = [];
  let group = [];
  const flush = () => {
    if (!group.length) return;
    actions.push(makeRawAction(group, false));
    group = [];
  };
  for (const note of atomic) {
    if (selectedHoldIds.has(note.sourceId)) {
      flush();
      actions.push(makeRawAction([note], true));
      continue;
    }
    const first = group[0];
    const previous = group.at(-1);
    const span = first ? note.beat - first.beat : 0;
    const sameOnset = previous && Math.abs(note.beat - previous.beat) <= EPSILON;
    const exceeds = group.length >= idealGroupSize || group.length >= rules.maxGroupNotes || span > rules.maxGroupSpanBeats + EPSILON || sameOnset;
    if (exceeds) flush();
    group.push(note);
  }
  flush();
  return actions.sort(compareActions);
}

function makeRawAction(notes, hold) {
  const beat = notes[0].beat;
  const id = hold
    ? `custom-hold:${notes[0].sourceId}`
    : notes.length === 1
      ? `custom-note:${notes[0].sourceId}`
      : `custom-motif:${notes[0].sourceId}:${notes.at(-1).sourceId}`;
  return {
    id,
    beat,
    kind: hold ? "hold" : notes.length > 1 ? "motif" : "note",
    authoredType: hold ? "hold" : "motif",
    notes: notes.map((note) => Object.freeze({
      sourceId: note.sourceId,
      noteName: note.noteName,
      offsetBeats: note.beat - beat,
      durationBeats: note.durationBeats,
      midi: note.midi,
      kind: hold ? "hold" : "short",
      articulation: note.articulation,
      velocity: note.velocity,
      gain: 1,
      assetId: note.assetId,
      phraseClip: note.phraseClip,
      clipLeadingSeconds: note.clipLeadingSeconds,
      internalEvents: note.internalEvents,
    })),
    durationBeats: hold ? notes[0].durationBeats : null,
    phraseClip: notes.length === 1 && notes[0].phraseClip,
  };
}

function assignLanes(actions, rules, bpm) {
  const enabled = rules.enabledLanes.map((lane) => lane - 1);
  const lastHand = { left: null, right: null };
  const lastHandBeat = { left: Number.NEGATIVE_INFINITY, right: Number.NEGATIVE_INFINITY };
  const handBusyUntil = { left: Number.NEGATIVE_INFINITY, right: Number.NEGATIVE_INFINITY };
  let previousHand = null;
  let series = 0;
  let onsetBeat = null;
  let onsetHands = new Set();
  const repeatBeats = (rules.minRepeatMs * bpm) / 60_000;
  const transferBeats = (rules.minTransferMs * bpm) / 60_000;
  const assigned = [];

  for (const action of actions) {
    if (onsetBeat === null || Math.abs(action.beat - onsetBeat) > EPSILON) {
      onsetBeat = action.beat;
      onsetHands = new Set();
    }
    const candidates = [];
    for (const lane of enabled) {
      const hand = lane < 2 ? "left" : "right";
      if (onsetHands.has(hand) || handBusyUntil[hand] > action.beat + EPSILON) continue;
      if (previousHand === hand && series >= rules.maxSameHandSeries) continue;
      const gap = action.beat - lastHandBeat[hand];
      const priorLane = lastHand[hand];
      const requiredGap = priorLane === null ? 0 : priorLane === lane ? repeatBeats : transferBeats;
      if (gap + EPSILON < requiredGap) continue;
      let score = stableTie(rules.seed, `${action.id}:${lane}`) / 0xffffffff;
      if (previousHand !== null) score += previousHand === hand ? rules.alternationPreference * 4 : -rules.alternationPreference * 4;
      if (priorLane !== null) {
        const stays = priorLane === lane;
        score += stays ? -rules.stayTransferPreference : rules.stayTransferPreference;
      }
      candidates.push({ lane, hand, score });
    }
    candidates.sort((left, right) => left.score - right.score || left.lane - right.lane);
    const choice = candidates[0];
    if (!choice) {
      const repeatMs = Math.round(rules.minRepeatMs);
      const transferMs = Math.round(rules.minTransferMs);
      throw new LayoutConflictError([
        `${action.id} на beat ${trim(action.beat)} не помещается: lanes ${rules.enabledLanes.join(",")}, repeat ≥${repeatMs}мс, transfer ≥${transferMs}мс, series ≤${rules.maxSameHandSeries}`,
      ]);
    }
    onsetHands.add(choice.hand);
    if (previousHand === choice.hand) series += 1;
    else series = 1;
    previousHand = choice.hand;
    lastHand[choice.hand] = choice.lane;
    lastHandBeat[choice.hand] = action.kind === "hold" ? action.beat + action.durationBeats : action.beat;
    if (action.kind === "hold") handBusyUntil[choice.hand] = action.beat + action.durationBeats;
    assigned.push({ ...action, lane: choice.lane, hand: choice.hand });
  }
  return assigned;
}

function freezeRuntimeAction(action, { authoredIndex, leadBeats, missWindowBeats }) {
  const musicalDurationBeats = Math.max(...action.notes.map((note) => note.offsetBeats + note.durationBeats));
  return Object.freeze({
    ...action,
    notes: Object.freeze(action.notes),
    scoreUnits: 1,
    triggerTiming: "first attack at actual input timestamp; remaining attacks relative to tap",
    missBehavior: "silent; do not queue or catch up",
    musicalDurationBeats,
    spawnBeat: action.beat - leadBeats,
    deadlineBeat: action.beat + missWindowBeats,
    expectedEndBeat: action.beat + (action.durationBeats ?? 0),
    authoredIndex,
    productLane: action.lane + 1,
  });
}

function compareActions(left, right) {
  return left.beat - right.beat || left.id.localeCompare(right.id);
}

function groupBy(items, keyFor) {
  const groups = new Map();
  for (const item of items) {
    const key = keyFor(item);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return groups;
}

function stableTie(seed, value) {
  return Number.parseInt(fnv1a(`${seed}:${value}`), 16) >>> 0;
}

function fnv1a(value) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function percent(value) {
  return `${Math.round(value * 100)}%`;
}

function trim(value) {
  return Number(value.toFixed(3));
}
