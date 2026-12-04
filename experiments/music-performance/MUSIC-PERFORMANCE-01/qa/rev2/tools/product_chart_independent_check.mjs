#!/usr/bin/env node

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { createAuthoredPerformancePlan } from "../../../runtime/src/core/performance-events.js";

const EXPECTED_COMMIT = "1dd0681a3ce406f97a57c838b6e34da85917ffc2";
const EXPECTED = {
  "r4d-music-mountain-king-rev2-slice-01": {
    double: ["mk-action-05", "mk-action-06"],
    holds: ["mk-action-08", "mk-action-16", "mk-action-24"],
    repeat: [["mk-action-01", "mk-action-02"], ["mk-action-13", "mk-action-14"]],
    transfer: [["mk-action-02", "mk-action-03"], ["mk-action-12", "mk-action-13"]],
    overrides: {
      "mk-action-02": { lane: 1 },
      "mk-action-06": { expectedBeat: 8 },
      "mk-action-07": { expectedBeat: 10 },
      "mk-action-08": { expectedBeat: 12 },
      "mk-action-13": { lane: 3 },
    },
  },
  "r4d-music-rondo-alla-turca-rev2-01": {
    double: ["rondo-action-009", "rondo-action-010"],
    holds: ["rondo-action-016", "rondo-action-032", "rondo-action-048"],
    repeat: [["rondo-action-001", "rondo-action-002"], ["rondo-action-013", "rondo-action-014"]],
    transfer: [["rondo-action-002", "rondo-action-003"], ["rondo-action-012", "rondo-action-013"]],
    overrides: {
      "rondo-action-002": { lane: 1 },
      "rondo-action-010": { expectedBeat: 8 },
      "rondo-action-013": { lane: 3 },
    },
  },
  "r4d-music-wellerman-rev2-01": {
    double: ["wellerman-action-008", "wellerman-action-009"],
    holds: ["wellerman-action-016", "wellerman-action-017"],
    repeat: [["wellerman-action-001", "wellerman-action-002"], ["wellerman-action-013", "wellerman-action-014"]],
    transfer: [["wellerman-action-002", "wellerman-action-003"], ["wellerman-action-012", "wellerman-action-013"]],
    overrides: {
      "wellerman-action-002": { lane: 1 },
      "wellerman-action-009": { expectedBeat: 14 },
      "wellerman-action-010": { expectedBeat: 15.5 },
      "wellerman-action-011": { expectedBeat: 17 },
      "wellerman-action-013": { lane: 3 },
    },
  },
};

function parseArgs(argv) {
  const args = {};
  for (let index = 2; index < argv.length; index += 2) args[argv[index].replace(/^--/, "")] = argv[index + 1];
  if (!args.repo || !args.out) throw new Error("usage: product_chart_independent_check.mjs --repo PATH --out PATH [--bundle PATH]");
  return args;
}

function readJson(filename) {
  return JSON.parse(fs.readFileSync(filename, "utf8"));
}

function sha256(filename) {
  return crypto.createHash("sha256").update(fs.readFileSync(filename)).digest("hex");
}

function pairIds(rows) {
  return rows.map((row) => [row.from, row.to]);
}

