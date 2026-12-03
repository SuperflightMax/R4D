import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createDeterministicLayout } from "../src/core/layout.js";
import { validateMusicPackage, validatePackageCatalog } from "../src/core/music-package.js";
import { createAuthoredPerformancePlan, createEasyPerformancePlan } from "../src/core/performance-events.js";
import { rev2EasyAuthoringFor } from "../src/core/rev2-authoring.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = validatePackageCatalog(readJson(path.join(root, "package-catalog.json")));
const report = [];

for (const entry of catalog.packages) {
  const manifestPath = path.resolve(root, entry.manifest.replace(/^\.\//, ""));
  const source = readJson(manifestPath);
  const { manifest, v1, rev2, tempos } =
    source.contractVersion === 3
      ? analyzeAuthoredRev2(source, manifestPath)
      : analyzeDerivedRev2(validateMusicPackage(source));

  for (const tempo of tempos) {
    report.push({
      packageId: manifest.id,
      tempoBpm: tempo.tempoBpm,
      durationSeconds: round((manifest.durationBeats * 60) / tempo.tempoBpm, 2),
      v1: measure(v1, manifest.durationBeats, tempo.tempoBpm),
      rev2: measure(rev2, manifest.durationBeats, tempo.tempoBpm),
      actionReduction: round(1 - rev2.length / v1.length, 3),
      noteToActionRatio: round(v1.length / rev2.length, 3),
      motifCount: rev2.filter((action) => action.kind === "motif").length,
      explicitHoldCount: rev2.filter((action) => action.kind === "hold").length,
    });
  }
}

console.log(JSON.stringify(report, null, 2));

function analyzeAuthoredRev2(manifest, manifestPath) {
  const actionsReference = manifest.data.actions.url.replace(/^\.\//, "");
  const actions = readJson(path.resolve(path.dirname(manifestPath), actionsReference)).actions;
  const authored = createAuthoredPerformancePlan({ ...manifest, authoredActions: actions }).actions;
  const v1PackageIds = {
    "r4d-music-mountain-king-rev2-slice-01": "r4d-music-mountain-king-rev1",
    "r4d-music-rondo-alla-turca-rev2-01": "r4d-music-rondo-alla-turca-rev1",
    "r4d-music-wellerman-rev2-01": "r4d-music-wellerman-rev1",
  };
  const v1PackageId = v1PackageIds[manifest.id];
  if (!v1PackageId) throw new Error(`no rev1 density baseline for ${manifest.id}`);
  const v1Manifest = validateMusicPackage(
    readJson(path.resolve(root, `assets/audio/${v1PackageId}/manifest.json`)),
  );
  return {
    manifest,
    v1: createDeterministicLayout(v1Manifest.events),
    rev2: authored,
    tempos: [manifest.manualTempo.minBpm, manifest.manualTempo.defaultBpm, manifest.manualTempo.maxBpm]
      .map((tempoBpm) => ({ tempoBpm })),
  };
}

function analyzeDerivedRev2(manifest) {
  return {
    manifest,
    v1: createDeterministicLayout(manifest.events),
    rev2: createEasyPerformancePlan(manifest, rev2EasyAuthoringFor(manifest.id)).actions,
    tempos: manifest.tempoOptions,
  };
}

function measure(actions, durationBeats, bpm) {
  const secondsPerBeat = 60 / bpm;
  const timed = actions.map((action) => ({
    ...action,
    time: action.beat * secondsPerBeat,
    hand: action.hand ?? (action.lane < 2 ? "left" : "right"),
  }));
  const onsets = groupBy(timed, (action) => action.beat);
  const singletons = [...onsets.values()].filter((group) => group.length === 1).flat();
  let alternating = 0;
  let sameHand = 0;
  let maxSameHandStreak = singletons.length > 0 ? 1 : 0;
  let streak = maxSameHandStreak;
  for (let index = 1; index < singletons.length; index += 1) {
    if (singletons[index].hand === singletons[index - 1].hand) {
      sameHand += 1;
      streak += 1;
      maxSameHandStreak = Math.max(maxSameHandStreak, streak);
    } else {
      alternating += 1;
      streak = 1;
    }
  }

  const perHand = ["left", "right"].map((hand) => {
    const handActions = timed.filter((action) => action.hand === hand);
    const intervalsMs = handActions.slice(1).map((action, index) => (action.time - handActions[index].time) * 1000);
    return {
      hand,
      actions: handActions.length,
      minimumIntervalMs: intervalsMs.length > 0 ? Math.round(Math.min(...intervalsMs)) : null,
      intervalsUnder300Ms: intervalsMs.filter((interval) => interval < 300 - 1e-9).length,
      laneRepeats: handActions.slice(1).filter((action, index) => action.lane === handActions[index].lane).length,
      laneMoves: handActions.slice(1).filter((action, index) => action.lane !== handActions[index].lane).length,
    };
  });

  return {
    actions: timed.length,
    actionsPerSecond: round(timed.length / (durationBeats * secondsPerBeat), 3),
    peakActions1s: peakInWindow(timed, 1),
    peakActions2s: peakInWindow(timed, 2),
    simultaneousPairs: [...onsets.values()].filter((group) => group.length === 2).length,
    singletonAlternationRatio: round(alternating / Math.max(1, alternating + sameHand), 3),
    sameHandTransitions: sameHand,
    maxSameHandStreak,
    perHand,
  };
}

function peakInWindow(actions, seconds) {
  let peak = 0;
  for (const action of actions) {
    peak = Math.max(
      peak,
      actions.filter((candidate) => candidate.time >= action.time && candidate.time < action.time + seconds).length,
    );
  }
  return peak;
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

function readJson(filename) {
  return JSON.parse(fs.readFileSync(filename, "utf8"));
}

function round(value, digits) {
  return Number(value.toFixed(digits));
}
