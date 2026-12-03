import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { buildAccompanimentSchedule, playbackRateForMidi } from "../src/core/event-timeline.js";

const root = new URL("../assets/audio/", import.meta.url);
const specs = Object.freeze([
  Object.freeze({ id: "r4d-music-mountain-king-rev2-slice-01", bpms: [72, 96, 132], events: 184 }),
  Object.freeze({ id: "r4d-music-rondo-alla-turca-rev2-01", bpms: [84, 108, 132], events: 192 }),
  Object.freeze({ id: "r4d-music-wellerman-rev2-01", bpms: [72, 96, 120], events: 108 }),
]);

test("slow / default / fast BPM changes timing without changing pitch plans for all three pieces", () => {
  for (const spec of specs) {
    const packageRoot = new URL(`${spec.id}/data/`, root);
    const accompaniment = readJson(packageRoot, "accompaniment-events.json");
    const instruments = readJson(packageRoot, "instrument-map.json");
    const schedules = spec.bpms.map((bpm) => buildAccompanimentSchedule(accompaniment, instruments, bpm));
    const pitchPlans = schedules.map((schedule) =>
      schedule.map(({ track, midi, assetPath, rootMidi, playbackRate }) => ({
        track,
        midi,
        assetPath,
        rootMidi,
        playbackRate,
      })),
    );

    assert.deepEqual(schedules.map((schedule) => schedule.length), Array(3).fill(spec.events), spec.id);
    assert.deepEqual(pitchPlans[0], pitchPlans[1], spec.id);
    assert.deepEqual(pitchPlans[1], pitchPlans[2], spec.id);
    assert.equal(schedules[0].at(-1).attackSeconds > schedules[1].at(-1).attackSeconds, true, spec.id);
    assert.equal(schedules[1].at(-1).attackSeconds > schedules[2].at(-1).attackSeconds, true, spec.id);
    assert.equal(schedules.flat().some((event) => /tempo/.test(event.assetPath)), false, spec.id);
  }
});

test("sample playback rate depends only on MIDI distance, not transport BPM", () => {
  assert.equal(playbackRateForMidi(60, 60), 1);
  assert.equal(playbackRateForMidi(72, 60), 2);
  assert.equal(playbackRateForMidi(48, 60), 0.5);
});

function readJson(packageRoot, filename) {
  return JSON.parse(fs.readFileSync(new URL(filename, packageRoot), "utf8"));
}
