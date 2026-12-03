import { WebAudioMusicEngine } from "./audio/web-audio-engine.js";
import { PassiveDiagnostics } from "./core/diagnostics.js";
import { validatePackageCatalog } from "./core/music-package.js";
import {
  createAuthoredPerformancePlan,
  createEasyPerformancePlan,
  selectNearestVisibleAction,
} from "./core/performance-events.js";
import { PerformanceSession } from "./core/performance-session.js";
import { rev2EasyAuthoringFor } from "./core/rev2-authoring.js";
import { resolveRuntimeSettings, VISUAL_SPEED_OPTIONS } from "./core/settings.js";
import { buildPerformanceSummary } from "./core/summary.js";
import { resolveTempoControl } from "./core/tempo-control.js";
import { AudioClockTransport } from "./core/transport.js";

const MISS_WINDOW_BEATS = 1.05;
const START_SAFETY_SECONDS = 0.08;
const LAYOUT_VERSION = "two-thumb-easy-rev2-product-2";
const KEYBOARD_LANES = Object.freeze({
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
  Numpad4: 3,
});

const elements = {
  setupView: document.querySelector("#setup-view"),
  setupStatus: document.querySelector("#setup-status"),
  packageSelect: document.querySelector("#package-select"),
  tempoSelect: document.querySelector("#tempo-select"),
  fixedTempoField: document.querySelector("#fixed-tempo-field"),
  manualTempoInput: document.querySelector("#manual-tempo-input"),
  manualTempoValue: document.querySelector("#manual-tempo-value"),
  manualTempoStatus: document.querySelector("#manual-tempo-status"),
  visualSpeedSelect: document.querySelector("#visual-speed-select"),
  timbreSelect: document.querySelector("#timbre-select"),
  releaseSelect: document.querySelector("#release-select"),
  spatialFxInput: document.querySelector("#spatial-fx-input"),
  startButton: document.querySelector("#start-button"),
  performanceView: document.querySelector("#performance-view"),
  performanceTitle: document.querySelector("#performance-title"),
  performanceMeta: document.querySelector("#performance-meta"),
  playfield: document.querySelector("#playfield"),
  notesLayer: document.querySelector("#notes-layer"),
  emptyTapLayer: document.querySelector("#empty-tap-layer"),
  contactLayer: document.querySelector("#contact-layer"),
  stopButton: document.querySelector("#stop-button"),
  interruptedOverlay: document.querySelector("#interrupted-overlay"),
  interruptRestartButton: document.querySelector("#interrupt-restart-button"),
  summaryView: document.querySelector("#summary-view"),
  summaryPlayed: document.querySelector("#summary-played"),
  summaryMissed: document.querySelector("#summary-missed"),
  summaryTiming: document.querySelector("#summary-timing"),
  summaryHolds: document.querySelector("#summary-holds"),
  summarySettings: document.querySelector("#summary-settings"),
  restartButton: document.querySelector("#restart-button"),
  backButton: document.querySelector("#back-button"),
};

const diagnostics = new PassiveDiagnostics();
diagnostics.installGlobal();
const engine = new WebAudioMusicEngine({ diagnostics });
let catalog = null;
let manifest = null;
let performancePlan = null;
let layout = null;
let session = null;
let selectedOptions = null;
let runtimeSettings = null;
let animationFrame = null;
let nextTransportSampleAt = 0;
let noteElements = new Map();
let contacts = new Map();
let activeKeys = new Map();

