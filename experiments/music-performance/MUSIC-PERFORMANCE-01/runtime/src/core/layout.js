const EPSILON = 1e-9;

export class LayoutError extends Error {
  constructor(message) {
    super(message);
    this.name = "LayoutError";
  }
}

export function createDeterministicLayout(
  events,
  { laneCount = 4, leadBeats = 4, missWindowBeats = 0.75 } = {},
) {
  if (laneCount !== 4) throw new LayoutError("MUSIC-PERFORMANCE-01 requires exactly four lanes");
  if (!Number.isFinite(leadBeats) || leadBeats <= 0) throw new LayoutError("leadBeats must be positive");
  if (!Number.isFinite(missWindowBeats) || missWindowBeats <= 0) {
    throw new LayoutError("missWindowBeats must be positive");
  }

  const sorted = [...events].sort(
    (left, right) => left.beat - right.beat || left.midi - right.midi || left.id.localeCompare(right.id),
  );
  if (sorted.length === 0) return Object.freeze([]);

  const minMidi = Math.min(...sorted.map((event) => event.midi));
  const maxMidi = Math.max(...sorted.map((event) => event.midi));
  const laneBusyUntil = Array(laneCount).fill(Number.NEGATIVE_INFINITY);
  const handBusyUntil = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  const result = [];

  for (const group of groupByOnset(sorted)) {
    if (group.length > 2) {
      throw new LayoutError(`beat ${group[0].beat} requires ${group.length} fingers; maximum is two`);
    }

    const assignments = findBestAssignments(group, {
      laneBusyUntil,
      handBusyUntil,
      minMidi,
      maxMidi,
      laneCount,
    });

    if (!assignments) {
      throw new LayoutError(
        `beat ${group[0].beat} conflicts with an expected hold; the phrase is not playable by two thumbs`,
      );
    }

    for (const { event, lane } of assignments) {
      const expectedEndBeat = event.beat + event.durationBeats;
      laneBusyUntil[lane] = Math.max(laneBusyUntil[lane], expectedEndBeat);
      handBusyUntil[handForLane(lane)] = Math.max(handBusyUntil[handForLane(lane)], expectedEndBeat);
      result.push(
        Object.freeze({
          ...event,
          lane,
          spawnBeat: event.beat - leadBeats,
          deadlineBeat: event.beat + missWindowBeats,
          expectedEndBeat,
        }),
      );
    }
  }

  result.sort((left, right) => left.beat - right.beat || left.midi - right.midi || left.id.localeCompare(right.id));
  return Object.freeze(result);
}

function findBestAssignments(group, context) {
  const ordered = [...group].sort((left, right) => left.midi - right.midi || left.id.localeCompare(right.id));
  const candidates = [];

  function visit(index, usedLanes, usedHands, assignments, cost) {
    if (index === ordered.length) {
      candidates.push({ assignments: [...assignments], cost });
      return;
    }

    const event = ordered[index];
    const desiredLane = preferredLane(event.midi, context.minMidi, context.maxMidi, context.laneCount);

    for (let lane = 0; lane < context.laneCount; lane += 1) {
      const hand = handForLane(lane);
      if (usedLanes.has(lane) || usedHands.has(hand)) continue;
      if (context.laneBusyUntil[lane] > event.beat + EPSILON) continue;
      if (context.handBusyUntil[hand] > event.beat + EPSILON) continue;

      usedLanes.add(lane);
      usedHands.add(hand);
      assignments.push({ event, lane });
      visit(index + 1, usedLanes, usedHands, assignments, cost + Math.abs(lane - desiredLane));
      assignments.pop();
      usedHands.delete(hand);
      usedLanes.delete(lane);
    }
  }

  visit(0, new Set(), new Set(), [], 0);
  candidates.sort((left, right) => {
    if (left.cost !== right.cost) return left.cost - right.cost;
    return laneSignature(left.assignments).localeCompare(laneSignature(right.assignments));
  });
  return candidates[0]?.assignments ?? null;
}

function groupByOnset(events) {
  const groups = [];
  for (const event of events) {
    const previous = groups.at(-1);
    if (previous && Math.abs(previous[0].beat - event.beat) <= EPSILON) previous.push(event);
    else groups.push([event]);
  }
  return groups;
}

function preferredLane(midi, minMidi, maxMidi, laneCount) {
  if (minMidi === maxMidi) return 1;
  const normalized = (midi - minMidi) / (maxMidi - minMidi);
  return Math.round(normalized * (laneCount - 1));
}

function handForLane(lane) {
  return lane < 2 ? 0 : 1;
}

function laneSignature(assignments) {
  return assignments.map(({ lane }) => lane).join("");
}
