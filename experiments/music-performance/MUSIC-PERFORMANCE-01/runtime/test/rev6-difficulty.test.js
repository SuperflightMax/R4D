import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  applyDifficultyDraft,
  cancelDifficultyDraft,
  changeDifficultyAxis,
  classifyDifficultyChange,
  createDifficultyBundle,
  createLegacyDifficultyState,
  DIFFICULTY_CALIBRATION_SCHEMA,
  resolveDifficultyCalibration,
  setDifficultyLinked,
  validateDifficultyCalibration,
} from "../src/core/difficulty.js";
import { defaultPackageSettings, RuntimeSettingsStore } from "../src/core/settings-store.js";

test("linked difficulty follows 1 to 10 to 1 and relinks to the last manually changed axis", () => {
  let state = createLegacyDifficultyState();
  state = changeDifficultyAxis(state, "frequency", 1);
  assert.deepEqual(state.values, { frequency: 1, fingerWork: 1, tempo: 1 });
  state = changeDifficultyAxis(state, "fingerWork", 10);
  assert.deepEqual(state.values, { frequency: 10, fingerWork: 10, tempo: 10 });
  state = changeDifficultyAxis(state, "tempo", 1);
  assert.deepEqual(state.values, { frequency: 1, fingerWork: 1, tempo: 1 });

  state = setDifficultyLinked(state, false);
  const unlinked = changeDifficultyAxis(changeDifficultyAxis(state, "frequency", 3), "fingerWork", 8);
  assert.deepEqual(unlinked.values, { frequency: 3, fingerWork: 8, tempo: 1 });
  assert.equal(unlinked.lastUserChanged, "fingerWork");
  assert.deepEqual(unlinked.manualProfile, { frequency: false, fingerWork: false, tempo: false });
  const relinked = setDifficultyLinked(unlinked, true);
  assert.deepEqual(relinked.values, { frequency: 8, fingerWork: 8, tempo: 8 });
});

test("unlink, cancel and change classification preserve atomic applied values", () => {
  const original = createDifficultyBundle(changeDifficultyAxis(createLegacyDifficultyState(), "tempo", 6));
  const manualUnlinked = changeDifficultyAxis(setDifficultyLinked(createLegacyDifficultyState(), false), "fingerWork", 7);
  assert.deepEqual(manualUnlinked.manualProfile, { frequency: true, fingerWork: false, tempo: true });
  const unlinked = setDifficultyLinked(original.draft, false);
  assert.deepEqual(unlinked.values, original.applied.values);
  assert.equal(classifyDifficultyChange(original.applied, unlinked).kind, "link-only");

  const tempoDraft = changeDifficultyAxis(unlinked, "tempo", 7);
  assert.equal(classifyDifficultyChange(original.applied, tempoDraft).kind, "tempo-only");
  const rebuildDraft = changeDifficultyAxis(tempoDraft, "fingerWork", 8);
  assert.equal(classifyDifficultyChange(original.applied, rebuildDraft).kind, "rebuild");

  const cancelled = cancelDifficultyDraft({ applied: original.applied, draft: rebuildDraft });
  assert.deepEqual(cancelled.applied, original.applied);
  assert.deepEqual(cancelled.draft, original.applied);
});

test("uncalibrated levels never become applied musical difficulty", () => {
  const applied = createLegacyDifficultyState();
  const draft = changeDifficultyAxis(applied, "frequency", 7);
  assert.throws(
    () => applyDifficultyDraft({ applied, draft }),
    /Нет точной rev6-калибровки/,
  );
  assert.equal(applied.manualTuning, true);
  assert.equal(draft.manualTuning, false);
});

test("fixture calibration changes attack moments, finger assignment and tempo independently", () => {
  const calibration = validateDifficultyCalibration(calibrationFixture());
  let state = createLegacyDifficultyState();
  state = { ...changeDifficultyAxis(state, "frequency", 4), calibrationId: calibration.calibrationId };
  state = setDifficultyLinked(state, false);
  state = changeDifficultyAxis(state, "fingerWork", 9);
  state = changeDifficultyAxis(state, "tempo", 2);
  state = { ...state, calibrationId: calibration.calibrationId };
  const resolved = resolveDifficultyCalibration(calibration, state);
  assert.equal(resolved.frequency.level, 4);
  assert.equal(resolved.fingerWork.frequencyLevel, 4);
  assert.deepEqual(resolved.fingerWork.moments.map((moment) => moment.momentId), resolved.frequency.momentIds);
  assert.equal(resolved.tempo.level, 2);
  assert.equal(resolved.tempo.preservesPitch, true);
  assert.equal(resolved.tempo.preservesLayout, true);

  const otherFinger = resolveDifficultyCalibration(calibration, { ...state, values: { ...state.values, fingerWork: 3 } });
  assert.deepEqual(otherFinger.frequency.momentIds, resolved.frequency.momentIds);
  assert.notDeepEqual(otherFinger.fingerWork, resolved.fingerWork);
  const otherTempo = resolveDifficultyCalibration(calibration, { ...state, values: { ...state.values, tempo: 8 } });
  assert.deepEqual(otherTempo.frequency, resolved.frequency);
  assert.deepEqual(otherTempo.fingerWork, resolved.fingerWork);
  assert.notEqual(otherTempo.tempo.authoredTempoScale, resolved.tempo.authoredTempoScale);
});