elements.startButton.addEventListener("click", prepareAndStart);
elements.restartButton.addEventListener("click", prepareAndStart);
elements.interruptRestartButton.addEventListener("click", prepareAndStart);
elements.stopButton.addEventListener("click", () => stopPerformance("manual", { showSummary: false }));
elements.backButton.addEventListener("click", () => showSetup("Выбери произведение и начни новое исполнение."));
elements.playfield.addEventListener("pointerdown", handleEmptyPointerDown);
elements.packageSelect.addEventListener("change", renderPackageOptions);
elements.tempoSelect.addEventListener("change", renderTempoContractPreview);
elements.manualTempoInput.addEventListener("input", renderManualTempoValue);
document.addEventListener("keydown", handleKeyDown);
document.addEventListener("keyup", handleKeyUp);
document.addEventListener("visibilitychange", handleVisibilityChange);
window.addEventListener("pagehide", () => {
  diagnostics.record("pagehide", {});
  stopPerformance("pagehide", { showSummary: false });
});
window.addEventListener("pageshow", () => diagnostics.record("pageshow", {}));
engine.setInterruptionHandler(() => interruptPerformance("audio-suspended"));

renderStaticOptions();
loadCatalog();

async function loadCatalog() {
  try {
    const response = await fetch("./package-catalog.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`catalog HTTP ${response.status}`);
    catalog = validatePackageCatalog(await response.json());
    renderCatalog();
  } catch (error) {
    elements.setupStatus.textContent = `Каталог музыкальных пакетов не загрузился: ${error.message}`;
    elements.startButton.disabled = true;
    elements.packageSelect.disabled = true;
  }
}

function renderCatalog() {
  elements.packageSelect.replaceChildren();
  if (catalog.packages.length === 0) {
    elements.packageSelect.append(new Option("Пакет ещё не передан", ""));
    elements.packageSelect.disabled = true;
    elements.startButton.disabled = true;
    elements.tempoSelect.disabled = true;
    elements.timbreSelect.disabled = true;
    elements.releaseSelect.disabled = true;
    elements.setupStatus.textContent =
      "Ждём проверенный web-ready пакет. Runtime не подменяет его генератором тона.";
    return;
  }

  for (const entry of catalog.packages) elements.packageSelect.append(new Option(entry.title, entry.id));
  elements.packageSelect.disabled = false;
  renderPackageOptions();
  elements.startButton.disabled = false;
  elements.setupStatus.textContent =
    "Первая команда активирует звук, проверит файлы по SHA-256 и подготовит выбранное произведение.";
}

function renderStaticOptions() {
  elements.visualSpeedSelect.replaceChildren(
    ...VISUAL_SPEED_OPTIONS.map((option) => new Option(option.label, option.id)),
  );
  elements.visualSpeedSelect.value = "readable";
  elements.spatialFxInput.checked = false;
}

function renderPackageOptions() {
  const entry = selectedCatalogEntry();
  elements.tempoSelect.replaceChildren(
    ...(entry?.tempoOptions ?? []).map((option) => new Option(option.label, option.id)),
  );
  elements.timbreSelect.replaceChildren(
    ...(entry?.timbreOptions ?? []).map((option) => new Option(option.label, option.id)),
  );
  elements.releaseSelect.replaceChildren(
    ...(entry?.releaseOptions ?? []).map((option) => new Option(option.label, option.id)),
  );
  elements.tempoSelect.disabled = !entry;
  elements.timbreSelect.disabled = !entry;
  elements.releaseSelect.disabled = !entry;
  if (entry) {
    elements.tempoSelect.value = entry.defaultTempoId;
    elements.timbreSelect.value = entry.defaultTimbreId;
    elements.releaseSelect.value = entry.defaultReleaseId;
  }
  renderTempoContractPreview();
}

function renderTempoContractPreview() {
  const entry = selectedCatalogEntry();
  if (entry?.manualTempo) {
    const control = entry.manualTempo;
    elements.fixedTempoField.hidden = true;
    elements.manualTempoInput.disabled = false;
    elements.manualTempoInput.min = String(control.minBpm);
    elements.manualTempoInput.max = String(control.maxBpm);
    elements.manualTempoInput.step = String(control.stepBpm);
    elements.manualTempoInput.value = String(control.defaultBpm);
    renderManualTempoValue();
    elements.manualTempoStatus.textContent =
      "Событийный transport: сопровождение, мотивы и визуальное время используют один BPM без смены высоты.";
    return;
  }
  const fixedTempo = entry?.tempoOptions.find((option) => option.id === elements.tempoSelect.value);
  elements.fixedTempoField.hidden = false;
  elements.manualTempoInput.disabled = true;
  elements.manualTempoInput.value = String(fixedTempo?.tempoBpm ?? 100);
  elements.manualTempoValue.value = fixedTempo ? `${fixedTempo.tempoBpm} BPM · готовый asset` : "—";
  elements.manualTempoStatus.textContent =
    "Свободный BPM заблокирован до rev2 music handoff: текущие MP3 имеют только точные готовые темпы.";
}

function renderManualTempoValue() {
  elements.manualTempoValue.value = `${elements.manualTempoInput.value} BPM · event timeline`;
}

async function prepareAndStart() {
  const entry = selectedCatalogEntry();
  if (!entry) return;
  const selection = {
    tempoId: elements.tempoSelect.value,
    manualBpm: Number(elements.manualTempoInput.value),
    timbreId: elements.timbreSelect.value,
    releaseId: elements.releaseSelect.value,
  };
  runtimeSettings = resolveRuntimeSettings({
    visualSpeedId: elements.visualSpeedSelect.value,
    spatialFx: elements.spatialFxInput.checked,
  });
  diagnostics.beginSession({
    packageId: entry.id,
    manifestSha256: entry.manifestSha256,
    layoutVersion: LAYOUT_VERSION,
    settings: {
      tempo: selection.tempoId,
      visual_speed: runtimeSettings.visualSpeed.id,
      timbre: selection.timbreId,
      release: selection.releaseId,
      spatial_fx: runtimeSettings.spatialFx,
    },
  });

  elements.startButton.disabled = true;
  elements.restartButton.disabled = true;
  elements.interruptRestartButton.disabled = true;
  elements.setupStatus.textContent = "Активируем звук и готовим музыкальный пакет…";

  try {
    await engine.activate();
    engine.configure({ spatialFx: runtimeSettings.spatialFx });
    manifest = await engine.preparePackage(entry, selection);
    selectedOptions = engine.preparedOptions;
    performancePlan = manifest.authoredActions
      ? createAuthoredPerformancePlan(manifest, {
          leadBeats: runtimeSettings.visualSpeed.leadBeats,
          missWindowBeats: MISS_WINDOW_BEATS,
        })
      : createEasyPerformancePlan(manifest, {
          ...rev2EasyAuthoringFor(manifest.id),
          leadBeats: runtimeSettings.visualSpeed.leadBeats,
          missWindowBeats: MISS_WINDOW_BEATS,
        });
    layout = performancePlan.actions;
    const tempoControl = resolveTempoControl(manifest, selectedOptions.tempo);
    elements.manualTempoValue.value = `${tempoControl.bpm} BPM · ${tempoControl.manualAvailable ? "event timeline" : "готовый asset"}`;
    diagnostics.record("layout_snapshot", {
      snapshot: layout.map((event) => ({
        action_id: event.id,
        kind: event.kind,
        source_note_ids: event.notes.map((note) => note.sourceId),
        note_count: event.notes.length,
        authored_lane: event.authoredLane ?? null,
        product_lane: event.productLane ?? event.lane + 1,
        source_expected_beat: event.sourceExpectedBeat ?? event.beat,
        hand: event.hand,
        column: event.lane,
        expected_transport_s: (event.beat * 60) / selectedOptions.tempo.tempoBpm,
        musical_duration_s: (event.musicalDurationBeats * 60) / selectedOptions.tempo.tempoBpm,
      })),
      version: LAYOUT_VERSION,
      source_note_count: performancePlan.sourceNoteCount,
      action_count: performancePlan.actions.length,
      manual_tempo: tempoControl,
    });
    beginPerformance();
  } catch (error) {
    showSetup(`Не удалось подготовить пакет: ${error.message}`);
  } finally {
    elements.startButton.disabled = catalog?.packages.length === 0;
    elements.restartButton.disabled = false;
    elements.interruptRestartButton.disabled = false;
  }
}

function beginPerformance() {
  stopPerformance("restart", { showSummary: false, preserveView: true });
  const transport = new AudioClockTransport({ now: () => engine.now(), bpm: selectedOptions.tempo.tempoBpm });
  session = new PerformanceSession({ manifest, layout, transport, audio: engine, diagnostics });
  buildNoteElements();

  elements.performanceTitle.textContent = manifest.title;
  elements.performanceMeta.textContent = `${selectedOptions.timbre.label} · ${selectedOptions.tempo.tempoBpm} BPM`;
  elements.setupView.hidden = true;
  elements.summaryView.hidden = true;
  elements.performanceView.hidden = false;
  elements.interruptedOverlay.hidden = true;

  const startAt =
    engine.now() +
    (runtimeSettings.visualSpeed.leadBeats * 60) / selectedOptions.tempo.tempoBpm +
    START_SAFETY_SECONDS;
  session.start(startAt);
  diagnostics.record("transport_start", {
    transport_s: 0,
    tempo: selectedOptions.tempo.tempoBpm,
    song_id: manifest.id,
    reason: "performance_start",
  });
  engine.sampleOutputTimestamp();
  nextTransportSampleAt = performance.now();
  animationFrame = requestAnimationFrame(renderFrame);
}

function buildNoteElements() {
  noteElements = new Map();
  const fragment = document.createDocumentFragment();

  for (const event of layout) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "note-tile";
    tile.dataset.actionId = event.id;
    tile.dataset.kind = event.kind;
    tile.dataset.lane = event.lane;
    tile.dataset.state = "pending";
    tile.dataset.noteCount = String(event.notes.length);
    tile.style.setProperty("--lane", event.lane);
    if (event.kind === "hold") {
      const tail = document.createElement("span");
      tail.className = "note-tail";
      tile.append(tail);
    }
    const head = document.createElement("span");
    head.className = "note-head";
    const mark = document.createElement("span");
    mark.className = "note-mark";
    head.append(mark);
    tile.append(head);
    tile.setAttribute(
      "aria-label",
      `${event.kind === "hold" ? "Удержание" : event.kind === "motif" ? "Короткий мотив" : "Нота"}, колонка ${event.lane + 1}`,
    );
    tile.setAttribute("aria-keyshortcuts", String(event.lane + 1));
    tile.addEventListener("pointerdown", (pointerEvent) => pressTile(pointerEvent, event, tile));
    tile.addEventListener("pointermove", (pointerEvent) => moveContact(pointerEvent));
    tile.addEventListener("pointerup", (pointerEvent) => releaseTile(pointerEvent, tile, "pointerup"));
    tile.addEventListener("pointercancel", (pointerEvent) => releaseTile(pointerEvent, tile, "pointercancel"));
    tile.addEventListener("lostpointercapture", (pointerEvent) =>
      releaseTile(pointerEvent, tile, "lostpointercapture"),
    );
    noteElements.set(event.id, tile);
    fragment.append(tile);
  }

  elements.notesLayer.replaceChildren(fragment);
}

