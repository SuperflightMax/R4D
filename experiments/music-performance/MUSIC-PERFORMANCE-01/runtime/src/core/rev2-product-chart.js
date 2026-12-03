const EPSILON = 1e-9;
const BURST_ACTION_COUNT = 4;
const BURST_WINDOW_BEATS = 4;

export const REV2_PRODUCT_CHART_VERSION = "two-thumb-easy-rev2-product-2";

const PRODUCT_PROFILES = Object.freeze({
  "r4d-music-mountain-king-rev2-slice-01": Object.freeze({
    lanes: Object.freeze({
      "mk-action-02": 1,
      "mk-action-13": 3,
    }),
    beats: Object.freeze({
      "mk-action-06": 8,
      "mk-action-07": 10,
      "mk-action-08": 12,
    }),
  }),
  "r4d-music-rondo-alla-turca-rev2-01": Object.freeze({
    lanes: Object.freeze({
      "rondo-action-002": 1,
      "rondo-action-013": 3,
    }),
    beats: Object.freeze({
      "rondo-action-010": 8,
    }),
  }),
  "r4d-music-wellerman-rev2-01": Object.freeze({
    lanes: Object.freeze({
      "wellerman-action-002": 1,
      "wellerman-action-013": 3,
    }),
    beats: Object.freeze({
      "wellerman-action-009": 14,
      "wellerman-action-010": 15.5,
      "wellerman-action-011": 17,
    }),
  }),
});

export class Rev2ProductChartError extends Error {
  constructor(message) {
    super(message);
    this.name = "Rev2ProductChartError";
  }
}

export function projectRev2ProductChart(packageId, sourceActions) {
  const profile = PRODUCT_PROFILES[packageId];
  if (!profile) throw new Rev2ProductChartError(`unsupported rev2 product chart ${packageId}`);
  if (!Array.isArray(sourceActions) || sourceActions.length === 0) {
    throw new Rev2ProductChartError(`${packageId} requires source actions`);
  }

  const projected = sourceActions.map((source, chartIndex) => {
    const lane = profile.lanes[source.id] ?? source.lane;
    const expectedBeat = profile.beats[source.id] ?? source.expectedBeat;
    if (!Number.isInteger(lane) || lane < 1 || lane > 4) {
      throw new Rev2ProductChartError(`${source.id} projected lane must be in 1..4`);
    }
    if (!Number.isFinite(expectedBeat) || expectedBeat < 0) {
      throw new Rev2ProductChartError(`${source.id} projected beat is invalid`);
    }
    return Object.freeze({
      ...source,
      expectedBeat,
      lane,
      hand: lane <= 2 ? "left" : "right",
      sourceExpectedBeat: source.expectedBeat,
      sourceLane: source.lane,
      sourceHand: source.hand,
      chartIndex,
      chartVersion: REV2_PRODUCT_CHART_VERSION,
    });
  });

  assertRev2ChartLoad(projected);
  return Object.freeze(projected);
}

