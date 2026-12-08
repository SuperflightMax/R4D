import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createConfigurablePerformancePlan, v002ControlIdentity } from "../../../runtime/src/core/configurable-layout.js";
import { createEasyPerformancePlan } from "../../../runtime/src/core/performance-events.js";
import { PerformanceSession } from "../../../runtime/src/core/performance-session.js";
import { validateMusicPackage } from "../../../runtime/src/core/music-package.js";
import { validateRev2HandoffData, validateRev2RuntimeManifest } from "../../../runtime/src/core/rev2-package.js";
import { defaultPackageSettings } from "../../../runtime/src/core/settings-store.js";
import { AudioClockTransport } from "../../../runtime/src/core/transport.js";
import { FakeAudio, makePackage } from "../../../runtime/test/fixtures.js";

const candidate = process.env.QA_CANDIDATE ?? "089fbda617b62453b50b8a1ba4561bafc30b6800";
const here = path.dirname(fileURLToPath(import.meta.url));
const runtime = path.resolve(here, "../../../runtime");
const output = path.resolve(here, `../evidence/${candidate}/candidate-contract-evidence.json`);
const catalog = JSON.parse(fs.readFileSync(path.join(runtime, "package-catalog.json"), "utf8"));

function loadRuntimeManifest(packageId) {
  const root = path.join(runtime, "assets/audio", packageId);
  const manifest = validateRev2RuntimeManifest(JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8")));
  const data = Object.fromEntries(Object.entries(manifest.data).map(([name, reference]) => [
    name,
    JSON.parse(fs.readFileSync(path.join(root, reference.url.replace(/^\.\//, "")), "utf8")),
  ]));
  const handoff = validateRev2HandoffData(manifest, data);
  return { ...manifest, authoredActions: handoff.actions.actions };
}

const layouts = catalog.packages.map((entry) => {
  const manifest = loadRuntimeManifest(entry.id);
  const defaults = { ...defaultPackageSettings(entry), layoutPreset: "custom" };
  const first = createConfigurablePerformancePlan(manifest, defaults, { leadBeats: 4 });
  const second = createConfigurablePerformancePlan(manifest, defaults, { leadBeats: 7 });
  const variant = createConfigurablePerformancePlan(manifest, {
    ...defaults,
    layoutRules: {
      ...defaults.layoutRules,
      maxGroupNotes: 1,
      maxGroupSpanBeats: 0,
      targetActionsPerBeat: 2,
      minRepeatMs: 0,
      minTransferMs: 0,
      maxSameHandSeries: 12,
      holdsEnabled: false,
      seed: "qa-independent-variant",
    },
  }, { leadBeats: 4 });
  let zeroLaneConflict = null;
  try {
    createConfigurablePerformancePlan(manifest, {
      ...defaults,
      layoutRules: { ...defaults.layoutRules, enabledLanes: [] },
    }, { leadBeats: 4 });
  } catch (error) {
    zeroLaneConflict = { name: error.name, message: error.message };
  }
  const sourceIds = first.plan.actions.flatMap((action) => action.notes.map((note) => note.sourceId));
  return {
    package_id: entry.id,
    v002_identity: v002ControlIdentity(entry.id),
    deterministic_identity: first.identity === second.identity,
    deterministic_actions: JSON.stringify(first.plan.actions) === JSON.stringify(second.plan.actions),
    visual_lead_excluded_from_identity: first.identity === second.identity,
    default_custom_identity: first.identity,
    variant_identity: variant.identity,
    materially_different_identity: first.identity !== variant.identity,
    materially_different_actions: JSON.stringify(first.plan.actions) !== JSON.stringify(variant.plan.actions),
    source_note_count: first.plan.sourceNoteCount,
    projected_source_note_count: sourceIds.length,
    unique_source_note_count: new Set(sourceIds).size,
    source_conserving: sourceIds.length === first.plan.sourceNoteCount && new Set(sourceIds).size === first.plan.sourceNoteCount,
    default_facts: first.facts,
    variant_facts: variant.facts,
    zero_lane_conflict: zeroLaneConflict,
  };
});

function makeEquivalenceSession() {
  const audio = new FakeAudio();
  const manifest = validateMusicPackage(makePackage({
    durationBeats: 10,
    events: [
      { id: "double-left", beat: 2, durationBeats: 0.5, midi: 60, kind: "short" },
      { id: "double-right", beat: 2, durationBeats: 0.5, midi: 67, kind: "short" },
      { id: "held", beat: 4, durationBeats: 2, midi: 64, kind: "hold" },
      { id: "later", beat: 7, durationBeats: 0.5, midi: 65, kind: "short" },
    ],
  }));
  const plan = createEasyPerformancePlan(manifest, { leadBeats: 2, missWindowBeats: 0.25, maxMotifGapBeats: 0.5, maxMotifSpanBeats: 1 });
  const transport = new AudioClockTransport({ now: () => audio.now(), bpm: 60 });
  const session = new PerformanceSession({ manifest, layout: plan.actions, transport, audio });
  session.start(0);
  return { audio, session, plan };
}

function normalized(snapshot) {
  return {
    beat: snapshot.beat,
    playedCount: snapshot.playedCount,
    missedCount: snapshot.missedCount,
    activePointerCount: snapshot.activePointerCount,
    notes: snapshot.notes.map((note) => ({
      id: note.id,
      state: note.state,
      startBeat: note.startBeat,
      releaseBeat: note.releaseBeat,
      timingErrorBeats: note.timingErrorBeats,
      durationErrorBeats: note.durationErrorBeats,
    })),
  };
}

function applyRecording(mode) {
  const { audio, session, plan } = makeEquivalenceSession();
  if (mode === "step") session.enterStepMode(0);
  let logical = 0;
  const advance = (beat) => {
    const delta = beat - logical;
    if (mode === "realtime") {
      audio.time = beat;
      session.update(audio.time);
    } else {
      session.stepBy(delta, audio.time);
    }
    logical = beat;
  };
  const atTwo = plan.actions.filter((action) => action.beat === 2);
  const held = plan.actions.find((action) => action.kind === "hold");
  advance(2);
  session.press(atTwo[0].id, "left", audio.time);
  session.press(atTwo[1].id, "right", audio.time);
  advance(2.2);
  session.release("left", audio.time, "pointerup");
  session.release("right", audio.time, "pointerup");
  advance(4);
  session.press(held.id, "hold", audio.time);
  advance(5.5);
  session.release("hold", audio.time, "pointerup");
  advance(8);
  return { normalized: normalized(session.snapshot(audio.time)), audio: { noteOns: audio.noteOns, noteOffs: audio.noteOffs }, actions: plan.actions.map((action) => ({ id: action.id, beat: action.beat, kind: action.kind, lane: action.lane, hand: action.hand })) };
}

const realtime = applyRecording("realtime");
const step = applyRecording("step");
const nextEventCase = makeEquivalenceSession();
nextEventCase.session.enterStepMode(0);
const beforeNext = nextEventCase.session.snapshot(0);
const afterNext = nextEventCase.session.stepToNextEvent(0);
const report = {
  schema: "r4d.music-performance.rev3.candidate-contract-independent-evidence.v1",
  candidate_commit: candidate,
  layouts,
  recording: [
    { logical_beat: 2, type: "down", contacts: ["left", "right"] },
    { logical_beat: 2.2, type: "up", contacts: ["left", "right"] },
    { logical_beat: 4, type: "down", contacts: ["hold"] },
    { logical_beat: 5.5, type: "up", contacts: ["hold"] },
    { logical_beat: 8, type: "advance" },
  ],
  realtime,
  step,
  logical_results_equal: JSON.stringify(realtime.normalized) === JSON.stringify(step.normalized),
  next_event: {
    before_beat: beforeNext.beat,
    after_beat: afterNext.beat,
    next_before: beforeNext.nextMeaningfulBeat,
    next_after: afterNext.nextMeaningfulBeat,
  },
  limitation: "This deterministic module-level check is not human playability evidence; headed browser evidence separately covers the real entry point and trusted input.",
};
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  status: layouts.every((item) => item.deterministic_identity && item.materially_different_identity && item.source_conserving) && report.logical_results_equal ? "PASS" : "FAIL",
  output,
  layouts: layouts.map((item) => ({ package_id: item.package_id, identity: item.default_custom_identity, variant: item.variant_identity, source_conserving: item.source_conserving })),
  logical_results_equal: report.logical_results_equal,
  next_event: report.next_event,
}, null, 2));
