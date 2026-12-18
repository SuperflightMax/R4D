import { projectRev2ProductChart, REV2_PRODUCT_CHART_VERSION } from "./rev2-product-chart.js";
import { isAstraRuntimeMode } from "./astra-catalog-delivery.js";

const EPSILON = 1e-9;

export const PERFORMANCE_EVENT_CONTRACT_VERSION = 1;
export const EASY_PATTERN_ID = "two-thumb-easy-rev2";

export class PerformanceEventError extends Error {
  constructor(message) {
    super(message);
    this.name = "PerformanceEventError";
  }
}

export function createEasyPerformancePlan(
  manifest,
  {
    leadBeats = 4,
    missWindowBeats = 1.05,
    maxMotifNotes = 3,
    maxMotifGapBeats = 1,
    maxMotifSpanBeats = 1.5,
    explicitHoldIds = manifest.events.filter((event) => event.kind === "hold").map((event) => event.id),
  } = {},
) {
  assertPositive(leadBeats, "leadBeats");
  assertPositive(missWindowBeats, "missWindowBeats");
  if (!Number.isInteger(maxMotifNotes) || maxMotifNotes < 2 || maxMotifNotes > 4) {
    throw new PerformanceEventError("maxMotifNotes must be an integer between two and four");
  }
  assertPositive(maxMotifGapBeats, "maxMotifGapBeats");
  assertPositive(maxMotifSpanBeats, "maxMotifSpanBeats");

  const holdIds = new Set(explicitHoldIds);
  for (const id of holdIds) {
    const source = manifest.events.find((event) => event.id === id);
    if (!source) throw new PerformanceEventError(`explicit hold ${id} is not a source note`);
    if (source.kind !== "hold") throw new PerformanceEventError(`explicit hold ${id} has no hold sample`);
  }
  const normalizedEvents = manifest.events.map((event) => ({
    ...event,
    kind: holdIds.has(event.id) ? "hold" : "short",
  }));
  const tiles = groupSourceNotes(normalizedEvents, {
    maxMotifNotes,
    maxMotifGapBeats,
    maxMotifSpanBeats,
  });
  const actions = assignTwoThumbLanes(tiles, { leadBeats, missWindowBeats });
  const plan = Object.freeze({
    contractVersion: PERFORMANCE_EVENT_CONTRACT_VERSION,
    sourcePackageId: manifest.id,
    patternId: EASY_PATTERN_ID,
    difficulty: "easy",
    sourceNoteCount: manifest.events.length,
    actions,
  });
  return validatePerformancePlan(plan);
}