function pressTile(pointerEvent, event, tile) {
  pointerEvent.preventDefault();
  pointerEvent.stopPropagation();
  if (!session || session.status !== "running") return;

  recordPointer("pointerdown", pointerEvent);
  const result = session.press(event.id, pointerEvent.pointerId, engine.now());
  if (!result.accepted) return;
  tile.dataset.state = "active";
  createContact(pointerEvent, event, tile);
  try {
    tile.setPointerCapture(pointerEvent.pointerId);
  } catch {
    session.release(pointerEvent.pointerId, engine.now(), "capture-failed");
    releaseContact(pointerEvent.pointerId);
    tile.dataset.state = "released";
  }
}

function releaseTile(pointerEvent, tile, reason) {
  if (!session || session.status !== "running") return;
  if (reason === "pointerup" || reason === "pointercancel") recordPointer(reason, pointerEvent);
  const result = session.release(pointerEvent.pointerId, engine.now(), reason);
  if (!result.accepted) return;
  tile.dataset.state = "released";
  releaseContact(pointerEvent.pointerId);
  if (tile.hasPointerCapture?.(pointerEvent.pointerId)) tile.releasePointerCapture(pointerEvent.pointerId);
}

function createContact(pointerEvent, event, tile) {
  const effect = document.createElement("div");
  effect.className = "contact-effect";
  effect.dataset.lane = event.lane;
  const bloom = document.createElement("span");
  bloom.className = "contact-bloom";
  const tether = document.createElement("span");
  tether.className = "contact-tether";
  const anchor = document.createElement("span");
  anchor.className = "contact-anchor";
  effect.append(bloom, tether, anchor);
  elements.contactLayer.append(effect);
  bloom.addEventListener("animationend", () => bloom.remove(), { once: true });

  const contact = { effect, tether, anchor, bloom, tile, x: 0, y: 0 };
  contacts.set(pointerEvent.pointerId, contact);
  updateContactPosition(contact, pointerEvent);
  renderContact(contact);
}