function analyze(actions) {
  const ordered = [...actions].sort((left, right) => left.beat - right.beat || left.authoredIndex - right.authoredIndex);
  let alternating = 0;
  const repeats = [];
  const transfers = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    if (previous.hand !== current.hand) alternating += 1;
    else if (previous.lane === current.lane) repeats.push({ from: previous.id, to: current.id, hand: current.hand });
    else transfers.push({ from: previous.id, to: current.id, hand: current.hand, fromLane: previous.lane + 1, toLane: current.lane + 1 });
  }
  const byBeat = new Map();
  for (const action of ordered) {
    const group = byBeat.get(action.beat) ?? [];
    group.push(action);
    byBeat.set(action.beat, group);
  }
  const doubles = [...byBeat.entries()].filter(([, group]) => group.length === 2 && new Set(group.map((row) => row.hand)).size === 2)
    .map(([beat, group]) => ({ beat, actionIds: group.map((row) => row.id) }));
  const invalidSimultaneous = [...byBeat.entries()].filter(([, group]) => group.length > 2 || new Set(group.map((row) => row.hand)).size !== group.length)
    .map(([beat, group]) => ({ beat, actionIds: group.map((row) => row.id) }));
  const bursts = [];
  for (let index = 0; index <= ordered.length - 4; index += 1) {
    const window = ordered.slice(index, index + 4);
    const spanBeats = window.at(-1).beat - window[0].beat;
    const includesDouble = doubles.some((row) => row.actionIds.every((id) => window.some((action) => action.id === id)));
    if (spanBeats <= 4 + 1e-9 && includesDouble) bursts.push({ actionIds: window.map((row) => row.id), spanBeats });
  }
  return { ordered, alternating, repeats, transfers, doubles, invalidSimultaneous, bursts };
}

const args = parseArgs(process.argv);
const repo = path.resolve(args.repo);
const out = path.resolve(args.out);
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
assert.equal(head, EXPECTED_COMMIT, "exact candidate HEAD");
const runtime = path.join(repo, "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime");
const catalog = readJson(path.join(runtime, "package-catalog.json"));
assert.deepEqual(new Set(catalog.packages.map((row) => row.id)), new Set(Object.keys(EXPECTED)), "exact rev2 catalog");

