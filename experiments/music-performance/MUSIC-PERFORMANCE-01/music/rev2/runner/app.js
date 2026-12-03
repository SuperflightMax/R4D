"use strict";

const ui = {
  bpm: document.querySelector("#bpm"),
  bpmValue: document.querySelector("#bpmValue"),
  start: document.querySelector("#start"),
  stop: document.querySelector("#stop"),
  trigger: document.querySelector("#trigger"),
  miss: document.querySelector("#miss"),
  status: document.querySelector("#status"),
  current: document.querySelector("#current"),
};

let ctx;
let motifs;
let accompaniment;
let instruments;
let buffers = new Map();
let activeSources = new Set();
let attempt = null;
let heldVoice = null;
let spaceDown = false;

ui.bpm.addEventListener("input", () => { ui.bpmValue.textContent = ui.bpm.value; });

function nearestZone(role, midi) {
  return instruments.roles[role].reduce((best, zone) => {
    if (!best) return zone;
    const delta = Math.abs(zone.rootMidi - midi);
    const bestDelta = Math.abs(best.rootMidi - midi);
    return delta < bestDelta || (delta === bestDelta && zone.rootMidi < best.rootMidi) ? zone : best;
  }, null);
}

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

async function loadAll() {
  [motifs, accompaniment, instruments] = await Promise.all([
    loadJson("data/motif-events.json"),
    loadJson("data/accompaniment-events.json"),
    loadJson("data/instrument-map.json"),
  ]);
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
  const zones = Object.values(instruments.roles).flat();
  await Promise.all(zones.map(async (zone) => {
    if (buffers.has(zone.assetPath)) return;
    const response = await fetch(zone.assetPath);
    if (!response.ok) throw new Error(`${zone.assetPath}: HTTP ${response.status}`);
    buffers.set(zone.assetPath, await ctx.decodeAudioData(await response.arrayBuffer()));
  }));
  ui.status.textContent = `${buffers.size} real sample assets decoded. Ready.`;
  ui.start.disabled = false;
}

function registerSource(source) {
  activeSources.add(source);
  source.addEventListener("ended", () => activeSources.delete(source), { once: true });
}

function createVoice(role, midi, when, gainValue, pan, playbackSeconds, releaseSeconds) {
  const zone = nearestZone(role, midi);
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  const panner = ctx.createStereoPanner();
  source.buffer = buffers.get(zone.assetPath);
  source.playbackRate.value = 2 ** ((midi - zone.rootMidi) / 12);
  panner.pan.value = pan;
  source.connect(gain).connect(panner).connect(ctx.destination);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), when + 0.012);
  if (Number.isFinite(playbackSeconds)) {
    const releaseAt = Math.max(when + 0.04, when + playbackSeconds);
    gain.gain.setValueAtTime(Math.max(0.0002, gainValue), releaseAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, releaseAt + releaseSeconds);
    source.start(when);
    source.stop(releaseAt + releaseSeconds + 0.025);
  } else {
    source.start(when);
  }
  registerSource(source);
  return { source, gain, zone, when };
}

function roleForTrack(track) {
  return ({
    pianoBass: "piano",
    pianoInner: "piano",
    celloSpiccato: "celloSpiccato",
    celloSustain: "celloSustain",
    timpani: "timpani",
  })[track];
}

function scheduleAccompaniment(startTime, bpm) {
  const secondsPerBeat = 60 / bpm;
  for (const [track, events] of Object.entries(accompaniment.tracks)) {
    const config = accompaniment.playback[track];
    for (const event of events) {
      createVoice(
        roleForTrack(track),
        event.midi,
        startTime + event.attackBeat * secondsPerBeat,
        event.velocity * config.gain,
        config.pan,
        event.durationBeats * secondsPerBeat,
        config.releaseSeconds,
      );
    }
  }
}

