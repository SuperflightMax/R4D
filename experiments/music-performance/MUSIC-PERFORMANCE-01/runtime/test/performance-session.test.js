import assert from "node:assert/strict";
import test from "node:test";

import { createDeterministicLayout } from "../src/core/layout.js";
import { validateMusicPackage } from "../src/core/music-package.js";
import { PerformanceSession } from "../src/core/performance-session.js";
import { AudioClockTransport } from "../src/core/transport.js";
import { FakeAudio, makePackage } from "./fixtures.js";

function createSession(packageOverrides, layoutOptions = {}) {
  const audio = new FakeAudio();
  const manifest = validateMusicPackage(makePackage(packageOverrides));
  const layout = createDeterministicLayout(manifest.events, { leadBeats: 1, missWindowBeats: 0.25, ...layoutOptions });
  const transport = new AudioClockTransport({ now: () => audio.now(), bpm: manifest.tempoOptions[0].tempoBpm });
  const session = new PerformanceSession({ manifest, layout, transport, audio });
  session.start(0);
  return { audio, manifest, layout, transport, session };
}

test("a missed tile stays silent and the next selected tile plays itself", () => {
  const { audio, session } = createSession({
    events: [
      { id: "missed", beat: 1, durationBeats: 0.5, midi: 60, kind: "short" },
      { id: "next", beat: 3, durationBeats: 0.5, midi: 62, kind: "short" },
    ],
  });

  audio.time = 1.5;
  session.update();
  assert.equal(session.press("missed", 1).accepted, false);

  audio.time = 3;
  assert.equal(session.press("next", 2).accepted, true);
  assert.deepEqual(audio.noteOns.map((call) => call.eventId), ["next"]);
  assert.equal(audio.accompanimentStarts.length, 1);
});

test("two pointers own independent voices and releasing one does not cut the other", () => {
  const { audio, session } = createSession({
    events: [
      { id: "left", beat: 2, durationBeats: 1, midi: 55, kind: "hold" },
      { id: "right", beat: 2, durationBeats: 1, midi: 67, kind: "hold" },
    ],
  });

  audio.time = 2;
  assert.equal(session.press("left", 11).accepted, true);
  assert.equal(session.press("right", 22).accepted, true);
  assert.equal(session.snapshot().activePointerCount, 2);

  audio.time = 2.4;
  session.release(11, audio.time, "pointerup");
  assert.equal(audio.noteOffs.length, 1);
  assert.equal(session.snapshot().activePointerCount, 1);
  assert.equal(session.snapshot().notes.find((note) => note.id === "right").state, "active");
});

test("a held voice survives its tile deadline until its pointer releases", () => {
  const { audio, session } = createSession({
    events: [{ id: "hold", beat: 1, durationBeats: 4, midi: 60, kind: "hold" }],
  });

  audio.time = 1;
  assert.equal(session.press("hold", 7).accepted, true);
  audio.time = 4;
  assert.equal(session.update().notes[0].state, "active");
  assert.equal(audio.noteOffs.length, 0);

  session.release(7, audio.time, "pointercancel");
  assert.equal(audio.noteOffs[0].reason, "pointercancel");
});

test("stop releases session state and stops accompaniment exactly once", () => {
  const { audio, session } = createSession({
    events: [{ id: "hold", beat: 1, durationBeats: 4, midi: 60, kind: "hold" }],
  });

  audio.time = 1;
  session.press("hold", 7);
  audio.time = 1.5;
  const snapshot = session.stop("background");

  assert.equal(snapshot.status, "stopped");
  assert.equal(snapshot.activePointerCount, 0);
  assert.equal(audio.stopCalls.length, 1);
});