export function createAuthoredPerformancePlan(
  manifest,
  { leadBeats = 4, missWindowBeats = 1.05 } = {},
) {
  assertPositive(leadBeats, "leadBeats");
  assertPositive(missWindowBeats, "missWindowBeats");
  if (!Array.isArray(manifest.authoredActions) || manifest.authoredActions.length === 0) {
    throw new PerformanceEventError("authored performance plan requires actions");
  }

  const productChart = isAstraRuntimeMode(manifest.runtimeMode)
    ? manifest.authoredActions.map((source, chartIndex) => Object.freeze({
      ...source,
      sourceExpectedBeat: source.expectedBeat,
      sourceLane: source.lane,
      sourceHand: source.hand,
      chartIndex,
    }))
    : projectRev2ProductChart(manifest.id, manifest.authoredActions);
  const actions = productChart.map((authored, actionIndex) => {
    if (!Number.isInteger(authored.lane) || authored.lane < 1 || authored.lane > 4) {
      throw new PerformanceEventError(`${authored.id} authored lane must be in 1..4`);
    }
    const lane = authored.lane - 1;
    const expectedHand = lane < 2 ? "left" : "right";
    if (authored.hand !== expectedHand) {
      throw new PerformanceEventError(`${authored.id} authored lane and hand disagree`);
    }
    const notes = authored.notes.map((note, noteIndex) =>
      Object.freeze({
        sourceId: note.id ?? `${authored.id}-note-${String(noteIndex + 1).padStart(2, "0")}`,
        noteName: note.note,
        offsetBeats: note.offsetBeats,
        durationBeats: note.durationBeats,
        midi: note.midi ?? note.internalEvents?.[0]?.midi,
        kind: authored.type === "hold" || note.articulation === "hold" ? "hold" : "short",
        articulation: authored.type === "hold" || note.articulation === "hold" ? "hold" : "short",
        velocity: note.velocity,
        gain: 1,
        assetId: note.assetId,
        phraseClip: Boolean(note.phraseClip),
        clipLeadingSeconds: note.clipLeadingSeconds,
        internalEvents: note.internalEvents,
      }),
    );
    const authoredType = authored.type;
    const kind = authoredType === "hold"
      ? "hold"
      : isAstraRuntimeMode(manifest.runtimeMode) && authoredType === "motif"
        ? "motif"
        : notes.length > 1
          ? "motif"
          : "note";
    const durationBeats = kind === "hold" ? notes[0].durationBeats : null;
    return Object.freeze({
      id: authored.id,
      beat: authored.expectedBeat,
      kind,
      authoredType,
      authoredLane: authored.sourceLane ?? authored.lane,
      productLane: authored.lane,
      sourceExpectedBeat: authored.sourceExpectedBeat,
      hand: authored.hand,
      lane,
      scoreUnits: authored.scoreUnits,
      triggerTiming: authored.triggerTiming,
      missBehavior: authored.missBehavior,
      durationBeats,
      musicalDurationBeats: Math.max(...notes.map((note) => note.offsetBeats + note.durationBeats)),
      notes: Object.freeze(notes),
      spawnBeat: authored.expectedBeat - leadBeats,
      deadlineBeat: authored.expectedBeat + missWindowBeats,
      expectedEndBeat: authored.expectedBeat + (durationBeats ?? 0),
      authoredIndex: actionIndex,
      phraseClip: notes.length === 1 && notes[0].phraseClip,
    });
  });
  const plan = Object.freeze({
    contractVersion: PERFORMANCE_EVENT_CONTRACT_VERSION,
    sourcePackageId: manifest.id,
    patternId: `${manifest.id}:${REV2_PRODUCT_CHART_VERSION}`,
    difficulty: "easy",
    sourceNoteCount: actions.flatMap((action) => action.notes).length,
    actions: Object.freeze(actions),
  });
  return validatePerformancePlan(plan, { allowAuthoredPattern: true });
}

export function validatePerformancePlan(plan, { allowAuthoredPattern = false } = {}) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    throw new PerformanceEventError("performance plan must be an object");
  }
  if (plan.contractVersion !== PERFORMANCE_EVENT_CONTRACT_VERSION) {
    throw new PerformanceEventError(`unsupported performance event contract ${plan.contractVersion}`);
  }
  if (typeof plan.sourcePackageId !== "string" || !plan.sourcePackageId) {
    throw new PerformanceEventError("sourcePackageId is required");
  }
  if ((!allowAuthoredPattern && plan.patternId !== EASY_PATTERN_ID) || plan.difficulty !== "easy") {
    throw new PerformanceEventError("rev2 first slice requires the deterministic easy pattern");
  }
  if (!Array.isArray(plan.actions) || plan.actions.length === 0) {
    throw new PerformanceEventError("performance plan requires actions");
  }

  const actionIds = new Set();
  const sourceIds = new Set();
  const onsetHands = new Map();
  for (const action of plan.actions) {
    validateAction(action);
    if (actionIds.has(action.id)) throw new PerformanceEventError(`duplicate action id ${action.id}`);
    actionIds.add(action.id);
    for (const note of action.notes) {
      if (sourceIds.has(note.sourceId)) {
        throw new PerformanceEventError(`source note ${note.sourceId} belongs to more than one action`);
      }
      sourceIds.add(note.sourceId);
    }

    const onsetKey = String(action.beat);
    const hands = onsetHands.get(onsetKey) ?? new Set();
    if (hands.has(action.hand)) {
      throw new PerformanceEventError(`beat ${action.beat} requires two actions from the ${action.hand} thumb`);
    }
    hands.add(action.hand);
    if (hands.size > 2) throw new PerformanceEventError(`beat ${action.beat} requires more than two actions`);
    onsetHands.set(onsetKey, hands);
  }
  if (sourceIds.size !== plan.sourceNoteCount) {
    throw new PerformanceEventError(
      `plan covers ${sourceIds.size} source notes, expected ${plan.sourceNoteCount}`,
    );
  }
  return plan;
}

