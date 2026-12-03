import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { buildAccompanimentSchedule, playbackRateForMidi } from "../src/core/event-timeline.js";

const root = new URL("../assets/audio/r4d-music-mountain-king-rev2-slice-01/data/", import.meta.url);
const accompaniment = readJson("accompaniment-events.json");
const instruments = readJson("instrument-map.json");

test("manual 72 / 96 / 120 BPM changes event timing without changing sample pitch rates", () => {
  const schedules = [72, 96, 120].map((bpm) => buildAccompanimentSchedule(accompaniment, instruments, bpm));
  const pitchPlans = schedules.map((schedule) =>
    schedule.map(({ track, midi, assetPath, rootMidi, playbackRate }) => ({
      track,
      midi,
      assetPath,
      rootMidi,
      playbackRate,
    })),
  );

  assert.deepEqual(schedules.map((schedule) => schedule.length), [184, 184, 184]);
  assert.deepEqual(pitchPlans[0], pitchPlans[1]);
  assert.deepEqual(pitchPlans[1], pitchPlans[2]);
  assert.equal(schedules[0].at(-1).attackSeconds > schedules[1].at(-1).attackSeconds, true);
  assert.equal(schedules[1].at(-1).attackSeconds > schedules[2].at(-1).attackSeconds, true);
  assert.equal(schedules.flat().some((event) => /tempo|72|96|120/.test(event.assetPath)), false);
});

test("sample playback rate depends only on MIDI distance, not transport BPM", () => {
  assert.equal(playbackRateForMidi(60, 60), 1);
  assert.equal(playbackRateForMidi(72, 60), 2);
  assert.equal(playbackRateForMidi(48, 60), 0.5);
});

function readJson(filename) {
  return JSON.parse(fs.readFileSync(new URL(filename, root), "utf8"));
}