function moveContact(pointerEvent) {
  const contact = contacts.get(pointerEvent.pointerId);
  if (!contact) return;
  pointerEvent.preventDefault();
  updateContactPosition(contact, pointerEvent);
  renderContact(contact);
}

function updateContactPosition(contact, pointerEvent) {
  const bounds = elements.playfield.getBoundingClientRect();
  contact.x = pointerEvent.clientX - bounds.left;
  contact.y = pointerEvent.clientY - bounds.top;
  for (const part of [contact.anchor, contact.bloom]) {
    part.style.left = `${contact.x}px`;
    part.style.top = `${contact.y}px`;
  }
}

function renderContact(contact) {
  const playfieldBounds = elements.playfield.getBoundingClientRect();
  const headBounds = contact.tile.querySelector(".note-head").getBoundingClientRect();
  const endX = headBounds.left + headBounds.width / 2 - playfieldBounds.left;
  const endY = headBounds.top + headBounds.height / 2 - playfieldBounds.top;
  const deltaX = endX - contact.x;
  const deltaY = endY - contact.y;
  contact.tether.style.left = `${contact.x}px`;
  contact.tether.style.top = `${contact.y}px`;
  contact.tether.style.width = `${Math.hypot(deltaX, deltaY)}px`;
  contact.tether.style.transform = `rotate(${Math.atan2(deltaY, deltaX)}rad)`;
}

