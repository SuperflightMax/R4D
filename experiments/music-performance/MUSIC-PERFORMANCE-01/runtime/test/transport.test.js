import assert from "node:assert/strict";
import test from "node:test";

import { AudioClockTransport } from "../src/core/transport.js";

test("transport position follows only the audio clock", () => {
  let audioTime = 10;
  const transport = new AudioClockTransport({ now: () => audioTime, bpm: 120 });
  transport.startAt(10);

  audioTime = 10.5;
  assert.equal(transport.beatAt(), 1);
  audioTime = 12;
  assert.equal(transport.beatAt(), 4);
});

test("stopped transport freezes and restart gets a fresh origin", () => {
  let audioTime = 2;
  const transport = new AudioClockTransport({ now: () => audioTime, bpm: 60 });
  transport.startAt(2);
  audioTime = 5;
  assert.equal(transport.stopAt(), 3);
  audioTime = 20;
  assert.equal(transport.beatAt(), 3);

  transport.startAt(20);
  audioTime = 21.25;
  assert.equal(transport.beatAt(), 1.25);
});