export function selectNearestVisibleAction(snapshot, lane, currentBeat = snapshot.beat) {
  if (!Number.isInteger(lane) || lane < 0 || lane > 3) return null;
  return (
    snapshot.notes
      .filter(
        (action) =>
          action.state === "pending" &&
          action.lane === lane &&
          currentBeat + EPSILON >= action.spawnBeat &&
          currentBeat <= action.deadlineBeat + EPSILON,
      )
      .sort(
        (left, right) =>
          Math.abs(left.beat - currentBeat) - Math.abs(right.beat - currentBeat) ||
          left.beat - right.beat ||
          left.id.localeCompare(right.id),
      )[0] ?? null
  );
}

function groupSourceNotes(sourceEvents, limits) {
  const sorted = [...sourceEvents].sort(compareSourceNotes);
  const onsetGroups = groupByOnset(sorted);
  for (const group of onsetGroups) {
    if (group.length > 2) {
      throw new PerformanceEventError(`beat ${group[0].beat} requires ${group.length} actions; maximum is two`);
    }
  }

  const tiles = [];
  for (let groupIndex = 0; groupIndex < onsetGroups.length; groupIndex += 1) {
    const group = onsetGroups[groupIndex];
    if (group.length !== 1 || group[0].kind === "hold") {
      for (const source of group) tiles.push(makeTile([source]));
      continue;
    }

    const motif = [group[0]];
    let nextIndex = groupIndex + 1;
    while (motif.length < limits.maxMotifNotes && nextIndex < onsetGroups.length) {
      const candidateGroup = onsetGroups[nextIndex];
      if (candidateGroup.length !== 1 || candidateGroup[0].kind !== "short") break;
      const candidate = candidateGroup[0];
      const previous = motif.at(-1);
      const gap = candidate.beat - previous.beat;
      const span = candidate.beat - motif[0].beat;
      if (gap <= EPSILON || gap > limits.maxMotifGapBeats + EPSILON) break;
      if (span > limits.maxMotifSpanBeats + EPSILON) break;
      motif.push(candidate);
      nextIndex += 1;
    }
    tiles.push(makeTile(motif));
    groupIndex += motif.length - 1;
  }
  return tiles;
}

function makeTile(sourceNotes) {
  const first = sourceNotes[0];
  const kind = first.kind === "hold" ? "hold" : sourceNotes.length > 1 ? "motif" : "note";
  return {
    id:
      kind === "motif"
        ? `motif:${first.id}:${sourceNotes.at(-1).id}`
        : `${kind}:${first.id}`,
    beat: first.beat,
    kind,
    durationBeats: kind === "hold" ? first.durationBeats : null,
    musicalDurationBeats: Math.max(
      ...sourceNotes.map((note) => note.beat - first.beat + note.durationBeats),
    ),
    notes: sourceNotes.map((note) =>
      Object.freeze({
        sourceId: note.id,
        offsetBeats: note.beat - first.beat,
        durationBeats: note.durationBeats,
        midi: note.midi,
        kind: note.kind,
        gain: note.gain ?? 1,
      }),
    ),
  };
}

function assignTwoThumbLanes(tiles, { leadBeats, missWindowBeats }) {
  const groups = groupByOnset(tiles);
  const handBusyUntil = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  const handActionCounts = [0, 0];
  let preferredHand = 0;
  const actions = [];

  for (const group of groups) {
    if (group.length > 2) {
      throw new PerformanceEventError(`beat ${group[0].beat} requires more than two actions`);
    }
    const assignments = [];
    if (group.length === 2) {
      const ordered = [...group].sort((left, right) => left.id.localeCompare(right.id));
      for (const [index, tile] of ordered.entries()) {
        if (handBusyUntil[index] > tile.beat + EPSILON) {
          throw new PerformanceEventError(`beat ${tile.beat} conflicts with an explicit ${handName(index)} hold`);
        }
        assignments.push({ tile, hand: index });
      }
    } else {
      const tile = group[0];
      const candidates = [preferredHand, 1 - preferredHand];
      const hand = candidates.find((candidate) => handBusyUntil[candidate] <= tile.beat + EPSILON);
      if (hand === undefined) {
        throw new PerformanceEventError(`beat ${tile.beat} conflicts with holds on both thumbs`);
      }
      assignments.push({ tile, hand });
      preferredHand = 1 - hand;
    }

    for (const { tile, hand } of assignments) {
      const lane = laneForHand(hand, handActionCounts[hand]);
      handActionCounts[hand] += 1;
      if (tile.kind === "hold") handBusyUntil[hand] = tile.beat + tile.durationBeats;
      actions.push(
        Object.freeze({
          ...tile,
          notes: Object.freeze(tile.notes),
          hand: handName(hand),
          lane,
          spawnBeat: tile.beat - leadBeats,
          deadlineBeat: tile.beat + missWindowBeats,
          expectedEndBeat: tile.beat + (tile.durationBeats ?? 0),
        }),
      );
    }
  }

  actions.sort((left, right) => left.beat - right.beat || left.lane - right.lane || left.id.localeCompare(right.id));
  return Object.freeze(actions);
}