function releaseContact(pointerId) {
  const contact = contacts.get(pointerId);
  if (!contact) return;
  contacts.delete(pointerId);
  contact.effect.dataset.releasing = "true";
  contact.anchor.addEventListener("animationend", () => contact.effect.remove(), { once: true });
}

function clearContacts() {
  contacts.clear();
  elements.contactLayer.replaceChildren();
}

function handleEmptyPointerDown(pointerEvent) {
  if (pointerEvent.target.closest(".note-tile")) return;
  pointerEvent.preventDefault();
  if (!session || session.status !== "running") return;

  recordPointer("pointerdown", pointerEvent);
  diagnostics.record("hit_resolved", { pointer_id: pointerEvent.pointerId, result: "empty" });
  const bounds = elements.playfield.getBoundingClientRect();
  const ripple = document.createElement("span");
  ripple.className = "empty-tap";
  ripple.style.left = `${pointerEvent.clientX - bounds.left}px`;
  ripple.style.top = `${pointerEvent.clientY - bounds.top}px`;
  elements.emptyTapLayer.append(ripple);
  ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
}

function handleKeyDown(keyEvent) {
  const lane = KEYBOARD_LANES[keyEvent.code];
  if (lane === undefined || keyEvent.repeat || keyEvent.isComposing) return;
  if (!session || session.status !== "running") return;
  keyEvent.preventDefault();
  if (activeKeys.has(keyEvent.code)) return;

  const at = engine.now();
  const snapshot = session.update(at);
  const action = selectNearestVisibleAction(snapshot, lane, snapshot.beat);
  if (!action) {
    diagnostics.record("hit_resolved", { pointer_id: `key:${keyEvent.code}`, result: "empty", lane });
    return;
  }
  const pointerId = `key:${keyEvent.code}`;
  const result = session.press(action.id, pointerId, at);
  if (!result.accepted) return;
  const tile = noteElements.get(action.id);
  if (tile) tile.dataset.state = "active";
  activeKeys.set(keyEvent.code, { pointerId, tile });
  diagnostics.record("keyboard_down", { code: keyEvent.code, lane, action_id: action.id });
}