function showCurrent() {
  if (!attempt) {
    ui.current.textContent = "No active attempt.";
    return;
  }
  if (attempt.index >= motifs.actions.length) {
    ui.current.textContent = "All 24 actions handled. Stop/reset to replay.";
    ui.trigger.disabled = true;
    ui.miss.disabled = true;
    return;
  }
  const action = motifs.actions[attempt.index];
  ui.trigger.classList.toggle("hold", action.type === "hold");
  ui.trigger.textContent = action.type === "hold" ? "HOLD / Space" : "Tap / Space";
  ui.current.textContent = `Action ${attempt.index + 1}/24 · lane ${action.lane} · ${action.hand} hand · ${action.type} · ${action.notes.length} note(s)`;
}

function advance() {
  if (!attempt) return;
  attempt.index += 1;
  showCurrent();
}

function triggerDown() {
  if (!attempt || attempt.index >= motifs.actions.length || heldVoice) return;
  const action = motifs.actions[attempt.index];
  const now = ctx.currentTime + 0.012;
  const secondsPerBeat = 60 / attempt.bpm;
  if (action.type === "hold") {
    const note = action.notes[0];
    heldVoice = createVoice("soloHold", note.midi, now, note.velocity * 0.72, 0.08, Infinity, 0.42);
    return;
  }
  for (const note of action.notes) {
    createVoice(
      "soloShort",
      note.midi,
      now + note.offsetBeats * secondsPerBeat,
      note.velocity * 0.72,
      0.08,
      note.durationBeats * secondsPerBeat,
      0.16,
    );
  }
  advance();
}

function triggerUp() {
  if (!heldVoice) return;
  const now = ctx.currentTime;
  heldVoice.gain.gain.cancelScheduledValues(now);
  heldVoice.gain.gain.setValueAtTime(Math.max(heldVoice.gain.gain.value, 0.0002), now);
  heldVoice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
  try { heldVoice.source.stop(now + 0.45); } catch (_) {}
  heldVoice = null;
  advance();
}

async function startAttempt() {
  await ctx.resume();
  stopAttempt();
  const bpm = Number(ui.bpm.value);
  attempt = { bpm, index: 0, startTime: ctx.currentTime + 0.12 };
  scheduleAccompaniment(attempt.startTime, bpm);
  ui.bpm.disabled = true;
  ui.start.disabled = true;
  ui.stop.disabled = false;
  ui.trigger.disabled = false;
  ui.miss.disabled = false;
  ui.status.textContent = `Attempt active at fixed ${bpm} BPM. Solo remains user-triggered.`;
  showCurrent();
}

function stopAttempt() {
  for (const source of [...activeSources]) {
    try { source.stop(); } catch (_) {}
  }
  activeSources.clear();
  heldVoice = null;
  attempt = null;
  ui.bpm.disabled = false;
  ui.start.disabled = false;
  ui.stop.disabled = true;
  ui.trigger.disabled = true;
  ui.miss.disabled = true;
  ui.trigger.classList.remove("hold");
  ui.trigger.textContent = "Tap / Space";
  ui.status.textContent = buffers.size ? "Stopped. All scheduled sources cancelled." : "Loading real sample buffers…";
  showCurrent();
}

ui.start.disabled = true;
ui.start.addEventListener("click", startAttempt);
ui.stop.addEventListener("click", stopAttempt);
ui.trigger.addEventListener("pointerdown", (event) => { event.preventDefault(); triggerDown(); });
window.addEventListener("pointerup", triggerUp);
ui.miss.addEventListener("click", () => { if (attempt && !heldVoice) advance(); });
window.addEventListener("keydown", (event) => {
  if (event.code === "Space" && !spaceDown && attempt) {
    event.preventDefault();
    spaceDown = true;
    triggerDown();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    spaceDown = false;
    triggerUp();
  }
});

loadAll().catch((error) => {
  ui.status.textContent = `Load failed: ${error.message}`;
  console.error(error);
});