export function analyzeRev2ChartLoad(actions) {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new Rev2ProductChartError("product chart requires actions");
  }
  const ordered = [...actions].sort(compareChartActions);
  const simultaneous = new Map();
  let holds = 0;
  let left = 0;
  let right = 0;

  for (const action of ordered) {
    const beat = chartBeat(action);
    const lane = chartLane(action);
    if (!Number.isFinite(beat) || beat < 0) throw new Rev2ProductChartError(`${action.id} chart beat is invalid`);
    if (!Number.isInteger(lane) || lane < 1 || lane > 4) {
      throw new Rev2ProductChartError(`${action.id} chart lane must be in 1..4`);
    }
    const expectedHand = lane <= 2 ? "left" : "right";
    if (action.hand !== expectedHand) throw new Rev2ProductChartError(`${action.id} chart lane and hand disagree`);
    if (action.hand === "left") left += 1;
    else right += 1;
    if ((action.authoredType ?? action.type ?? action.kind) === "hold") holds += 1;
    const key = beat.toFixed(9);
    const group = simultaneous.get(key) ?? [];
    group.push(action);
    simultaneous.set(key, group);
  }

  const sameHandTransitions = [];
  const sameLaneRepeats = [];
  const sameHandTransfers = [];
  let alternatingTransitions = 0;
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    if (current.hand !== previous.hand) {
      alternatingTransitions += 1;
      continue;
    }
    const transition = Object.freeze({ from: previous.id, to: current.id, hand: current.hand });
    sameHandTransitions.push(transition);
    if (chartLane(previous) === chartLane(current)) sameLaneRepeats.push(transition);
    else sameHandTransfers.push(Object.freeze({ ...transition, fromLane: chartLane(previous), toLane: chartLane(current) }));
  }

  const doubleEvents = [...simultaneous.values()]
    .filter((group) => group.length === 2 && new Set(group.map((action) => action.hand)).size === 2)
    .map((group) => Object.freeze({ beat: chartBeat(group[0]), actionIds: Object.freeze(group.map((action) => action.id)) }));
  const invalidSimultaneous = [...simultaneous.values()].filter(
    (group) => group.length > 2 || new Set(group.map((action) => action.hand)).size !== group.length,
  );

  const boundedBurstWindows = [];
  for (let index = 0; index <= ordered.length - BURST_ACTION_COUNT; index += 1) {
    const window = ordered.slice(index, index + BURST_ACTION_COUNT);
    const spanBeats = chartBeat(window.at(-1)) - chartBeat(window[0]);
    const onsetCounts = groupByBeat(window);
    const includesDouble = [...onsetCounts.values()].some(
      (group) => group.length === 2 && new Set(group.map((action) => action.hand)).size === 2,
    );
    if (spanBeats <= BURST_WINDOW_BEATS + EPSILON && includesDouble) {
      boundedBurstWindows.push(Object.freeze({
        actionIds: Object.freeze(window.map((action) => action.id)),
        spanBeats,
      }));
    }
  }

  return Object.freeze({
    actions: ordered.length,
    hands: Object.freeze({ left, right }),
    holds,
    alternatingTransitions,
    sameHandTransitions: Object.freeze(sameHandTransitions),
    sameLaneRepeats: Object.freeze(sameLaneRepeats),
    sameHandTransfers: Object.freeze(sameHandTransfers),
    doubleEvents: Object.freeze(doubleEvents),
    invalidSimultaneous: Object.freeze(invalidSimultaneous.map((group) => Object.freeze(group.map((action) => action.id)))),
    boundedBurstWindows: Object.freeze(boundedBurstWindows),
  });
}

export function assertRev2ChartLoad(actions) {
  const load = analyzeRev2ChartLoad(actions);
  assert(load.invalidSimultaneous.length === 0, "chart exceeds one action per hand at an onset");
  assert(load.holds > 0, "chart requires an explicit hold");
  assert(load.sameLaneRepeats.length > 0, "chart requires a same-hand lane repeat");
  assert(load.sameHandTransfers.length > 0, "chart requires a transfer between one hand's lanes");
  assert(load.doubleEvents.length > 0, "chart requires a two-hand double event");
  assert(load.boundedBurstWindows.length > 0, "chart requires a bounded complex burst");
  assert(load.alternatingTransitions > load.sameHandTransitions.length, "easy chart must remain predominantly alternating");
  assert(Math.abs(load.hands.left - load.hands.right) <= 1, "easy chart must keep the two hands balanced");
  return load;
}

function compareChartActions(left, right) {
  return chartBeat(left) - chartBeat(right) || chartIndex(left) - chartIndex(right) || left.id.localeCompare(right.id);
}

function chartBeat(action) {
  return action.beat ?? action.expectedBeat;
}

function chartLane(action) {
  if (action.productLane !== undefined) return action.productLane;
  if (action.sourceLane !== undefined) return action.lane;
  return action.lane + (action.authoredLane === undefined ? 0 : 1);
}

function chartIndex(action) {
  return action.chartIndex ?? action.authoredIndex ?? Number.MAX_SAFE_INTEGER;
}

function groupByBeat(actions) {
  const groups = new Map();
  for (const action of actions) {
    const key = chartBeat(action).toFixed(9);
    const group = groups.get(key) ?? [];
    group.push(action);
    groups.set(key, group);
  }
  return groups;
}

function assert(condition, message) {
  if (!condition) throw new Rev2ProductChartError(message);
}