function handleKeyUp(keyEvent) {
  const active = activeKeys.get(keyEvent.code);
  if (!active) return;
  keyEvent.preventDefault();
  activeKeys.delete(keyEvent.code);
  const result = session?.release(active.pointerId, engine.now(), "keyup");
  if (result?.accepted && active.tile) active.tile.dataset.state = "released";
  diagnostics.record("keyboard_up", { code: keyEvent.code, accepted: Boolean(result?.accepted) });
}

function recordPointer(event, pointerEvent) {
  diagnostics.record(event, {
    pointer_id: pointerEvent.pointerId,
    x: pointerEvent.clientX,
    y: pointerEvent.clientY,
    is_primary: pointerEvent.isPrimary,
    pointer_type: pointerEvent.pointerType,
  });
}

function renderFrame() {
  if (!session || session.status !== "running") return;
  const at = engine.now();
  const snapshot = session.update(at);
  renderSnapshot(snapshot);
  if (performance.now() >= nextTransportSampleAt) {
    diagnostics.record("transport_sample", {
      transport_s: (snapshot.beat * 60) / selectedOptions.tempo.tempoBpm,
      tempo: selectedOptions.tempo.tempoBpm,
      song_id: manifest.id,
      reason: "animation_sample",
    });
    engine.sampleOutputTimestamp();
    nextTransportSampleAt = performance.now() + 1000;
  }

  if (snapshot.beat > manifest.durationBeats + MISS_WINDOW_BEATS + 0.1) {
    stopPerformance("complete", { showSummary: true });
    return;
  }
  animationFrame = requestAnimationFrame(renderFrame);
}

function renderSnapshot(snapshot) {
  const playfieldHeight = elements.playfield.clientHeight;
  const targetY = Math.max(120, playfieldHeight * 0.71);

  for (const note of snapshot.notes) {
    const tile = noteElements.get(note.id);
    if (!tile) continue;
    tile.dataset.state = note.state;
    const travelBeats = note.beat - note.spawnBeat;
    const spawnY = -tile.offsetHeight - 12;
    const targetTop = targetY - tile.offsetHeight;
    const pixelsPerBeat = (targetTop - spawnY) / travelBeats;
    const y = targetTop + (snapshot.beat - note.beat) * pixelsPerBeat;
    tile.style.setProperty("--note-y", `${y}px`);

    const beforeSpawn = snapshot.beat < note.spawnBeat;
    const resolvedAndGone =
      note.state !== "active" && note.state !== "pending" && snapshot.beat > note.deadlineBeat + 1.1;
    tile.hidden = beforeSpawn || resolvedAndGone;
  }

  for (const contact of contacts.values()) renderContact(contact);
}

