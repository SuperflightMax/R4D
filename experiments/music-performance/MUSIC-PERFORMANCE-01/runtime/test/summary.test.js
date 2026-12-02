import assert from "node:assert/strict";
import test from "node:test";

import { buildPerformanceSummary } from "../src/core/summary.js";

test("summary reports median absolute attacks and readable hold-duration facts", () => {
  const notes = [
    playedNote({ id: "short", kind: "short", timingErrorBeats: -0.1 }),
    playedNote({
      id: "hold-short",
      kind: "hold",
      durationBeats: 2,
      startBeat: 2,
      releaseBeat: 3.5,
      timingErrorBeats: 0.3,
      durationErrorBeats: -0.5,
    }),
    playedNote({
      id: "hold-close",
      kind: "hold",
      durationBeats: 1,
      startBeat: 5,
      releaseBeat: 6.1,
      timingErrorBeats: 0.2,
      durationErrorBeats: 0.1,
    }),
    { id: "missed", kind: "short", state: "missed", startBeat: null, releaseBeat: null, timingErrorBeats: null, durationErrorBeats: null },
  ];
  const summary = buildPerformanceSummary(
    { notes, playedCount: 3, missedCount: 1 },
    60,
    { tempo: "original-60", visual_speed: "readable" },
  );

  assert.equal(summary.medianAbsoluteAttackErrorMs, 200);
  assert.deepEqual(
    { played: summary.holds.played, shorter: summary.holds.shorter, close: summary.holds.close, longer: summary.holds.longer },
    { played: 2, shorter: 1, close: 1, longer: 0 },
  );
  assert.equal(summary.holds.medianAbsoluteErrorMs, 300);
});

function playedNote(overrides) {
  return {
    id: "note",
    kind: "short",
    state: "released",
    durationBeats: 0.5,
    startBeat: 1,
    releaseBeat: 1.2,
    timingErrorBeats: 0,
    durationErrorBeats: -0.3,
    ...overrides,
  };
}