function validateAction(action) {
  if (!action || typeof action !== "object") throw new PerformanceEventError("action must be an object");
  if (typeof action.id !== "string" || !action.id) throw new PerformanceEventError("action id is required");
  if (!Number.isFinite(action.beat) || action.beat < 0) throw new PerformanceEventError(`${action.id} has invalid beat`);
  if (!["note", "motif", "hold"].includes(action.kind)) {
    throw new PerformanceEventError(`${action.id} has invalid kind`);
  }
  if (!Number.isInteger(action.lane) || action.lane < 0 || action.lane > 3) {
    throw new PerformanceEventError(`${action.id} has invalid lane`);
  }
  const expectedHand = action.lane < 2 ? "left" : "right";
  if (action.hand !== expectedHand) throw new PerformanceEventError(`${action.id} lane and hand disagree`);
  if (!Array.isArray(action.notes) || action.notes.length === 0) {
    throw new PerformanceEventError(`${action.id} has no musical notes`);
  }
  if (action.kind === "motif" && action.notes.length < 2 && !action.phraseClip) {
    throw new PerformanceEventError(`${action.id} motif must contain at least two notes`);
  }
  if (action.kind !== "motif" && action.notes.length !== 1) {
    throw new PerformanceEventError(`${action.id} ${action.kind} must contain exactly one note`);
  }
  if (Math.abs(action.notes[0].offsetBeats) > EPSILON) {
    throw new PerformanceEventError(`${action.id} first attack must have zero offset`);
  }
  let previousOffset = Number.NEGATIVE_INFINITY;
  for (const note of action.notes) {
    if (typeof note.sourceId !== "string" || !note.sourceId) {
      throw new PerformanceEventError(`${action.id} note sourceId is required`);
    }
    if (!Number.isFinite(note.offsetBeats) || note.offsetBeats < 0 || note.offsetBeats <= previousOffset - EPSILON) {
      throw new PerformanceEventError(`${action.id} note offsets must be ordered and non-negative`);
    }
    if (!Number.isFinite(note.durationBeats) || note.durationBeats <= 0) {
      throw new PerformanceEventError(`${action.id} note duration must be positive`);
    }
    if (!Number.isInteger(note.midi) || note.midi < 0 || note.midi > 127) {
      throw new PerformanceEventError(`${action.id} note MIDI is invalid`);
    }
    if (action.kind === "hold" ? note.kind !== "hold" : note.kind !== "short") {
      throw new PerformanceEventError(`${action.id} source note kind disagrees with action kind`);
    }
    if (note.velocity !== undefined && (!Number.isFinite(note.velocity) || note.velocity <= 0 || note.velocity > 1)) {
      throw new PerformanceEventError(`${action.id} note velocity is invalid`);
    }
    if (note.articulation !== undefined && !["short", "hold"].includes(note.articulation)) {
      throw new PerformanceEventError(`${action.id} note articulation is invalid`);
    }
    previousOffset = note.offsetBeats;
  }
}

function groupByOnset(items) {
  const groups = [];
  for (const item of items) {
    const previous = groups.at(-1);
    if (previous && Math.abs(previous[0].beat - item.beat) <= EPSILON) previous.push(item);
    else groups.push([item]);
  }
  return groups;
}

function compareSourceNotes(left, right) {
  return left.beat - right.beat || left.midi - right.midi || left.id.localeCompare(right.id);
}

function laneForHand(hand, actionCount) {
  const withinHand = Math.floor(actionCount / 2) % 2;
  return hand === 0 ? 1 - withinHand : 2 + withinHand;
}

function handName(hand) {
  return hand === 0 ? "left" : "right";
}

function assertPositive(value, name) {
  if (!Number.isFinite(value) || value <= 0) throw new PerformanceEventError(`${name} must be positive`);
}
