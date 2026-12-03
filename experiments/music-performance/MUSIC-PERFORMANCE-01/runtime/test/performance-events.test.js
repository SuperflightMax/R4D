import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import {
  createAuthoredPerformancePlan,
  createEasyPerformancePlan,
  selectNearestVisibleAction,
  validatePerformancePlan,
} from "../src/core/performance-events.js";
import { rev2EasyAuthoringFor } from "../src/core/rev2-authoring.js";
import { makePackage } from "./fixtures.js";

test("easy plan is deterministic, covers every source note once and alternates singleton hands", () => {
  const manifest = makePackage({
    events: Array.from({ length: 12 }, (_, index) => ({
      id: `n-${index}`,
      beat: index,
      durationBeats: 0.25,
      midi: 60 + (index % 5),
      kind: "short",
    })),
  });
  const forward = createEasyPerformancePlan(manifest, { maxMotifNotes: 2, maxMotifGapBeats: 0.5 });
  const reverse = createEasyPerformancePlan(
    { ...manifest, events: [...manifest.events].reverse() },
    { maxMotifNotes: 2, maxMotifGapBeats: 0.5 },
  );

  assert.deepEqual(forward, reverse);
  assert.equal(forward.actions.flatMap((action) => action.notes).length, 12);
  assert.deepEqual(
    forward.actions.map((action) => action.hand),
    ["left", "right", "left", "right", "left", "right", "left", "right", "left", "right", "left", "right"],
  );
  assert.equal(validatePerformancePlan(forward), forward);
});

test("motif is one action with ordered internal attacks and explicit holds remain pointer-controlled", () => {
  const manifest = makePackage({
    events: [
      { id: "a", beat: 1, durationBeats: 0.25, midi: 60, kind: "short" },
      { id: "b", beat: 1.5, durationBeats: 0.25, midi: 62, kind: "short" },
      { id: "hold", beat: 3, durationBeats: 2, midi: 64, kind: "hold" },
    ],
  });
  const plan = createEasyPerformancePlan(manifest, { explicitHoldIds: ["hold"] });

  assert.deepEqual(plan.actions[0].notes.map((note) => note.offsetBeats), [0, 0.5]);
  assert.equal(plan.actions[0].kind, "motif");
  assert.equal(plan.actions[1].kind, "hold");
});

test("nearest desktop action uses distance, then earlier beat, then stable id", () => {
  const snapshot = {
    beat: 4,
    notes: [
      { id: "later", state: "pending", lane: 2, beat: 4.5, spawnBeat: 0, deadlineBeat: 6 },
      { id: "earlier", state: "pending", lane: 2, beat: 3.5, spawnBeat: 0, deadlineBeat: 6 },
      { id: "other-lane", state: "pending", lane: 1, beat: 4, spawnBeat: 0, deadlineBeat: 6 },
    ],
  };

  assert.equal(selectNearestVisibleAction(snapshot, 2).id, "earlier");
  assert.equal(selectNearestVisibleAction(snapshot, 0), null);
});

test("remaining v001 pieces produce a bounded deterministic easy action plan", () => {
  const root = new URL("../", import.meta.url);
  const catalog = JSON.parse(fs.readFileSync(new URL("package-catalog.json", root)));

  for (const entry of catalog.packages) {
    const manifest = JSON.parse(fs.readFileSync(new URL(entry.manifest.replace("./", ""), root)));
    if (manifest.contractVersion !== 2) continue;
    const plan = createEasyPerformancePlan(manifest, rev2EasyAuthoringFor(entry.id));
    const simultaneous = Map.groupBy(plan.actions, (action) => action.beat);

    assert.ok(plan.actions.length <= Math.ceil(manifest.events.length * 0.5), entry.id);
    assert.ok([...simultaneous.values()].every((group) => group.length <= 2), entry.id);
    assert.ok(
      [...simultaneous.values()].every((group) => new Set(group.map((action) => action.hand)).size === group.length),
      entry.id,
    );
  }
});

test("all authored rev2 packages map lanes once and preserve their exact action traces", () => {
  const root = new URL("../", import.meta.url);
  const specs = [
    { id: "r4d-music-mountain-king-rev2-slice-01", actions: 24, notes: 76, holds: ["mk-action-08", "mk-action-16", "mk-action-24"] },
    { id: "r4d-music-rondo-alla-turca-rev2-01", actions: 53, notes: 128, holds: ["rondo-action-016", "rondo-action-032", "rondo-action-048"] },
    { id: "r4d-music-wellerman-rev2-01", actions: 23, notes: 51, holds: ["wellerman-action-016", "wellerman-action-017"] },
  ];

  for (const spec of specs) {
    const packageRoot = new URL(`assets/audio/${spec.id}/`, root);
    const manifest = JSON.parse(fs.readFileSync(new URL("manifest.json", packageRoot)));
    const authoredActions = JSON.parse(fs.readFileSync(new URL("data/motif-events.json", packageRoot))).actions;
    const plan = createAuthoredPerformancePlan({ ...manifest, authoredActions });

    assert.equal(plan.actions.length, spec.actions, spec.id);
    assert.equal(plan.sourceNoteCount, spec.notes, spec.id);
    assert.deepEqual(plan.actions.map((action) => action.beat), authoredActions.map((action) => action.expectedBeat), spec.id);
    assert.deepEqual(
      plan.actions.map((action) => action.lane),
      Array.from({ length: spec.actions }, (_, index) => [0, 2, 1, 3][index % 4]),
      spec.id,
    );
    assert.deepEqual(
      plan.actions.filter((action) => action.kind === "hold").map((action) => action.id),
      spec.holds,
      spec.id,
    );
    assert.deepEqual(plan.actions.map((action) => action.authoredType), authoredActions.map((action) => action.type), spec.id);
    assert.equal(
      plan.actions.every((action) => action.kind === "hold" || action.kind === (action.notes.length > 1 ? "motif" : "note")),
      true,
      spec.id,
    );
    assert.equal(plan.actions.some((action) => action.authoredLane !== action.lane + 1), false, spec.id);
    assert.equal(plan.actions.flatMap((action) => action.notes).every((note) => note.velocity > 0), true, spec.id);
  }
});
