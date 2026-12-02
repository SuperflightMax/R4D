import assert from "node:assert/strict";
import test from "node:test";

import { createDeterministicLayout, LayoutError } from "../src/core/layout.js";

const events = [
  { id: "a", beat: 2, durationBeats: 0.5, midi: 60, kind: "short" },
  { id: "b", beat: 3, durationBeats: 1.5, midi: 67, kind: "hold" },
  { id: "c", beat: 5, durationBeats: 0.5, midi: 64, kind: "short" },
];

test("layout is repeatable regardless of source event order", () => {
  const forward = createDeterministicLayout(events);
  const reversed = createDeterministicLayout([...events].reverse());

  assert.deepEqual(
    forward.map(({ id, lane, spawnBeat, deadlineBeat }) => ({ id, lane, spawnBeat, deadlineBeat })),
    reversed.map(({ id, lane, spawnBeat, deadlineBeat }) => ({ id, lane, spawnBeat, deadlineBeat })),
  );
});

test("two simultaneous notes use different thumbs", () => {
  const layout = createDeterministicLayout([
    { id: "low", beat: 2, durationBeats: 1, midi: 55, kind: "short" },
    { id: "high", beat: 2, durationBeats: 1, midi: 72, kind: "short" },
  ]);

  const hands = layout.map((event) => (event.lane < 2 ? "left" : "right"));
  assert.deepEqual(new Set(hands), new Set(["left", "right"]));
});

test("layout rejects a third simultaneous finger", () => {
  assert.throws(
    () =>
      createDeterministicLayout([
        { id: "a", beat: 2, durationBeats: 1, midi: 55, kind: "short" },
        { id: "b", beat: 2, durationBeats: 1, midi: 60, kind: "short" },
        { id: "c", beat: 2, durationBeats: 1, midi: 67, kind: "short" },
      ]),
    /maximum is two/,
  );
});

test("layout rejects a new required note while both thumbs hold", () => {
  assert.throws(
    () =>
      createDeterministicLayout([
        { id: "left-hold", beat: 1, durationBeats: 4, midi: 55, kind: "hold" },
        { id: "right-hold", beat: 2, durationBeats: 3, midi: 72, kind: "hold" },
        { id: "blocked", beat: 3, durationBeats: 0.5, midi: 60, kind: "short" },
      ]),
    LayoutError,
  );
});