const packages = [];
const layouts = [];
for (const entry of catalog.packages) {
  const expected = EXPECTED[entry.id];
  const base = path.join(runtime, "assets/audio", entry.id);
  const manifestFile = path.join(base, "manifest.json");
  const manifest = readJson(manifestFile);
  const authoredDoc = readJson(path.join(base, "data/motif-events.json"));
  manifest.authoredActions = authoredDoc.actions;
  const planA = createAuthoredPerformancePlan(manifest);
  const planB = createAuthoredPerformancePlan(structuredClone(manifest));
  assert.deepEqual(planB, planA, `${entry.id} deterministic plan`);
  assert.match(planA.patternId, /two-thumb-easy-rev2-product-2$/, `${entry.id} product chart version`);
  assert.equal(planA.actions.length, authoredDoc.actions.length, `${entry.id} action count`);

  const changed = {};
  for (let index = 0; index < authoredDoc.actions.length; index += 1) {
    const source = authoredDoc.actions[index];
    const actual = planA.actions[index];
    assert.equal(actual.id, source.id, `${entry.id}:${source.id} action id`);
    assert.equal(actual.authoredLane, source.lane, `${entry.id}:${source.id} source lane provenance`);
    assert.equal(actual.sourceExpectedBeat, source.expectedBeat, `${entry.id}:${source.id} source beat provenance`);
    assert.equal(actual.notes.length, source.notes.length, `${entry.id}:${source.id} note count`);
    for (let noteIndex = 0; noteIndex < source.notes.length; noteIndex += 1) {
      const sourceNote = source.notes[noteIndex];
      const actualNote = actual.notes[noteIndex];
      assert.equal(actualNote.sourceId, `${source.id}-note-${String(noteIndex + 1).padStart(2, "0")}`, `${entry.id}:${source.id} deterministic note id`);
      assert.deepEqual(
        {
          note: actualNote.noteName,
          midi: actualNote.midi,
          offsetBeats: actualNote.offsetBeats,
          durationBeats: actualNote.durationBeats,
          velocity: actualNote.velocity,
          articulation: actualNote.articulation,
        },
        {
          note: sourceNote.note,
          midi: sourceNote.midi,
          offsetBeats: sourceNote.offsetBeats,
          durationBeats: sourceNote.durationBeats,
          velocity: sourceNote.velocity,
          articulation: sourceNote.articulation,
        },
        `${entry.id}:${source.id}:${noteIndex} lossless note`,
      );
    }
    const delta = {};
    if (actual.productLane !== source.lane) delta.lane = actual.productLane;
    if (actual.beat !== source.expectedBeat) delta.expectedBeat = actual.beat;
    if (Object.keys(delta).length) changed[source.id] = delta;
  }
  assert.deepEqual(changed, expected.overrides, `${entry.id} only allowed beat/lane overrides`);

  const load = analyze(planA.actions);
  assert.equal(load.invalidSimultaneous.length, 0, `${entry.id} simultaneous validity`);
  assert(load.alternating > load.repeats.length + load.transfers.length, `${entry.id} predominantly alternating`);
  assert.deepEqual(pairIds(load.repeats), expected.repeat, `${entry.id} same-lane repeats`);
  assert.deepEqual(pairIds(load.transfers), expected.transfer, `${entry.id} same-hand transfers`);
  assert.equal(load.doubles.length, 1, `${entry.id} one double`);
  assert.deepEqual(load.doubles[0].actionIds, expected.double, `${entry.id} exact double`);
  assert(load.bursts.length > 0, `${entry.id} bounded burst`);
  assert.deepEqual(planA.actions.filter((row) => row.kind === "hold").map((row) => row.id), expected.holds, `${entry.id} explicit holds`);

  packages.push({
    id: entry.id,
    manifest_sha256: sha256(manifestFile),
    pattern_id: planA.patternId,
    actions: planA.actions.length,
    notes: planA.sourceNoteCount,
    hands: Object.fromEntries(["left", "right"].map((hand) => [hand, planA.actions.filter((row) => row.hand === hand).length])),
    holds: expected.holds,
    alternating_transitions: load.alternating,
    same_lane_repeats: load.repeats,
    same_hand_transfers: load.transfers,
    double_events: load.doubles,
    bounded_bursts: load.bursts,
    allowed_product_overrides: changed,
    deterministic_plan: true,
    lossless_action_ids_and_note_fields: true,
  });
  layouts.push({
    package_id: {
      "r4d-music-mountain-king-rev2-slice-01": "r4d-music-mountain-king-rev1",
      "r4d-music-rondo-alla-turca-rev2-01": "r4d-music-rondo-alla-turca-rev1",
      "r4d-music-wellerman-rev2-01": "r4d-music-wellerman-rev1",
    }[entry.id],
    rev2_package_id: entry.id,
    difficulty: "easy",
    bpm: manifest.manualTempo.defaultBpm,
    duration_beats: authoredDoc.musicalBeats,
    v001_reference_bpm: {
      "r4d-music-mountain-king-rev2-slice-01": 104,
      "r4d-music-rondo-alla-turca-rev2-01": 120,
      "r4d-music-wellerman-rev2-01": 100,
    }[entry.id],
    snapshots: [0, 1].map(() => planA.actions.map((action) => ({
      action_id: action.id,
      beat: action.beat,
      lane: action.lane,
      hand: action.hand,
      kind: action.kind === "hold" ? "hold" : "short",
    }))),
  });
}

const result = {
  schema: "music-performance.rev2.independent-product-chart.v1",
  candidate_commit: head,
  status: "PASS_PRODUCT_CHART_SCOPE",
  packages,
  checks: {
    actual_runtime_plan_loaded: true,
    deterministic_plan: true,
    predominantly_alternating_each_piece: true,
    same_lane_repeat_each_piece: true,
    same_hand_transfer_each_piece: true,
    explicit_hold_each_piece: true,
    exact_two_hand_double_each_piece: true,
    bounded_burst_each_piece: true,
    only_allowlisted_beat_lane_projection: true,
    source_action_and_note_identity_lossless: true,
  },
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
if (args.bundle) {
  const bundle = path.resolve(args.bundle);
  fs.mkdirSync(path.dirname(bundle), { recursive: true });
  fs.writeFileSync(bundle, `${JSON.stringify({
    schema: "music-performance.rev2.candidate-layout-bundle.v1",
    candidate_commit: head,
    layouts,
  }, null, 2)}\n`);
}
console.log(JSON.stringify({ status: result.status, out, packages: packages.length }));