function stopPerformance(reason, { showSummary, preserveView = false }) {
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  let finalSnapshot = null;
  if (session && session.status === "running") finalSnapshot = session.stop(reason, engine.now());
  if (finalSnapshot) {
    diagnostics.record("transport_stop", {
      transport_s: (finalSnapshot.beat * 60) / selectedOptions.tempo.tempoBpm,
      tempo: selectedOptions.tempo.tempoBpm,
      song_id: manifest.id,
      reason,
    });
    diagnostics.record("run_end", {
      reason,
      transport_s: (finalSnapshot.beat * 60) / selectedOptions.tempo.tempoBpm,
      active_voice_ids: [],
    });
  }
  session = null;
  elements.notesLayer.replaceChildren();
  elements.emptyTapLayer.replaceChildren();
  clearContacts();
  activeKeys.clear();
  elements.interruptedOverlay.hidden = true;

  if (preserveView) return;
  if (showSummary && finalSnapshot) showSummaryView(finalSnapshot);
  else if (reason !== "restart") showSetup(reasonMessage(reason));
}

function showSummaryView(snapshot) {
  const settingsSnapshot = {
    tempo: selectedOptions.tempo.id,
    tempo_bpm: selectedOptions.tempo.tempoBpm,
    visual_speed: runtimeSettings.visualSpeed.id,
    timbre: selectedOptions.timbre.id,
    release: selectedOptions.release.id,
    spatial_fx: runtimeSettings.spatialFx,
  };
  const summary = buildPerformanceSummary(snapshot, selectedOptions.tempo.tempoBpm, settingsSnapshot);
  elements.summaryPlayed.textContent = `${summary.played} из ${summary.total}`;
  elements.summaryMissed.textContent = `${summary.missed}`;
  elements.summaryTiming.textContent =
    summary.medianAbsoluteAttackErrorMs === null
      ? "нет сыгранных нот"
      : `${Math.round(summary.medianAbsoluteAttackErrorMs)} мс`;
  elements.summaryHolds.textContent = formatHoldFacts(summary.holds);
  elements.summarySettings.textContent = `${selectedOptions.tempo.tempoBpm} BPM · ${selectedOptions.timbre.label} · ${selectedOptions.release.label} · пространство ${runtimeSettings.spatialFx ? "вкл" : "выкл"}`;
  diagnostics.record("summary_snapshot", { snapshot: summary });
  elements.setupView.hidden = true;
  elements.performanceView.hidden = true;
  elements.summaryView.hidden = false;
}

function formatHoldFacts(holds) {
  if (holds.played === 0) return "нет сыгранных удержаний";
  return `${holds.shorter} короче · ${holds.close} близко · ${holds.longer} дольше`;
}

function showSetup(message) {
  elements.performanceView.hidden = true;
  elements.summaryView.hidden = true;
  elements.setupView.hidden = false;
  if (message) elements.setupStatus.textContent = message;
  elements.startButton.disabled = catalog?.packages.length === 0;
}

function handleVisibilityChange() {
  diagnostics.record("visibility_change", { state: document.visibilityState });
  if (!document.hidden) return;
  if (session?.status === "running") interruptPerformance("background");
  engine.suspend();
}

function interruptPerformance(reason) {
  if (!session || session.status !== "running") return;
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
  const frozenSnapshot = session.stop(reason, engine.now());
  diagnostics.record("audio_interruption", { reason });
  diagnostics.record("transport_stop", {
    transport_s: (frozenSnapshot.beat * 60) / selectedOptions.tempo.tempoBpm,
    tempo: selectedOptions.tempo.tempoBpm,
    song_id: manifest.id,
    reason,
  });
  session = null;
  renderSnapshot(frozenSnapshot);
  clearContacts();
  activeKeys.clear();
  elements.setupView.hidden = true;
  elements.summaryView.hidden = true;
  elements.performanceView.hidden = false;
  elements.interruptedOverlay.hidden = false;
}

function selectedCatalogEntry() {
  return catalog?.packages.find((entry) => entry.id === elements.packageSelect.value) ?? null;
}

function reasonMessage(reason) {
  if (reason === "background") return "Исполнение остановлено при уходе в фон. Можно начать заново без старых нот.";
  if (reason === "pagehide") return "Исполнение остановлено.";
  if (reason === "manual") return "Исполнение остановлено. Старые голоса и сопровождение освобождены.";
  return "Можно начать новое исполнение.";
}
