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

test("authored Mountain King maps lanes once and preserves all 24 actions and 76 notes", () => {
  const root = new URL("../", import.meta.url);
  const manifest = JSON.parse(
    fs.readFileSync(
      new URL("assets/audio/r4d-music-mountain-king-rev2-slice-01/manifest.json", root),
    ),
  );
  const authoredActions = JSON.parse(
    fs.readFileSync(
      new URL("assets/audio/r4d-music-mountain-king-rev2-slice-01/data/motif-events.json", root),
    ),
  ).actions;
  const plan = createAuthoredPerformancePlan({ ...manifest, authoredActions });

  assert.equal(plan.actions.length, 24);
  assert.equal(plan.sourceNoteCount, 76);
  assert.deepEqual(plan.actions.map((action) => action.beat), Array.from({ length: 24 }, (_, index) => index * 2));
  assert.deepEqual(plan.actions.map((action) => action.lane), Array.from({ length: 24 }, (_, index) => [0, 2, 1, 3][index % 4]));
  assert.deepEqual(
    plan.actions.filter((action) => action.kind === "hold").map((action) => action.id),
    ["mk-action-08", "mk-action-16", "mk-action-24"],
  );
  assert.equal(plan.actions.filter((action) => action.kind === "motif").length, 21);
  assert.equal(plan.actions.some((action) => action.authoredLane !== action.lane + 1), false);
  assert.equal(plan.actions.flatMap((action) => action.notes).every((note) => note.velocity > 0), true);
});