test("per-arrangement applied and draft difficulty survive A to B to A and reload without rounding manual settings", () => {
  const storage = new MemoryStorage();
  const entryA = entry("arrangement-a", 97.25);
  const entryB = entry("arrangement-b", 113.5);
  const store = new RuntimeSettingsStore(storage);
  const aDefaults = defaultPackageSettings(entryA);
  const bDefaults = defaultPackageSettings(entryB);
  const aDraft = changeDifficultyAxis(setDifficultyLinked(aDefaults.difficulty.applied, false), "tempo", 9);
  store.updatePackage(entryA.id, aDefaults, { difficulty: { applied: aDefaults.difficulty.applied, draft: aDraft } });
  store.updatePackage(entryB.id, bDefaults, { difficulty: createDifficultyBundle(changeDifficultyAxis(bDefaults.difficulty.applied, "frequency", 2)) });

  const reopened = new RuntimeSettingsStore(storage);
  const restoredA = reopened.package(entryA.id, aDefaults);
  const restoredB = reopened.package(entryB.id, bDefaults);
  assert.equal(restoredA.bpm, 97.25);
  assert.equal(restoredA.difficulty.applied.manualTuning, true);
  assert.equal(restoredA.difficulty.draft.values.tempo, 9);
  assert.equal(restoredB.bpm, 113.5);
  assert.deepEqual(restoredB.difficulty.applied.values, { frequency: 2, fingerWork: 2, tempo: 2 });
});

test("setup and Pult expose the same accessible 10-detent mobile difficulty block", () => {
  const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const html = fs.readFileSync(path.join(runtimeRoot, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(runtimeRoot, "styles.css"), "utf8");
  assert.equal((html.match(/data-difficulty-scope=/g) ?? []).length, 2);
  assert.equal((html.match(/data-difficulty-axis="frequency"/g) ?? []).length, 2);
  assert.equal((html.match(/data-difficulty-axis="fingerWork"/g) ?? []).length, 2);
  assert.equal((html.match(/data-difficulty-axis="tempo"/g) ?? []).length, 2);
  assert.equal((html.match(/class="difficulty-detents"/g) ?? []).length, 6);
  assert.equal((html.match(/aria-label="Двигать три параметра сложности вместе"/g) ?? []).length, 2);
  assert.match(html, /data-control-panel="game">[\s\S]*?data-difficulty-scope="control"[\s\S]*?control-comparison-card/);
  assert.match(css, /\.difficulty-axis input\[type="range"\][^{]*\{[^}]*min-height: 44px;[^}]*touch-action: pan-y;/);
  assert.match(css, /\.difficulty-link \{[^}]*min-height: 44px;/);
  assert.match(css, /@media \(max-width: 350px\)[\s\S]*?\.difficulty-axis \{ min-height: 82px; \}/);
});

function calibrationFixture() {
  const frequencyLevels = Array.from({ length: 10 }, (_, index) => {
    const level = index + 1;
    return {
      level,
      momentsPerMinute: 20 + level * 4,
      momentIds: Array.from({ length: level + 1 }, (__, moment) => `m${String(moment + 1).padStart(2, "0")}`),
    };
  });
  const fingerWorkLevels = Array.from({ length: 10 }, (_, index) => {
    const level = index + 1;
    return {
      level,
      layouts: frequencyLevels.map((frequency) => ({
        frequencyLevel: frequency.level,
        moments: frequency.momentIds.map((momentId, momentIndex) => {
          const left = (momentIndex + level) % 2 === 0;
          const hand = left ? "left" : "right";
          const lane = left ? 1 + ((momentIndex + level) % 2) : 3 + ((momentIndex + level) % 2);
          const attacks = [{ sourceAttackId: `${momentId}-main`, hand, lane }];
          if (level >= 8 && momentIndex === frequency.momentIds.length - 1) {
            attacks.push({ sourceAttackId: `${momentId}-pair`, hand: left ? "right" : "left", lane: left ? 4 : 2 });
          }
          return { momentId, attacks };
        }),
      })),
    };
  });
  return {
    schema: DIFFICULTY_CALIBRATION_SCHEMA,
    calibrationId: "fixture-calibration-v1",
    packageId: "fixture-package",
    packageVersion: "fixture-package-v1",
    frequencyLevels,
    fingerWorkLevels,
    tempoLevels: [0.65, 0.73, 0.81, 0.89, 0.95, 1, 1.08, 1.16, 1.24, 1.32].map((scale, index) => ({
      level: index + 1,
      authoredTempoScale: scale,
      preservesPitch: true,
      preservesLayout: true,
      scalesAuthoredTempoMap: true,
    })),
  };
}

function entry(id, bpm) {
  return {
    id,
    manualTempo: { defaultBpm: bpm },
    defaultTimbreId: "violin",
    defaultReleaseId: "natural",
  };
}

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, value); }
}
