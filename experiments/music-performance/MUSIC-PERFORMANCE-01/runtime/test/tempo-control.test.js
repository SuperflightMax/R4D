import assert from "node:assert/strict";
import test from "node:test";

import { resolveTempoControl, snapManualBpm, validateManualTempoCapability } from "../src/core/tempo-control.js";

const capability = {
  audioStrategy: "event-timeline",
  preservesPitch: true,
  accompanimentFollowsBpm: true,
  soloFollowsBpm: true,
  minBpm: 60,
  maxBpm: 120,
  stepBpm: 2,
  defaultBpm: 84,
};

test("v001 fixed assets do not pretend to provide manual BPM", () => {
  assert.deepEqual(resolveTempoControl({}, { id: "tempo-100", tempoBpm: 100 }), {
    manualAvailable: false,
    reason: "rev2-music-handoff-required",
    bpm: 100,
    fixedTempoId: "tempo-100",
  });
});

test("manual BPM contract requires one real pitch-preserving audio path", () => {
  assert.equal(validateManualTempoCapability(capability).defaultBpm, 84);
  assert.equal(snapManualBpm(91, capability), 92);
  assert.equal(resolveTempoControl({ manualTempo: capability }, { tempoBpm: 108 }).bpm, 108);
  assert.throws(
    () => validateManualTempoCapability({ ...capability, preservesPitch: false }),
    /preserve pitch/,
  );
});
