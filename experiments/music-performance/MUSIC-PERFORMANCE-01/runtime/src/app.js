import { WebAudioMusicEngine } from "./audio/web-audio-engine.js?rev=3-product-1";
import {
  analyzeLayoutFacts,
  createConfigurablePerformancePlan,
  LayoutConflictError,
  v002ControlIdentity,
} from "./core/configurable-layout.js?rev=3-product-1";
import { PassiveDiagnostics } from "./core/diagnostics.js?rev=3-product-1";
import {
  applyDifficultyDraft,
  cancelDifficultyDraft,
  changeDifficultyAxis,
  classifyDifficultyChange,
  setDifficultyLinked,
  validateDifficultyCalibration,
} from "./core/difficulty.js?rev=6-product-foundation-1";
import {
  buildRev6PerformancePlan,
  createRev6DifficultyCalibration,
  listRev6AttemptBaseAssetIds,
  loadRev6DifficultyCollection,
  REV6_DIFFICULTY_COLLECTION_META,
  Rev6DifficultyConflictError,
} from "./core/rev6-difficulty-package.js?rev=6-difficulty-v003-1";
import { retryWithTimeout } from "./core/bounded-preparation.js?rev=7-preload-1";
import { ManualStepRecorder, projectManualStepVisual } from "./core/manual-step.js?rev=3-product-fix-1";
import { validatePackageCatalog } from "./core/music-package.js";
import { createAuthoredPerformancePlan, selectNearestVisibleAction } from "./core/performance-events.js";
import { PerformanceSession } from "./core/performance-session.js?rev=3-product-1";
import {
  DEFAULT_LAYOUT_RULES,
  defaultPackageSettings,
  RuntimeSettingsStore,
} from "./core/settings-store.js?rev=3-product-fix-1";
import { VISUAL_SPEED_OPTIONS } from "./core/settings.js";
import { buildPerformanceSummary } from "./core/summary.js?rev=3-product-1";
import { AudioClockTransport } from "./core/transport.js?rev=3-product-1";
import { AuthoredTempoTransport } from "./core/authored-tempo-map.js?rev=5-astra-risk-1";
import {
  isAstraCatalogEntry,
  isAstraRuntimeMode,
  isFullAstraRuntimeMode,
  mergeAstraCatalogs,
  PUBLIC_ASTRA_CATALOG_META,
  resolveAstraCatalogDelivery,
} from "./core/astra-catalog-delivery.js?rev=5-public-1";

const MISS_WINDOW_BEATS = 1.05;
const START_SAFETY_SECONDS = 0.08;
const ASTRA_CATALOG_DELIVERY = resolveAstraCatalogDelivery({
  search: globalThis.location?.search ?? "",
  publicCatalogUrl: document.querySelector(`meta[name="${PUBLIC_ASTRA_CATALOG_META}"]`)?.content ?? "",
});
const REV6_DIFFICULTY_URL = document.querySelector(`meta[name="${REV6_DIFFICULTY_COLLECTION_META}"]`)?.content ?? "";
const LAYOUT_VERSION = "music-performance-rev3-product-fix-1";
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
const CALM_RULES = Object.freeze({
  ...DEFAULT_LAYOUT_RULES,
  targetActionsPerBeat: 0.5,
  maxGroupNotes: 4,
  maxGroupSpanBeats: 2,
  alternationPreference: 0.8,
  maxSameHandSeries: 3,
  minRepeatMs: 300,
  minTransferMs: 360,
  targetDoubleShare: 0,
  targetHoldShare: 0.05,
  seed: "rev3-calm",
});
const UI_IMAGE_ASSETS = Object.freeze([
  { path: "./assets/ui/rev2/observatory-screen-master.png", property: "--ui-observatory-screen-image", mode: "object-url" },
  { path: "./assets/ui/rev2/sprites/short-normal.png", property: "--ui-short-normal-image" },
  { path: "./assets/ui/rev2/sprites/short-down.png", property: "--ui-short-down-image" },
  { path: "./assets/ui/rev2/sprites/hold-normal.png", property: "--ui-hold-normal-image" },
  { path: "./assets/ui/rev2/sprites/hold-active.png", property: "--ui-hold-active-image" },
  { path: "./assets/ui/rev2/sprites/hold-release.png", property: "--ui-hold-release-image" },
  { path: "./assets/ui/rev2/sprites/success-consumed.png", property: "--ui-success-consumed-image" },
  { path: "./assets/ui/rev2/sprites/short-miss.png", property: "--ui-short-miss-image" },
  { path: "./assets/ui/rev2/sprites/empty-tap.png", property: "--ui-empty-tap-image" },
  { path: "./assets/ui/rev2/sprites/contact-left.png", property: "--ui-contact-left-image" },
  { path: "./assets/ui/rev2/sprites/contact-right.png", property: "--ui-contact-right-image" },
  { path: "./assets/ui/rev2/sprites/contact-two-finger.png", property: "--ui-contact-two-finger-image" },
  { path: "./assets/ui/rev2/sprites/interrupted-sigil.png", property: "--ui-interrupted-sigil-image" },
]);

const elements = Object.fromEntries(
  [
    "setup-view", "setup-status", "package-select", "tempo-select", "fixed-tempo-field",
    "manual-tempo-input", "manual-tempo-value", "manual-tempo-status", "visual-speed-select",
    "timbre-select", "release-select", "spatial-fx-input", "start-button", "preparation-retry", "performance-view",
    "performance-title", "performance-meta", "playfield", "notes-layer", "empty-tap-layer",
    "contact-layer", "control-launcher", "control-overlay", "control-shell", "control-pause-kind",
    "control-title", "continue-button", "control-song-name", "control-bpm", "control-bpm-output",
    "difficulty-cancel-button", "difficulty-apply-button",
    "warning-seconds", "warning-seconds-output", "hit-line-percent", "hit-line-output",
    "master-gain", "master-gain-output", "effects-level", "effects-level-output", "autosave-status",
    "end-attempt-button", "layout-preset", "layout-state", "layout-density", "layout-density-output",
    "layout-max-notes", "layout-max-span", "layout-alternation", "layout-alternation-output",
    "layout-max-series", "layout-repeat-ms", "layout-repeat-beats", "layout-transfer-ms",
    "layout-transfer-beats", "layout-stay-transfer", "layout-stay-transfer-output", "layout-doubles",
    "layout-double-share", "layout-holds", "layout-hold-share", "layout-seed", "layout-conflict",
    "layout-facts", "layout-revert-button", "layout-rebuild-button", "custom-set-name",
    "snapshot-identity", "snapshot-copy-button", "snapshot-copy-draft-button", "snapshot-import",
    "snapshot-validate-button", "snapshot-apply-button", "snapshot-feedback", "control-sound-state", "control-timbre",
    "control-release", "control-spatial", "solo-gain", "solo-gain-output", "accompaniment-gain",
    "accompaniment-gain-output", "preview-status", "qa-mode-state", "qa-enter-button",
    "qa-step-workspace", "qa-mini-field", "qa-mini-guide", "qa-mini-notes", "qa-mini-contacts",
    "qa-logical-time", "qa-musical-position", "qa-next-event",
    "qa-frame-button", "qa-delta-input", "qa-delta-button", "qa-next-button", "qa-held-contacts",
    "qa-log", "qa-reset-button", "qa-replay-button", "qa-snapshot-button", "qa-exit-button",
    "interrupted-overlay", "interrupt-continue-button", "interrupt-control-button", "summary-view",
    "summary-played", "summary-missed", "summary-timing", "summary-holds", "summary-settings",
    "restart-button", "back-button",
  ].map((id) => [camel(id), document.querySelector(`#${id}`)]),
);

const diagnostics = new PassiveDiagnostics();
diagnostics.installGlobal();
const engine = new WebAudioMusicEngine({ diagnostics });
const settingsStore = new RuntimeSettingsStore();
const stepRecorder = new ManualStepRecorder();

let catalog = null;
let currentEntry = null;
let manifest = null;
let performancePlan = null;
let layout = null;
let currentLayoutIdentity = null;
let currentLayoutFacts = null;
let session = null;
let selectedOptions = null;
let packageSettings = null;
let globalSettings = settingsStore.global;
let animationFrame = null;
let nextTransportSampleAt = 0;
let noteElements = new Map();
let contacts = new Map();
let activeKeys = new Map();
let controlOpen = false;
let systemInterrupted = false;
let activePreview = null;
let pendingImportedSnapshot = null;
let latestLayoutDraft = null;
let preparedUiImages = [];
let preparedUiObjectUrls = [];
let uiImagePreparation = null;
let astraCatalogError = null;
let tempoPreparation = Promise.resolve();
let tempoPreparationError = null;
let difficultyCalibration = null;
let rev6DifficultyDelivery = null;
let rev6DifficultyError = null;
let preparedRev6Build = null;

diagnostics.registerProvider("rev3-runtime", () => buildQaRuntimeSnapshot());

bindEvents();
renderStaticOptions();
loadCatalog();

async function loadCatalog() {
  try {
    const response = await fetch("./package-catalog.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`catalog HTTP ${response.status}`);
    const publicCatalog = validatePackageCatalog(await response.json());
    catalog = publicCatalog;
    if (ASTRA_CATALOG_DELIVERY.catalogUrl) {
      try {
        const astraResponse = await fetch(ASTRA_CATALOG_DELIVERY.catalogUrl, { cache: "no-store" });
        if (!astraResponse.ok) throw new Error(`${ASTRA_CATALOG_DELIVERY.mode} Astra catalog HTTP ${astraResponse.status}`);
        const astraCatalog = validatePackageCatalog(await astraResponse.json());
        catalog = mergeAstraCatalogs(publicCatalog, astraCatalog);
      } catch (error) {
        astraCatalogError = error;
      }
    }
    if (REV6_DIFFICULTY_URL) {
      try {
        rev6DifficultyDelivery = await loadRev6DifficultyCollection({ url: REV6_DIFFICULTY_URL });
      } catch (error) {
        rev6DifficultyError = error;
      }
    }
    renderCatalog();
  } catch (error) {
    elements.setupStatus.textContent = `Каталог музыкальных пакетов не загрузился: ${error.message}`;
    elements.startButton.disabled = true;
    elements.packageSelect.disabled = true;
  }
}

function bindEvents() {
  elements.startButton.addEventListener("click", prepareAndStart);
  elements.preparationRetry.addEventListener("click", prepareAndStart);
  elements.restartButton.addEventListener("click", restartWithSavedPackageSettings);
  elements.backButton.addEventListener("click", () => showSetup("Выбери произведение и начни новое исполнение."));
  elements.packageSelect.addEventListener("change", () => {
    settingsStore.setLastPackageId(elements.packageSelect.value);
    renderPackageOptions(true);
  });
  elements.tempoSelect.addEventListener("change", renderTempoContractPreview);
  elements.manualTempoInput.addEventListener("input", () => {
    renderManualTempoValue();
    saveSetupPackageControls();
  });
  elements.timbreSelect.addEventListener("change", saveSetupPackageControls);
  elements.releaseSelect.addEventListener("change", saveSetupPackageControls);
  elements.spatialFxInput.addEventListener("change", saveSetupPackageControls);
  for (const input of document.querySelectorAll("[data-difficulty-axis]")) {
    input.addEventListener("input", () => updateDifficultyDraft(input.closest("[data-difficulty-scope]"), input.dataset.difficultyAxis, input.value));
  }
  for (const input of document.querySelectorAll("[data-difficulty-link]")) {
    input.addEventListener("change", () => updateDifficultyLink(input.closest("[data-difficulty-scope]"), input.checked));
  }
  elements.visualSpeedSelect.addEventListener("change", () => {
    globalSettings = settingsStore.updateGlobal({
      warningSeconds: elements.visualSpeedSelect.value === "compact" ? 2.2 : 3.1,
    });
  });
  elements.playfield.addEventListener("pointerdown", handleEmptyPointerDown);

  // Wait for the launch gesture to finish before revealing Continue beneath it.
  elements.controlLauncher.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openControlPanel();
  });
  elements.continueButton.addEventListener("click", continuePerformance);
  elements.difficultyCancelButton.addEventListener("click", cancelDifficultyChanges);
  elements.difficultyApplyButton.addEventListener("click", applyDifficultyChanges);
  elements.endAttemptButton.addEventListener("click", () => stopPerformance("manual", { showSummary: false }));
  elements.controlOverlay.addEventListener("pointerdown", (event) => event.stopPropagation());
  elements.controlOverlay.addEventListener("pointerup", (event) => event.stopPropagation());
  elements.controlOverlay.addEventListener("pointercancel", (event) => event.stopPropagation());
  for (const tab of document.querySelectorAll("[data-control-tab]")) {
    tab.addEventListener("click", () => selectControlTab(tab.dataset.controlTab));
  }

  elements.controlBpm.addEventListener("input", previewBpmControl);
  elements.controlBpm.addEventListener("change", applyBpmControl);
  document.querySelector("#bpm-chips").addEventListener("click", (event) => {
    const button = event.target.closest("[data-bpm]");
    if (!button || button.disabled) return;
    elements.controlBpm.value = button.dataset.bpm;
    applyBpmControl();
  });
  elements.warningSeconds.addEventListener("input", applyGlobalControls);
  elements.hitLinePercent.addEventListener("input", applyGlobalControls);
  elements.masterGain.addEventListener("input", applyGlobalControls);
  elements.effectsLevel.addEventListener("input", applyGlobalControls);
  elements.controlTimbre.addEventListener("change", applySoundControls);
  elements.controlRelease.addEventListener("change", applySoundControls);
  elements.controlSpatial.addEventListener("change", applySoundControls);
  elements.soloGain.addEventListener("input", applySoundControls);
  elements.accompanimentGain.addEventListener("input", applySoundControls);
  for (const button of document.querySelectorAll("[data-preview]")) {
    button.addEventListener("click", () => togglePreview(button.dataset.preview));
  }

  const layoutInputs = [
    elements.layoutDensity, elements.layoutMaxNotes, elements.layoutMaxSpan, elements.layoutAlternation,
    elements.layoutMaxSeries, elements.layoutRepeatMs, elements.layoutTransferMs, elements.layoutStayTransfer,
    elements.layoutDoubles, elements.layoutDoubleShare, elements.layoutHolds, elements.layoutHoldShare,
    elements.layoutSeed,
    ...document.querySelectorAll("[data-layout-lane]"),
  ];
  for (const input of layoutInputs) input.addEventListener("input", handleLayoutDraftInput);
  elements.layoutPreset.addEventListener("change", chooseLayoutPreset);
  elements.layoutRevertButton.addEventListener("click", revertLayoutDraft);
  elements.layoutRebuildButton.addEventListener("click", rebuildAndRestart);
  elements.customSetName.addEventListener("input", saveCustomName);

  elements.snapshotCopyButton.addEventListener("click", () => copySettingsSnapshot(false));
  elements.snapshotCopyDraftButton.addEventListener("click", () => copySettingsSnapshot(true));
  elements.snapshotValidateButton.addEventListener("click", validateImportedSnapshot);
  elements.snapshotApplyButton.addEventListener("click", applyImportedSnapshot);

  elements.qaEnterButton.addEventListener("click", enterManualStep);
  elements.qaFrameButton.addEventListener("click", () => stepBy(1 / 60, "+1 frame"));
  elements.qaDeltaButton.addEventListener("click", () => stepBy(Number(elements.qaDeltaInput.value) / 1000, `+${elements.qaDeltaInput.value} ms`));
  elements.qaNextButton.addEventListener("click", stepToNextEvent);
  elements.qaResetButton.addEventListener("click", resetManualStepCase);
  elements.qaReplayButton.addEventListener("click", beginManualReplay);
  elements.qaSnapshotButton.addEventListener("click", copyManualStepSnapshot);
  elements.qaExitButton.addEventListener("click", exitManualStep);
  for (const laneButton of document.querySelectorAll("[data-qa-lane]")) {
    laneButton.addEventListener("pointerdown", qaLanePointerDown);
    laneButton.addEventListener("pointerup", (event) => qaLanePointerUp(event, "pointerup"));
    laneButton.addEventListener("pointercancel", (event) => qaLanePointerUp(event, "pointercancel"));
  }

  elements.interruptContinueButton.addEventListener("click", resumeSystemInterruption);
  elements.interruptControlButton.addEventListener("click", openControlFromSystemInterruption);
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("keyup", handleKeyUp);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("resize", updateGeometryOutputs);
  window.addEventListener("pagehide", () => {
    diagnostics.record("pagehide", {});
    stopPerformance("pagehide", { showSummary: false });
  });
  window.addEventListener("pageshow", () => diagnostics.record("pageshow", {}));
  engine.setInterruptionHandler(() => interruptPerformance("audio-suspended"));
}

function renderStaticOptions() {
  elements.visualSpeedSelect.replaceChildren(...VISUAL_SPEED_OPTIONS.map((option) => new Option(option.label, option.id)));
  elements.visualSpeedSelect.value = globalSettings.warningSeconds <= 2.5 ? "compact" : "readable";
  elements.spatialFxInput.checked = false;
}

async function restartWithSavedPackageSettings() {
  renderPackageOptions(false);
  await prepareAndStart();
}

function renderCatalog() {
  elements.packageSelect.replaceChildren();
  for (const entry of catalog.packages) elements.packageSelect.append(new Option(entry.title, entry.id));
  const restored = catalog.packages.some((entry) => entry.id === settingsStore.lastPackageId)
    ? settingsStore.lastPackageId
    : catalog.packages[0]?.id;
  if (restored) elements.packageSelect.value = restored;
  elements.packageSelect.disabled = catalog.packages.length === 0;
  elements.startButton.disabled = catalog.packages.length === 0;
  renderPackageOptions(false);
  elements.setupStatus.textContent = catalog.packages.length
    ? rev6DifficultyError
      ? `Rev6 difficulty handoff отклонён: ${rev6DifficultyError.message}. Публичная v009-основа не изменена.`
      : rev6DifficultyDelivery
        ? "REV6 LOCAL CANDIDATE · девять точных калибровок v003. Start заранее готовит выбранную музыкальную роль."
        : astraCatalogError
      ? `Astra catalog недоступен: ${astraCatalogError.message}. Доступны три контрольных произведения.`
      : ASTRA_CATALOG_DELIVERY.mode === "private"
        ? "PRIVATE LOCAL CANDIDATE · шесть полных уровней Astra с K:. Start проверит SHA и подготовит выбранный пакет."
        : ASTRA_CATALOG_DELIVERY.mode === "public"
          ? "PUBLIC v009 CANDIDATE · шесть уровней Astra и три контрольных произведения. Start проверит SHA и подготовит выбранный пакет."
          : "Первая команда активирует звук, проверит файлы по SHA-256 и подготовит выбранное произведение."
    : "Ждём проверенный web-ready пакет. Runtime не подменяет его генератором тона.";
}

function renderPackageOptions(userSwitch) {
  const entry = selectedCatalogEntry();
  if (!entry) return;
  const existed = settingsStore.hasPackage(entry.id);
  let restored = settingsStore.package(entry.id, defaultPackageSettings(entry));
  difficultyCalibration = readDifficultyCalibration(entry, null);
  if (difficultyCalibration) {
    const bindState = (state, firstEntry) => ({
      ...state,
      calibrationId: difficultyCalibration.calibrationId,
      manualProfile: firstEntry ? { frequency: false, fingerWork: false, tempo: false } : state.manualProfile,
      manualTuning: firstEntry ? false : state.manualTuning,
    });
    const difficulty = {
      applied: bindState(restored.difficulty.applied, !existed),
      draft: bindState(restored.difficulty.draft, !existed),
    };
    restored = settingsStore.updatePackage(entry.id, defaultPackageSettings(entry), { difficulty });
  }
  elements.tempoSelect.replaceChildren(...entry.tempoOptions.map((option) => new Option(option.label, option.id)));
  elements.timbreSelect.replaceChildren(...entry.timbreOptions.map((option) => new Option(option.label, option.id)));
  elements.releaseSelect.replaceChildren(...entry.releaseOptions.map((option) => new Option(option.label, option.id)));
  elements.tempoSelect.value = entry.defaultTempoId;
  elements.tempoSelect.disabled = false;
  elements.timbreSelect.value = restored.timbreId;
  elements.timbreSelect.disabled = false;
  elements.releaseSelect.value = restored.releaseId;
  elements.releaseSelect.disabled = false;
  elements.spatialFxInput.checked = restored.spatialFx;
  elements.visualSpeedSelect.value = settingsStore.global.warningSeconds <= 2.5 ? "compact" : "readable";
  elements.manualTempoInput.min = entry.manualTempo.minBpm;
  elements.manualTempoInput.max = entry.manualTempo.maxBpm;
  elements.manualTempoInput.step = entry.manualTempo.stepBpm;
  elements.manualTempoInput.value = restored.bpm;
  elements.fixedTempoField.hidden = true;
  elements.manualTempoInput.disabled = Boolean(entry.manualTempo.lockedToAuthoredMap);
  elements.tempoSelect.disabled = Boolean(entry.manualTempo.lockedToAuthoredMap);
  elements.timbreSelect.disabled = entry.timbreOptions.length === 1;
  elements.releaseSelect.disabled = entry.releaseOptions.length === 1;
  const referencePreview = document.querySelector('[data-preview="reference"]');
  if (referencePreview) referencePreview.hidden = !isAstraCatalogEntry(entry);
  renderManualTempoValue();
  renderDifficultyBlocks(entry, restored);
  if (userSwitch) elements.setupStatus.textContent = `Восстановлены настройки «${entry.title}».`;
}

function renderTempoContractPreview() {
  renderManualTempoValue();
}

function renderManualTempoValue() {
  const entry = selectedCatalogEntry();
  if (entry?.manualTempo.audioStrategy === "pitch-preserving-stretch") {
    elements.manualTempoValue.value = `${elements.manualTempoInput.value} BPM anchor · authored map`;
    elements.manualTempoStatus.textContent = "Granular stretch готовится до игры/Continue; высота не меняется, внутренние смены темпа сохраняются.";
  } else if (entry?.manualTempo.lockedToAuthoredMap) {
    elements.manualTempoValue.value = `${elements.manualTempoInput.value} BPM anchor · авторская карта 100%`;
    elements.manualTempoStatus.textContent = "Private risk slice сохраняет exact authored tempo map; ручное масштабирование откроется только с pitch-preserving Music handoff.";
  } else {
    elements.manualTempoValue.value = `${elements.manualTempoInput.value} BPM · event timeline`;
    elements.manualTempoStatus.textContent = "Событийный transport меняет интервалы без изменения высоты; visual warning хранится отдельно.";
  }
}

function saveSetupPackageControls() {
  const entry = selectedCatalogEntry();
  if (!entry) return;
  settingsStore.updatePackage(entry.id, defaultPackageSettings(entry), {
    bpm: Number(elements.manualTempoInput.value),
    timbreId: elements.timbreSelect.value,
    releaseId: elements.releaseSelect.value,
    spatialFx: elements.spatialFxInput.checked,
  });
}

function updateDifficultyDraft(block, axis, value) {
  const entry = block?.dataset.difficultyScope === "control" ? currentEntry : selectedCatalogEntry();
  if (!entry) return;
  const current = settingsStore.package(entry.id, defaultPackageSettings(entry));
  const draft = changeDifficultyAxis(current.difficulty.draft, axis, Number(value));
  const updated = settingsStore.updatePackage(entry.id, defaultPackageSettings(entry), {
    difficulty: { applied: current.difficulty.applied, draft },
  });
  if (currentEntry?.id === entry.id) packageSettings = updated;
  renderDifficultyBlocks(entry, updated);
  if (block?.dataset.difficultyScope === "control") markAutosaved();
}

function updateDifficultyLink(block, linked) {
  const entry = block?.dataset.difficultyScope === "control" ? currentEntry : selectedCatalogEntry();
  if (!entry) return;
  const current = settingsStore.package(entry.id, defaultPackageSettings(entry));
  const draft = setDifficultyLinked(current.difficulty.draft, linked);
  const updated = settingsStore.updatePackage(entry.id, defaultPackageSettings(entry), {
    difficulty: { applied: current.difficulty.applied, draft },
  });
  if (currentEntry?.id === entry.id) packageSettings = updated;
  renderDifficultyBlocks(entry, updated);
  if (block?.dataset.difficultyScope === "control") markAutosaved();
}

function cancelDifficultyChanges() {
  if (!currentEntry || !packageSettings) return;
  packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
    difficulty: cancelDifficultyDraft(packageSettings.difficulty),
  });
  renderDifficultyBlocks(currentEntry, packageSettings);
  showControlFeedback("Черновик сложности отменён; позиция, score и применённые значения не изменились.");
  markAutosaved();
}

async function applyDifficultyChanges() {
  if (!currentEntry || !packageSettings) return;
  const change = classifyDifficultyChange(packageSettings.difficulty.applied, packageSettings.difficulty.draft);
  if (change.kind === "none") return;
  if (["tempo-only", "rebuild"].includes(change.kind) && !difficultyCalibration) {
    showControlFeedback("Нельзя применить: exact Audio rev6 calibration для этого arrangement ещё не передана. Текущий v009 не изменён.");
    return;
  }
  if (["tempo-only", "rebuild"].includes(change.kind)) {
    const delivered = rev6DifficultyDelivery?.levels.get(currentEntry.id);
    if (!delivered) {
      showControlFeedback("Exact rev6 level manifest не найден; применённый рисунок сохранён.");
      return;
    }
    elements.difficultyApplyButton.disabled = true;
    try {
      const applied = applyDifficultyDraft(packageSettings.difficulty, difficultyCalibration);
      const built = buildRev6PerformancePlan({
        levelManifest: delivered.manifest,
        runtimeManifest: manifest,
        catalogEntry: currentEntry,
        difficultyState: applied.bundle.applied,
        leadBeats: visualLeadBeats(),
        missWindowBeats: MISS_WINDOW_BEATS,
      });
      const bpm = difficultyBpm(currentEntry, delivered.manifest, built.resolved);
      await engine.prepareDifficultyAssets({
        calibrationId: delivered.manifest.calibrationId,
        assetBaseUrl: rev6DifficultyDelivery.collectionUrl,
        assets: built.runtimeAssets,
        baseAssetIds: listRev6AttemptBaseAssetIds(manifest, built.plan),
        manualBpm: bpm,
        onProgress: (progress) => renderPreparationProgress(progress, { control: true }),
      });
      const state = { ...applied.bundle.applied, layoutIdentity: built.resolved.identity };
      packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
        bpm,
        difficulty: { applied: state, draft: state },
      });
      preparedRev6Build = built;
      if (change.kind === "tempo-only") {
        applyPreparedAudioOptions();
        session.setBpm(bpm, engine.now());
        session.updateVisualLead(visualLeadBeats());
        renderDifficultyBlocks(currentEntry, packageSettings);
        populateControlPanel(session.snapshot(engine.now()));
        showControlFeedback(`Применено ${formatDifficultyValues(state.values)} · ${bpm} BPM. Позиция и рисунок сохранены; Continue продолжит без catch-up.`);
      } else {
        applyPreparedAudioOptions();
        applyStoredLayout();
        renderDifficultyBlocks(currentEntry, packageSettings);
        beginPerformance();
      }
      markAutosaved();
      diagnostics.record("difficulty_applied", {
        change_kind: change.kind,
        calibration_id: delivered.manifest.calibrationId,
        identity: built.resolved.identity,
        values: state.values,
        facts: built.facts,
        restart_count: change.kind === "rebuild" ? 1 : 0,
        pitch_preserved: true,
      });
    } catch (error) {
      if (error instanceof Rev6DifficultyConflictError) renderDifficultyConflict(error);
      else showControlFeedback(`Сложность не применена: ${error.message}`);
    } finally {
      elements.difficultyApplyButton.disabled = false;
    }
    return;
  }
  const applied = applyDifficultyDraft(packageSettings.difficulty);
  packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
    difficulty: applied.bundle,
  });
  renderDifficultyBlocks(currentEntry, packageSettings);
  showControlFeedback("Связь осей применена без restart; музыкальные значения и позиция не изменились.");
  markAutosaved();
}

function renderDifficultyConflict(error) {
  const proposal = formatDifficultyValues(error.proposal);
  const appliedIdentity = packageSettings.difficulty.applied.layoutIdentity ?? currentLayoutIdentity;
  for (const state of document.querySelectorAll("[data-difficulty-state]")) {
    state.dataset.state = "pending";
    state.textContent = `Конфликт: ${error.message} Ближайший рабочий выбор ${proposal}; значения не изменены. Действует ${appliedIdentity}.`;
  }
  showControlFeedback(`Конфликт не применён · предложение ${proposal} · Cancel сохранит ${appliedIdentity}`);
  diagnostics.record("difficulty_conflict", {
    values: error.values,
    proposal: error.proposal,
    facts: error.facts,
    applied_identity: appliedIdentity,
    mutated: false,
  });
}

function renderDifficultyBlocks(entry, settings) {
  if (!entry || !settings?.difficulty) return;
  const { applied, draft } = settings.difficulty;
  const change = classifyDifficultyChange(applied, draft);
  const calibrationReady = Boolean(difficultyCalibration?.packageId === entry.id);
  const metrics = calibrationReady ? difficultyMetrics(entry, draft.values) : null;
  for (const block of document.querySelectorAll("[data-difficulty-scope]")) {
    for (const input of block.querySelectorAll("[data-difficulty-axis]")) {
      const axis = input.dataset.difficultyAxis;
      input.value = draft.values[axis];
      input.setAttribute("aria-valuetext", `${difficultyAxisLabel(axis)} ${draft.values[axis]}. ${metrics?.[axis] ?? "Точная rev6-калибровка ещё не передана"}`);
    }
    for (const output of block.querySelectorAll("[data-difficulty-output]")) output.value = draft.values[output.dataset.difficultyOutput];
    for (const metric of block.querySelectorAll("[data-difficulty-metrics]")) {
      metric.textContent = metrics?.[metric.dataset.difficultyMetrics] ?? (
        metric.dataset.difficultyMetrics === "frequency"
          ? "Недоступно: ждём точные attack moments"
          : metric.dataset.difficultyMetrics === "fingerWork"
            ? "Недоступно: ждём точные руки и пары"
            : "Недоступно: ждём authored tempo map"
      );
    }
    const sourceMarker = block.querySelector("[data-difficulty-source-marker]");
    const sourceLevel = calibrationReady
      ? difficultyCalibration.tempoLevels.find((level) => Math.abs(level.authoredTempoScale - 1) < 1e-9)?.level ?? null
      : null;
    sourceMarker.hidden = sourceLevel === null;
    if (sourceLevel !== null) sourceMarker.style.setProperty("--source-marker-left", `${((sourceLevel - 1) / 9) * 100}%`);
    const link = block.querySelector("[data-difficulty-link]");
    link.checked = draft.linked;
    const state = block.querySelector("[data-difficulty-state]");
    const exactManual = `exact ${settings.bpm} BPM · layout ${settings.appliedLayoutIdentity ?? settings.layoutPreset}`;
    if (change.kind === "none") {
      state.dataset.state = applied.manualTuning ? "manual" : calibrationReady ? "ready" : "pending";
      state.textContent = applied.manualTuning
        ? `Ручная донастройка: ${exactManual}. Уровни 1–10 не округляют эти значения.`
        : calibrationReady
          ? `Применено ${formatDifficultyValues(applied.values)} · ${difficultyCalibration.calibrationId}`
          : `Сохранено ${formatDifficultyValues(applied.values)}, но exact Audio rev6 calibration ещё не передана; звучит ${exactManual}.`;
    } else {
      state.dataset.state = "pending";
      const action = change.kind === "tempo-only"
        ? "после Apply продолжение с той же позиции"
        : change.kind === "rebuild"
          ? "после Apply требуется перестроение и restart"
          : "изменится только связь осей, без restart";
      state.textContent = `Черновик ${formatDifficultyValues(draft.values)} · ${action}. ${calibrationReady ? "Калибровка найдена." : `Пока не применяется: Audio handoff отсутствует; продолжает действовать ${exactManual}.`}`;
    }
    const hint = block.querySelector("[data-difficulty-link-hint]");
    hint.textContent = draft.linked
      ? `Связано · последнее ручное изменение: ${difficultyAxisLabel(draft.lastUserChanged)}.`
      : `При повторном связывании все три станут ${draft.values[draft.lastUserChanged]} — по «${difficultyAxisLabel(draft.lastUserChanged)}».`;
  }
  if (elements.difficultyCancelButton) elements.difficultyCancelButton.disabled = change.kind === "none";
  if (elements.difficultyApplyButton) {
    elements.difficultyApplyButton.disabled = change.kind === "none" || (["tempo-only", "rebuild"].includes(change.kind) && !calibrationReady);
    elements.difficultyApplyButton.textContent = change.kind === "tempo-only"
      ? "Применить и продолжить"
      : change.kind === "rebuild"
        ? "Перестроить и начать заново"
        : "Применить без restart";
  }
}

function readDifficultyCalibration(entry, preparedManifest) {
  const delivered = rev6DifficultyDelivery?.levels.get(entry?.id)?.manifest ?? null;
  if (delivered) {
    try {
      return createRev6DifficultyCalibration(delivered, entry);
    } catch (error) {
      diagnostics.record("difficulty_calibration_rejected", { package_id: entry?.id, reason: error.message });
      return null;
    }
  }
  const candidate = preparedManifest?.difficultyCalibration ?? entry?.difficultyCalibration ?? null;
  if (!candidate) return null;
  try {
    const calibration = validateDifficultyCalibration(candidate);
    if (calibration.packageId !== entry.id || calibration.packageVersion !== entry.manifestSha256) {
      throw new Error("package identity не совпадает");
    }
    return calibration;
  } catch (error) {
    diagnostics.record("difficulty_calibration_rejected", { package_id: entry?.id, reason: error.message });
    return null;
  }
}

function formatDifficultyValues(values) {
  return `${values.frequency}/${values.fingerWork}/${values.tempo}`;
}

function difficultyAxisLabel(axis) {
  return axis === "frequency" ? "Частота плашек" : axis === "fingerWork" ? "Работа пальцев" : "Темп музыки";
}

function difficultyMetrics(entry, values) {
  const frequency = difficultyCalibration.frequencyLevels[values.frequency - 1];
  const layout = difficultyCalibration.fingerWorkLevels[values.fingerWork - 1].layouts[values.frequency - 1];
  const tempo = difficultyCalibration.tempoLevels[values.tempo - 1];
  const presses = layout.moments.reduce((sum, moment) => sum + moment.attacks.length, 0);
  const pairs = layout.moments.filter((moment) => moment.attacks.length === 2).length;
  let series = 0;
  let maxSeries = 0;
  let previousHand = null;
  for (const moment of layout.moments) {
    const hand = moment.attacks.length === 1 ? moment.attacks[0].hand : "pair";
    series = hand === previousHand && hand !== "pair" ? series + 1 : 1;
    maxSeries = Math.max(maxSeries, series);
    previousHand = hand;
  }
  const sourceBpm = entry.manualTempo?.defaultBpm ?? entry.tempoOptions?.[0]?.tempoBpm ?? 100;
  return {
    frequency: `${frequency.momentIds.length} моментов · ${presses} нажатий`,
    fingerWork: `${pairs} пар · серия рукой ≤${maxSeries}`,
    tempo: `${Math.round(tempo.authoredTempoScale * 100)}% исходного · ≈${Math.round(sourceBpm * tempo.authoredTempoScale)} BPM`,
  };
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result), { once: true });
    reader.addEventListener("error", () => reject(reader.error ?? new Error("UI image conversion failed")), { once: true });
    reader.readAsDataURL(blob);
  });
}

function prepareUiImages() {
  if (uiImagePreparation) return uiImagePreparation;
  const objectUrls = [];
  uiImagePreparation = Promise.all(UI_IMAGE_ASSETS.map(async (asset) => {
    const blob = await retryWithTimeout(async ({ signal }) => {
      const response = await fetch(asset.path, { cache: "no-store", signal });
      if (!response.ok) throw new Error(`${asset.path} HTTP ${response.status}`);
      return response.blob();
    }, {
      resource: { id: asset.path },
      onAttempt: (event) => diagnostics.record(`ui_preparation_${event.phase}`, event),
    });
    const sourceUrl = asset.mode === "object-url" ? URL.createObjectURL(blob) : await blobToDataUrl(blob);
    if (asset.mode === "object-url") objectUrls.push(sourceUrl);
    const image = new Image();
    image.decoding = "async";
    image.src = sourceUrl;
    await image.decode();
    return { asset, sourceUrl, image };
  })).then((ready) => {
    for (const { asset, sourceUrl } of ready) {
      document.documentElement.style.setProperty(asset.property, `url("${sourceUrl}")`);
    }
    preparedUiImages = ready.map(({ image }) => image);
    preparedUiObjectUrls = objectUrls;
    diagnostics.record("ui_resources_ready", { count: preparedUiImages.length, mode: "data-url+object-url" });
    return preparedUiImages;
  }).catch((error) => {
    for (const objectUrl of objectUrls) URL.revokeObjectURL(objectUrl);
    preparedUiImages = [];
    preparedUiObjectUrls = [];
    uiImagePreparation = null;
    throw new Error(`UI images were not prepared: ${error.message}`);
  });
  return uiImagePreparation;
}

async function prepareAndStart() {
  const entry = selectedCatalogEntry();
  if (!entry) return;
  currentEntry = entry;
  tempoPreparation = Promise.resolve();
  tempoPreparationError = null;
  settingsStore.setLastPackageId(entry.id);
  globalSettings = settingsStore.updateGlobal({
    warningSeconds: elements.visualSpeedSelect.value === "compact" ? 2.2 : 3.1,
  });
  packageSettings = settingsStore.updatePackage(entry.id, defaultPackageSettings(entry), {
    bpm: Number(elements.manualTempoInput.value),
    timbreId: elements.timbreSelect.value,
    releaseId: elements.releaseSelect.value,
    spatialFx: elements.spatialFxInput.checked,
  });
  diagnostics.beginSession({
    packageId: entry.id,
    manifestSha256: entry.manifestSha256,
    layoutVersion: LAYOUT_VERSION,
    settings: diagnosticSettings(),
  });

  setPreparationDisabled(true);
  elements.preparationRetry.hidden = true;
  elements.setupStatus.textContent = "Активируем звук и готовим музыкальный пакет…";
  try {
    const uiPreparation = prepareUiImages();
    await engine.activate();
    engine.configure({
      spatialFx: packageSettings.spatialFx,
      effectsLevel: globalSettings.effectsLevel,
      masterGain: globalSettings.masterGain,
    });
    difficultyCalibration = readDifficultyCalibration(entry, null);
    const rev6Candidate = createRev6StartCandidate(entry);
    const closureKey = rev6Candidate
      ? `${rev6Candidate.delivered.manifest.calibrationId}:${formatDifficultyValues(rev6Candidate.state.values)}`
      : `authored:${packageSettings.bpm}`;
    manifest = await engine.preparePackage(entry, {
      tempoId: entry.defaultTempoId,
      manualBpm: packageSettings.bpm,
      timbreId: packageSettings.timbreId,
      releaseId: packageSettings.releaseId,
    }, {
      closureKey,
      onProgress: renderPreparationProgress,
      resolveAstraClosure(runtimeManifest) {
        return resolveAstraStartClosure(runtimeManifest, rev6Candidate);
      },
    });
    difficultyCalibration = readDifficultyCalibration(entry, manifest);
    commitRev6StartCandidate(rev6Candidate, manifest);
    renderDifficultyBlocks(entry, packageSettings);
    await uiPreparation;
    applyPreparedAudioOptions();
    applyStoredLayout();
    beginPerformance();
  } catch (error) {
    showSetup(`Не удалось подготовить выбранную попытку: ${error.message}`);
    elements.preparationRetry.hidden = false;
  } finally {
    setPreparationDisabled(false);
  }
}

function createRev6StartCandidate(entry) {
  preparedRev6Build = null;
  const delivered = rev6DifficultyDelivery?.levels.get(entry.id);
  if (!delivered || !difficultyCalibration) return null;
  const change = classifyDifficultyChange(packageSettings.difficulty.applied, packageSettings.difficulty.draft);
  if (change.kind === "none" && packageSettings.difficulty.applied.manualTuning) return null;
  const candidateBundle = change.kind === "none"
    ? packageSettings.difficulty
    : applyDifficultyDraft(packageSettings.difficulty, difficultyCalibration).bundle;
  return { delivered, state: candidateBundle.applied, built: null, bpm: null };
}

function resolveAstraStartClosure(runtimeManifest, candidate) {
  if (!candidate) {
    const plan = createAuthoredPerformancePlan(runtimeManifest, {
      leadBeats: visualLeadBeats(),
      missWindowBeats: MISS_WINDOW_BEATS,
    });
    return {
      baseAssetIds: listRev6AttemptBaseAssetIds(runtimeManifest, plan),
      additionalAssets: [],
      manualBpm: packageSettings.bpm,
    };
  }
  const built = buildRev6PerformancePlan({
    levelManifest: candidate.delivered.manifest,
    runtimeManifest,
    catalogEntry: currentEntry,
    difficultyState: candidate.state,
    leadBeats: visualLeadBeats(),
    missWindowBeats: MISS_WINDOW_BEATS,
  });
  candidate.built = built;
  candidate.bpm = difficultyBpm(currentEntry, candidate.delivered.manifest, built.resolved);
  return {
    baseAssetIds: listRev6AttemptBaseAssetIds(runtimeManifest, built.plan),
    additionalAssets: built.runtimeAssets.map((asset) => ({
      ...asset,
      baseUrl: rev6DifficultyDelivery.collectionUrl,
    })),
    calibrationId: candidate.delivered.manifest.calibrationId,
    manualBpm: candidate.bpm,
  };
}

function commitRev6StartCandidate(candidate, runtimeManifest) {
  if (!candidate) {
    preparedRev6Build = null;
    return;
  }
  if (!candidate.built) {
    candidate.built = buildRev6PerformancePlan({
      levelManifest: candidate.delivered.manifest,
      runtimeManifest,
      catalogEntry: currentEntry,
      difficultyState: candidate.state,
      leadBeats: visualLeadBeats(),
      missWindowBeats: MISS_WINDOW_BEATS,
    });
    candidate.bpm = difficultyBpm(currentEntry, candidate.delivered.manifest, candidate.built.resolved);
  }
  const state = candidate.state;
  const built = candidate.built;
  const difficulty = {
    applied: { ...state, layoutIdentity: built.resolved.identity },
    draft: { ...state, layoutIdentity: built.resolved.identity },
  };
  packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
    bpm: candidate.bpm,
    difficulty,
  });
  preparedRev6Build = built;
  diagnostics.record("difficulty_configuration_prepared", {
    calibration_id: candidate.delivered.manifest.calibrationId,
    identity: built.resolved.identity,
    values: built.resolved.values,
    facts: built.facts,
    bpm: candidate.bpm,
    closure_assets: built.runtimeAssets.length,
    closure_bytes: built.runtimeAssets.reduce((sum, asset) => sum + asset.bytes, 0),
    pitch_preserved: true,
    playback_rate: 1,
  });
}

function renderPreparationProgress(progress, { control = false } = {}) {
  const loaded = Number(progress.loaded ?? 0);
  const total = Number(progress.total ?? 0);
  const bytes = `${formatBytes(progress.loadedBytes ?? 0)} / ${formatBytes(progress.totalBytes ?? 0)}`;
  const retries = progress.retries ? ` · повторов ${progress.retries}` : "";
  const activity = progress.phase === "ready"
    ? "Звук готов"
    : progress.phase === "error"
      ? "Подготовка остановлена"
      : `Готовим звук ${loaded}/${total}`;
  const message = `${activity} · ${bytes}${retries}`;
  elements.setupStatus.textContent = message;
  if (control) showControlFeedback(message);
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function difficultyBpm(entry, levelManifest, resolved) {
  const tempo = levelManifest.tempoLevels[resolved.values.tempo - 1];
  if (Number.isFinite(tempo.bpm)) return tempo.bpm;
  return Number((entry.manualTempo.defaultBpm * resolved.tempoScale).toFixed(3));
}

function applyStoredLayout() {
  const leadBeats = visualLeadBeats();
  if (preparedRev6Build) {
    performancePlan = preparedRev6Build.plan;
    currentLayoutIdentity = preparedRev6Build.resolved.identity;
    currentLayoutFacts = Object.freeze({
      ...analyzeLayoutFacts(performancePlan, packageSettings.bpm, manifest.durationBeats),
      rev6: preparedRev6Build.facts,
    });
  } else if (packageSettings.layoutPreset === "custom") {
    const built = createConfigurablePerformancePlan(manifest, packageSettings, { leadBeats, missWindowBeats: MISS_WINDOW_BEATS });
    performancePlan = built.plan;
    currentLayoutIdentity = built.identity;
    currentLayoutFacts = built.facts;
  } else {
    performancePlan = createAuthoredPerformancePlan(manifest, { leadBeats, missWindowBeats: MISS_WINDOW_BEATS });
    currentLayoutIdentity = v002ControlIdentity(manifest.id);
    currentLayoutFacts = analyzeLayoutFacts(performancePlan, packageSettings.bpm, manifest.durationBeats);
  }
  layout = performancePlan.actions;
  if (packageSettings.appliedLayoutIdentity !== currentLayoutIdentity
    || packageSettings.difficulty.applied.layoutIdentity !== currentLayoutIdentity) {
    packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
      appliedLayoutIdentity: currentLayoutIdentity,
      difficulty: {
        applied: { ...packageSettings.difficulty.applied, layoutIdentity: currentLayoutIdentity },
        draft: { ...packageSettings.difficulty.draft, layoutIdentity: currentLayoutIdentity },
      },
    });
  }
  recordLayoutSnapshot();
}

function applyPreparedAudioOptions() {
  selectedOptions = engine.updatePerformanceOptions({
    bpm: packageSettings.bpm,
    timbreId: packageSettings.timbreId,
    releaseId: packageSettings.releaseId,
    spatialFx: packageSettings.spatialFx,
    masterGain: globalSettings.masterGain,
    soloGain: packageSettings.soloGain,
    accompanimentGain: packageSettings.accompanimentGain,
    effectsLevel: globalSettings.effectsLevel,
  });
}

function beginPerformance() {
  stopPerformance("restart", { showSummary: false, preserveView: true });
  const transport = createTransport();
  session = new PerformanceSession({ manifest, layout, transport, audio: engine, diagnostics });
  buildNoteElements();
  applyGeometry();
  elements.performanceTitle.textContent = manifest.title;
  elements.performanceMeta.textContent = isAstraRuntimeMode(manifest.runtimeMode)
    ? `${selectedOptions.timbre.label} · authored tempo map · rev5 authored package`
    : `${selectedOptions.timbre.label} · ${packageSettings.bpm} BPM · контроль v002, музыка не принята`;
  elements.setupView.hidden = true;
  elements.summaryView.hidden = true;
  elements.performanceView.hidden = false;
  elements.interruptedOverlay.hidden = true;
  elements.controlOverlay.hidden = true;
  controlOpen = false;
  systemInterrupted = false;
  const startAt = engine.now() + globalSettings.warningSeconds + START_SAFETY_SECONDS;
  session.start(startAt);
  diagnostics.record("transport_start", { transport_s: 0, tempo: packageSettings.bpm, song_id: manifest.id, reason: "performance_start" });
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
    tile.setAttribute("aria-label", `${event.kind === "hold" ? "Удержание" : event.kind === "motif" ? "Короткий мотив" : "Нота"}, колонка ${event.lane + 1}`);
    tile.setAttribute("aria-keyshortcuts", String(event.lane + 1));
    tile.addEventListener("pointerdown", (pointerEvent) => pressTile(pointerEvent, event, tile));
    tile.addEventListener("pointermove", moveContact);
    tile.addEventListener("pointerup", (pointerEvent) => releaseTile(pointerEvent, tile, "pointerup"));
    tile.addEventListener("pointercancel", (pointerEvent) => releaseTile(pointerEvent, tile, "pointercancel"));
    tile.addEventListener("lostpointercapture", (pointerEvent) => releaseTile(pointerEvent, tile, "lostpointercapture"));
    noteElements.set(event.id, tile);
    fragment.append(tile);
  }
  elements.notesLayer.replaceChildren(fragment);
}

function pressTile(pointerEvent, event, tile) {
  pointerEvent.preventDefault();
  pointerEvent.stopPropagation();
  if (!session || session.status !== "running" || controlOpen) return;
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
  if (pointerEvent.target.closest(".note-tile") || pointerEvent.target.closest(".control-launcher")) return;
  pointerEvent.preventDefault();
  if (!session || session.status !== "running" || controlOpen) return;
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
  if (keyEvent.code === "Escape" && controlOpen && !keyEvent.repeat) {
    keyEvent.preventDefault();
    continuePerformance();
    return;
  }
  const lane = KEYBOARD_LANES[keyEvent.code];
  if (lane === undefined || keyEvent.repeat || keyEvent.isComposing) return;
  if (!session || !["running", "stepping"].includes(session.status)) return;
  if (controlOpen && session.status !== "stepping") return;
  keyEvent.preventDefault();
  if (activeKeys.has(keyEvent.code)) return;
  const at = engine.now();
  const snapshot = session.update(at);
  const action = selectNearestVisibleAction(snapshot, lane, snapshot.beat);
  if (!action) {
    diagnostics.record("hit_resolved", { pointer_id: `key:${keyEvent.code}`, result: "empty", lane });
    if (session.status === "stepping") stepRecorder.recordInput("down", { pointerId: `key:${keyEvent.code}`, lane, actionId: null }, snapshot);
    return;
  }
  const pointerId = `key:${keyEvent.code}`;
  const result = session.press(action.id, pointerId, at);
  if (!result.accepted) return;
  const tile = noteElements.get(action.id);
  if (tile) tile.dataset.state = "active";
  activeKeys.set(keyEvent.code, { pointerId, tile, lane, actionId: action.id });
  diagnostics.record("keyboard_down", { code: keyEvent.code, lane, action_id: action.id });
  if (session.status === "stepping") {
    stepRecorder.recordInput("down", { pointerId, lane, actionId: action.id }, session.snapshot(at));
    renderManualStep(session.snapshot(at));
  }
}

function handleKeyUp(keyEvent) {
  const active = activeKeys.get(keyEvent.code);
  if (!active) return;
  keyEvent.preventDefault();
  activeKeys.delete(keyEvent.code);
  const result = session?.release(active.pointerId, engine.now(), "keyup");
  if (result?.accepted && active.tile) active.tile.dataset.state = "released";
  diagnostics.record("keyboard_up", { code: keyEvent.code, accepted: Boolean(result?.accepted) });
  if (session?.status === "stepping") {
    const snapshot = session.snapshot(engine.now());
    stepRecorder.recordInput("up", active, snapshot);
    renderManualStep(snapshot);
  }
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
  if (!session || session.status !== "running" || controlOpen) return;
  const at = engine.now();
  const snapshot = session.update(at);
  renderSnapshot(snapshot);
  if (performance.now() >= nextTransportSampleAt) {
    diagnostics.record("transport_sample", {
      transport_s: snapshot.logicalSeconds,
      tempo: packageSettings.bpm,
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
  const targetY = Math.max(100, playfieldHeight * (globalSettings.hitLinePercent / 100));
  for (const note of snapshot.notes) {
    const tile = noteElements.get(note.id);
    if (!tile) continue;
    tile.dataset.state = note.state;
    const travelBeats = Math.max(0.01, note.beat - note.spawnBeat);
    const spawnY = -tile.offsetHeight - 12;
    const targetTop = targetY - tile.offsetHeight;
    const pixelsPerBeat = (targetTop - spawnY) / travelBeats;
    const y = targetTop + (snapshot.beat - note.beat) * pixelsPerBeat;
    tile.style.setProperty("--note-y", `${y}px`);
    const beforeSpawn = snapshot.beat < note.spawnBeat;
    const resolvedAndGone = !["active", "pending"].includes(note.state) && snapshot.beat > note.deadlineBeat + 1.1;
    tile.hidden = beforeSpawn || resolvedAndGone;
  }
  for (const contact of contacts.values()) renderContact(contact);
}

function openControlPanel() {
  if (!session || !["running", "paused"].includes(session.status) || controlOpen) return;
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
  const snapshot = session.status === "running" ? session.pause("intentional-control", engine.now()) : session.snapshot(engine.now());
  clearContacts();
  activeKeys.clear();
  renderSnapshot(snapshot);
  controlOpen = true;
  elements.interruptedOverlay.hidden = true;
  elements.controlOverlay.hidden = false;
  elements.controlPauseKind.textContent = `ПАУЗА · ${snapshot.logicalSeconds.toFixed(3)} s`;
  populateControlPanel(snapshot);
  selectControlTab("game");
  elements.controlTitle.focus();
  diagnostics.record("intentional_pause", { beat: snapshot.beat, logical_s: snapshot.logicalSeconds, interrupted_holds: snapshot.interruptedHoldCount });
}

async function continuePerformance() {
  if (!session || !controlOpen) return;
  if (session.status === "stepping") {
    try {
      session.leaveStepMode(engine.now());
    } catch (error) {
      showControlFeedback(error.message);
      return;
    }
  }
  engine.stopPreview(engine.now());
  activePreview = null;
  await engine.activate();
  try {
    await ensureTempoPrepared();
  } catch (error) {
    showControlFeedback(`Темп не подготовлен: ${error.message}`);
    return;
  }
  applyPreparedAudioOptions();
  session.setBpm(packageSettings.bpm, engine.now());
  session.updateVisualLead(visualLeadBeats());
  const resumed = session.resume(engine.now());
  elements.controlOverlay.hidden = true;
  controlOpen = false;
  renderSnapshot(resumed);
  elements.controlLauncher.focus();
  diagnostics.record("intentional_continue", { beat: resumed.beat, logical_s: resumed.logicalSeconds, pending_layout: Boolean(packageSettings.draftLayoutPreset) });
  nextTransportSampleAt = performance.now();
  animationFrame = requestAnimationFrame(renderFrame);
}

function populateControlPanel(snapshot) {
  elements.controlSongName.textContent = currentEntry.title;
  renderDifficultyBlocks(currentEntry, packageSettings);
  elements.controlSoundState.textContent = isAstraCatalogEntry(currentEntry)
    ? ASTRA_CATALOG_DELIVERY.mode === "public"
      ? "Astra authored package · public Review derivative · слуховая приёмка не заявлена"
      : "Astra authored package · private local candidate"
    : "контрольный звук v002 · выбор Max сохранён";
  elements.controlBpm.min = currentEntry.manualTempo.minBpm;
  elements.controlBpm.max = currentEntry.manualTempo.maxBpm;
  elements.controlBpm.step = currentEntry.manualTempo.stepBpm;
  elements.controlBpm.value = packageSettings.bpm;
  elements.controlBpm.disabled = Boolean(currentEntry.manualTempo.lockedToAuthoredMap);
  const bpmChips = [...document.querySelectorAll("#bpm-chips [data-bpm]")];
  if (currentEntry.manualTempo.audioStrategy === "pitch-preserving-stretch") {
    const { minBpm, defaultBpm, maxBpm } = currentEntry.manualTempo;
    const values = [minBpm, Math.round((minBpm + defaultBpm) / 2), defaultBpm, maxBpm];
    bpmChips.forEach((chip, index) => {
      chip.hidden = false;
      chip.disabled = false;
      chip.dataset.bpm = String(values[index]);
      chip.textContent = String(values[index]);
    });
  } else {
    const publicBpmChips = [72, 96, 120, 132];
    bpmChips.forEach((chip, index) => {
      chip.hidden = false;
      chip.disabled = Boolean(currentEntry.manualTempo.lockedToAuthoredMap);
      chip.dataset.bpm = String(publicBpmChips[index]);
      chip.textContent = String(publicBpmChips[index]);
    });
  }
  elements.warningSeconds.value = globalSettings.warningSeconds;
  elements.hitLinePercent.value = globalSettings.hitLinePercent;
  elements.masterGain.value = globalSettings.masterGain;
  elements.effectsLevel.value = globalSettings.effectsLevel;
  elements.controlTimbre.replaceChildren(...currentEntry.timbreOptions.map((item) => new Option(item.label, item.id)));
  elements.controlRelease.replaceChildren(...currentEntry.releaseOptions.map((item) => new Option(item.label, item.id)));
  elements.controlTimbre.value = packageSettings.timbreId;
  elements.controlRelease.value = packageSettings.releaseId;
  elements.controlSpatial.checked = packageSettings.spatialFx;
  elements.soloGain.value = packageSettings.soloGain;
  elements.accompanimentGain.value = packageSettings.accompanimentGain;
  elements.customSetName.value = packageSettings.customSetName;
  populateLayoutControls();
  updateControlOutputs();
  renderAppliedFacts();
  renderManualStep(snapshot);
  updateSnapshotIdentity();
}

function selectControlTab(name) {
  for (const tab of document.querySelectorAll("[data-control-tab]")) tab.setAttribute("aria-selected", String(tab.dataset.controlTab === name));
  for (const panel of document.querySelectorAll("[data-control-panel]")) panel.hidden = panel.dataset.controlPanel !== name;
}

function previewBpmControl() {
  if (currentEntry.manualTempo.lockedToAuthoredMap) return;
  const bpm = Number(elements.controlBpm.value);
  packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), { bpm });
  updateControlOutputs();
  markAutosaved();
  if (isFullAstraRuntimeMode(manifest?.runtimeMode) && engine.preparedOptions?.tempo.tempoBpm !== bpm) {
    showControlFeedback(`BPM ${bpm}: stretch будет подготовлен до Continue`);
  }
}

async function applyBpmControl() {
  previewBpmControl();
  try {
    await ensureTempoPrepared();
  } catch (error) {
    showControlFeedback(`Темп не подготовлен: ${error.message}`);
  }
}

async function ensureTempoPrepared() {
  if (!session || !currentEntry || !manifest) return;
  const bpm = packageSettings.bpm;
  if (isFullAstraRuntimeMode(manifest.runtimeMode) && engine.preparedOptions?.tempo.tempoBpm !== bpm) {
    elements.continueButton.disabled = true;
    elements.controlBpm.disabled = true;
    for (const chip of document.querySelectorAll("#bpm-chips [data-bpm]")) chip.disabled = true;
    showControlFeedback(`Готовим pitch-preserving ${bpm} BPM из уже декодированных ресурсов…`);
    tempoPreparationError = null;
    tempoPreparation = engine.prepareTempo(bpm).catch((error) => {
      tempoPreparationError = error;
      throw error;
    }).finally(() => {
      elements.continueButton.disabled = false;
      elements.controlBpm.disabled = false;
      for (const chip of document.querySelectorAll("#bpm-chips [data-bpm]")) chip.disabled = false;
    });
    await tempoPreparation;
    showControlFeedback(`Готово: ${bpm} BPM · pitch сохранён · сеть/decode не повторялись`);
  } else {
    await tempoPreparation;
    if (tempoPreparationError) throw tempoPreparationError;
  }
  session.setBpm(bpm, engine.now());
  session.updateVisualLead(visualLeadBeats());
  applyPreparedAudioOptions();
  currentLayoutFacts = analyzeLayoutFacts(performancePlan, bpm, manifest.durationBeats);
  renderAppliedFacts();
  updateControlOutputs();
  diagnostics.record("bpm_replanned", {
    bpm,
    preserved_beat: session.snapshot(engine.now()).beat,
    pitch_shift: false,
    pitch_preserving_stretch: isFullAstraRuntimeMode(manifest.runtimeMode),
  });
}

function applyGlobalControls() {
  globalSettings = settingsStore.updateGlobal({
    warningSeconds: Number(elements.warningSeconds.value),
    hitLinePercent: Number(elements.hitLinePercent.value),
    masterGain: Number(elements.masterGain.value),
    effectsLevel: Number(elements.effectsLevel.value),
  });
  session?.updateVisualLead(visualLeadBeats());
  if (manifest) applyPreparedAudioOptions();
  applyGeometry();
  updateControlOutputs();
  markAutosaved();
}

function applySoundControls() {
  packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
    timbreId: elements.controlTimbre.value,
    releaseId: elements.controlRelease.value,
    spatialFx: elements.controlSpatial.checked,
    soloGain: Number(elements.soloGain.value),
    accompanimentGain: Number(elements.accompanimentGain.value),
  });
  applyPreparedAudioOptions();
  updateControlOutputs();
  markAutosaved();
}

function updateControlOutputs() {
  elements.controlBpmOutput.value = `${packageSettings.bpm}`;
  elements.warningSecondsOutput.value = `${globalSettings.warningSeconds.toFixed(1)} s`;
  elements.masterGainOutput.value = `${Math.round(globalSettings.masterGain * 100)}%`;
  elements.effectsLevelOutput.value = `${Math.round(globalSettings.effectsLevel * 100)}%`;
  elements.soloGainOutput.value = `${Math.round(packageSettings.soloGain * 100)}%`;
  elements.accompanimentGainOutput.value = `${Math.round(packageSettings.accompanimentGain * 100)}%`;
  updateGeometryOutputs();
}

function updateGeometryOutputs() {
  if (!elements.hitLineOutput) return;
  const pixels = Math.round(elements.playfield.clientHeight * (globalSettings.hitLinePercent / 100));
  elements.hitLineOutput.value = `${globalSettings.hitLinePercent}% · ${pixels} px`;
}

function applyGeometry() {
  elements.performanceView.style.setProperty("--hit-line-percent", `${globalSettings.hitLinePercent}%`);
  elements.performanceView.style.setProperty("--effects-level", globalSettings.effectsLevel);
  updateGeometryOutputs();
}

function togglePreview(kind) {
  if (!session || !["paused", "stepping"].includes(session.status)) return;
  if (activePreview === kind) {
    engine.stopPreview(engine.now());
    activePreview = null;
    elements.previewStatus.textContent = "Preview остановлен · игровое время заморожено";
  } else {
    engine.stopPreview(engine.now());
    const preview = engine.preview(kind);
    activePreview = kind;
    elements.previewStatus.textContent = `Preview: ${previewLabel(kind)} · ${preview.scheduledSources} подготовленных голосов · игра на паузе`;
  }
  for (const button of document.querySelectorAll("[data-preview]")) {
    const playing = button.dataset.preview === activePreview;
    button.setAttribute("aria-pressed", String(playing));
    button.textContent = `${playing ? "■ " : ""}${previewLabel(button.dataset.preview)}`;
  }
}

function populateLayoutControls() {
  const draftPreset = packageSettings.draftLayoutPreset;
  const rules = packageSettings.draftLayoutRules ?? packageSettings.layoutRules;
  elements.layoutPreset.value = draftPreset === "v002-control"
    ? "v002-control"
    : draftPreset === "custom"
      ? "custom"
      : packageSettings.layoutPreset;
  elements.layoutDensity.value = rules.targetActionsPerBeat;
  elements.layoutMaxNotes.value = rules.maxGroupNotes;
  elements.layoutMaxSpan.value = rules.maxGroupSpanBeats;
  elements.layoutAlternation.value = rules.alternationPreference;
  elements.layoutMaxSeries.value = rules.maxSameHandSeries;
  elements.layoutRepeatMs.value = rules.minRepeatMs;
  elements.layoutTransferMs.value = rules.minTransferMs;
  elements.layoutStayTransfer.value = rules.stayTransferPreference;
  elements.layoutDoubles.checked = rules.doublesEnabled;
  elements.layoutDoubleShare.value = rules.targetDoubleShare;
  elements.layoutHolds.checked = rules.holdsEnabled;
  elements.layoutHoldShare.value = rules.targetHoldShare;
  elements.layoutSeed.value = rules.seed;
  for (const checkbox of document.querySelectorAll("[data-layout-lane]")) checkbox.checked = rules.enabledLanes.includes(Number(checkbox.dataset.layoutLane));
  updateLayoutDraftOutputs(rules);
  evaluateLayoutDraft();
}

function chooseLayoutPreset() {
  if (elements.layoutPreset.value === "v002-control") {
    packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
      draftLayoutPreset: "v002-control",
      draftLayoutRules: packageSettings.layoutRules,
    });
  } else if (elements.layoutPreset.value === "calm") {
    packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
      draftLayoutPreset: "custom",
      draftLayoutRules: CALM_RULES,
    });
    elements.layoutPreset.value = "custom";
  } else {
    packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
      draftLayoutPreset: "custom",
      draftLayoutRules: packageSettings.draftLayoutRules ?? packageSettings.layoutRules,
    });
  }
  populateLayoutControls();
  markAutosaved();
}

function handleLayoutDraftInput() {
  const rules = readLayoutRules();
  elements.layoutPreset.value = "custom";
  updateLayoutDraftOutputs(rules);
  try {
    packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
      draftLayoutPreset: "custom",
      draftLayoutRules: rules,
    });
  } catch (error) {
    latestLayoutDraft = null;
    renderLayoutConflict([error.message]);
    return;
  }
  evaluateLayoutDraft();
  markAutosaved();
}

function readLayoutRules() {
  return {
    targetActionsPerBeat: Number(elements.layoutDensity.value),
    maxGroupNotes: Number(elements.layoutMaxNotes.value),
    maxGroupSpanBeats: Number(elements.layoutMaxSpan.value),
    alternationPreference: Number(elements.layoutAlternation.value),
    maxSameHandSeries: Number(elements.layoutMaxSeries.value),
    minRepeatMs: Number(elements.layoutRepeatMs.value),
    minTransferMs: Number(elements.layoutTransferMs.value),
    enabledLanes: [...document.querySelectorAll("[data-layout-lane]:checked")].map((item) => Number(item.dataset.layoutLane)),
    stayTransferPreference: Number(elements.layoutStayTransfer.value),
    doublesEnabled: elements.layoutDoubles.checked,
    targetDoubleShare: Number(elements.layoutDoubleShare.value),
    holdsEnabled: elements.layoutHolds.checked,
    targetHoldShare: Number(elements.layoutHoldShare.value),
    seed: elements.layoutSeed.value,
  };
}

function updateLayoutDraftOutputs(rules) {
  elements.layoutDensityOutput.value = `${rules.targetActionsPerBeat.toFixed(2)} / долю`;
  elements.layoutAlternationOutput.value = rules.alternationPreference >= 1 ? "строго" : rules.alternationPreference > 0 ? "предпочитать" : "свободно";
  elements.layoutRepeatBeats.value = `${((rules.minRepeatMs * packageSettings.bpm) / 60_000).toFixed(2)} доли`;
  elements.layoutTransferBeats.value = `${((rules.minTransferMs * packageSettings.bpm) / 60_000).toFixed(2)} доли`;
  elements.layoutStayTransferOutput.value = rules.stayTransferPreference < 0 ? "оставаться" : rules.stayTransferPreference > 0 ? "переходить" : "нейтрально";
  elements.layoutDoubleShare.disabled = !rules.doublesEnabled;
  elements.layoutHoldShare.disabled = !rules.holdsEnabled;
}

function evaluateLayoutDraft() {
  latestLayoutDraft = null;
  const draftPreset = packageSettings.draftLayoutPreset;
  if (!draftPreset) {
    elements.layoutState.textContent = "✓ ПРИМЕНЕНО";
    elements.layoutState.className = "layout-state";
    elements.layoutConflict.hidden = true;
    elements.layoutRebuildButton.hidden = true;
    renderAppliedFacts();
    return;
  }
  try {
    if (draftPreset === "v002-control") {
      const plan = createAuthoredPerformancePlan(manifest, { leadBeats: visualLeadBeats(), missWindowBeats: MISS_WINDOW_BEATS });
      latestLayoutDraft = {
        plan,
        identity: v002ControlIdentity(manifest.id),
        facts: analyzeLayoutFacts(plan, packageSettings.bpm, manifest.durationBeats),
        warnings: [],
        preset: "v002-control",
      };
    } else {
      const draftSettings = { ...packageSettings, layoutPreset: "custom", layoutRules: packageSettings.draftLayoutRules };
      latestLayoutDraft = { ...createConfigurablePerformancePlan(manifest, draftSettings, { leadBeats: visualLeadBeats(), missWindowBeats: MISS_WINDOW_BEATS }), preset: "custom" };
    }
    elements.layoutState.textContent = "● НЕ ПРИМЕНЕНО · требуется перестроение";
    elements.layoutState.className = "layout-state pending";
    elements.layoutConflict.hidden = true;
    elements.layoutRebuildButton.hidden = false;
    elements.layoutRebuildButton.disabled = false;
    elements.layoutFacts.innerHTML = `<div><strong>Черновик валиден</strong><br>${escapeHtml(latestLayoutDraft.identity)}</div><div>Продолжает действовать:<br><strong>${escapeHtml(currentLayoutIdentity)}</strong></div>${latestLayoutDraft.warnings.map((warning) => `<div>${escapeHtml(warning)}</div>`).join("")}`;
  } catch (error) {
    const conflicts = error instanceof LayoutConflictError ? error.conflicts : [error.message];
    renderLayoutConflict(conflicts);
  }
  updateSnapshotIdentity();
}

function renderLayoutConflict(conflicts) {
  elements.layoutState.textContent = "КОНФЛИКТ · НЕ ПРИМЕНЁН";
  elements.layoutState.className = "layout-state conflict";
  elements.layoutConflict.hidden = false;
  elements.layoutConflict.innerHTML = `<strong>Конфликт раскладки</strong><br>${conflicts.map(escapeHtml).join("<br>")}<br><small>Ничего не изменено автоматически. Продолжает действовать ${escapeHtml(currentLayoutIdentity)}.</small>`;
  elements.layoutRebuildButton.hidden = false;
  elements.layoutRebuildButton.disabled = true;
  elements.layoutFacts.innerHTML = `<div>Факты не рассчитаны: черновик конфликтует.</div><div>Последняя рабочая: <strong>${escapeHtml(currentLayoutIdentity)}</strong></div>`;
  updateSnapshotIdentity();
}

function renderAppliedFacts() {
  if (!currentLayoutFacts) return;
  const facts = currentLayoutFacts;
  elements.layoutFacts.innerHTML = [
    ["ФАКТ · действий", facts.actions],
    ["Среднее / s", facts.actionsPerSecond.toFixed(2)],
    ["Пик / s", facts.peakActionsPerSecond.toFixed(2)],
    ["Л / П", `${facts.hands.left} / ${facts.hands.right}`],
    ["Серия руки", facts.maxSameHandSeries],
    ["Повтор / перенос", `${facts.sameLaneRepeats} / ${facts.sameHandTransfers}`],
    ["Double / hold", `${facts.doubleEvents} / ${facts.holds}`],
    ["Identity", currentLayoutIdentity],
  ].map(([label, value]) => `<div><strong>${escapeHtml(String(label))}</strong><br>${escapeHtml(String(value))}</div>`).join("");
}

function revertLayoutDraft() {
  packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
    draftLayoutPreset: null,
    draftLayoutRules: null,
  });
  populateLayoutControls();
  markAutosaved();
}

function rebuildAndRestart() {
  if (!latestLayoutDraft) return;
  elements.layoutState.textContent = "ПЕРЕСТРОЕНИЕ…";
  elements.layoutRebuildButton.disabled = true;
  const draftRules = packageSettings.draftLayoutRules ?? packageSettings.layoutRules;
  performancePlan = latestLayoutDraft.plan;
  layout = performancePlan.actions;
  currentLayoutIdentity = latestLayoutDraft.identity;
  currentLayoutFacts = latestLayoutDraft.facts;
  const namedSets = latestLayoutDraft.preset === "custom"
    ? { ...packageSettings.namedSets, [packageSettings.customSetName]: draftRules }
    : packageSettings.namedSets;
  packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
    layoutPreset: latestLayoutDraft.preset,
    layoutRules: draftRules,
    appliedLayoutIdentity: currentLayoutIdentity,
    draftLayoutPreset: null,
    draftLayoutRules: null,
    namedSets,
  });
  latestLayoutDraft = null;
  recordLayoutSnapshot();
  beginPerformance();
}

function saveCustomName() {
  if (!elements.customSetName.value.trim()) return;
  packageSettings = settingsStore.updatePackage(currentEntry.id, defaultPackageSettings(currentEntry), {
    customSetName: elements.customSetName.value,
  });
  markAutosaved();
}

async function copySettingsSnapshot(useDraft) {
  const settings = useDraft && packageSettings.draftLayoutPreset
    ? { ...packageSettings, layoutPreset: packageSettings.draftLayoutPreset, layoutRules: packageSettings.draftLayoutRules ?? packageSettings.layoutRules }
    : packageSettings;
  const identity = useDraft && latestLayoutDraft ? latestLayoutDraft.identity : currentLayoutIdentity;
  let snapshot;
  try {
    snapshot = settingsStore.exportSnapshot({
      name: useDraft ? `${settings.customSetName} · не применён` : settings.customSetName,
      packageId: currentEntry.id,
      packageManifestSha256: currentEntry.manifestSha256,
      layoutIdentity: identity,
      packageSettings: settings,
    });
  } catch (error) {
    elements.snapshotFeedback.textContent = `Черновик нельзя скопировать: ${error.message}. Действующие настройки сохранены.`;
    return;
  }
  const text = JSON.stringify(snapshot, null, 2);
  elements.snapshotImport.value = text;
  try {
    await navigator.clipboard.writeText(text);
    elements.snapshotFeedback.textContent = `✓ Скопировано · ${new Blob([text]).size} B · ${useDraft ? "черновик, не применён" : "применённые значения"}`;
  } catch {
    elements.snapshotImport.select();
    elements.snapshotFeedback.textContent = "Не удалось скопировать. Выделите текст вручную.";
  }
}

function validateImportedSnapshot() {
  pendingImportedSnapshot = null;
  elements.snapshotApplyButton.disabled = true;
  try {
    const parsed = JSON.parse(elements.snapshotImport.value);
    settingsStore.validateSnapshot(parsed, { packageId: currentEntry.id, packageManifestSha256: currentEntry.manifestSha256 });
    pendingImportedSnapshot = parsed;
    elements.snapshotApplyButton.disabled = false;
    elements.snapshotFeedback.textContent = "Совместимо · изменения ещё не применены";
  } catch (error) {
    elements.snapshotFeedback.textContent = `Несовместимо: ${error.message}. Действующие настройки сохранены.`;
  }
}

function applyImportedSnapshot() {
  if (!pendingImportedSnapshot) return;
  settingsStore.importSnapshot(pendingImportedSnapshot, { packageId: currentEntry.id, packageManifestSha256: currentEntry.manifestSha256 });
  globalSettings = settingsStore.global;
  packageSettings = settingsStore.package(currentEntry.id, defaultPackageSettings(currentEntry));
  pendingImportedSnapshot = null;
  elements.snapshotApplyButton.disabled = true;
  session.setBpm(packageSettings.bpm, engine.now());
  session.updateVisualLead(visualLeadBeats());
  applyPreparedAudioOptions();
  applyGeometry();
  populateControlPanel(session.snapshot(engine.now()));
  elements.snapshotFeedback.textContent = "✓ Импорт применил live-настройки; раскладка осталась черновиком до перестроения.";
}

function updateSnapshotIdentity() {
  if (!currentEntry || !packageSettings) return;
  elements.snapshotIdentity.textContent = `${currentEntry.id} · ${currentLayoutIdentity} · seed ${packageSettings.layoutRules.seed}`;
  elements.snapshotCopyDraftButton.hidden = !latestLayoutDraft;
}

function enterManualStep() {
  if (!session) return;
  const snapshot = session.enterStepMode(engine.now());
  stepRecorder.record("STATE", "diagnostic-pause", snapshot);
  elements.qaModeState.textContent = "diagnostic-pause";
  elements.qaEnterButton.hidden = true;
  elements.qaStepWorkspace.hidden = false;
  elements.controlPauseKind.textContent = "ДИАГНОСТИЧЕСКАЯ ПАУЗА";
  renderManualStep(snapshot);
}

function stepBy(seconds, identity) {
  const before = session.snapshot(engine.now());
  const snapshot = session.stepBy(seconds, engine.now());
  stepRecorder.record("STEP", identity, snapshot, { fromBeat: before.beat, toBeat: snapshot.beat });
  renderSnapshot(snapshot);
  renderManualStep(snapshot);
}

function stepToNextEvent() {
  const before = session.snapshot(engine.now());
  const snapshot = session.stepToNextEvent(engine.now());
  stepRecorder.record("STEP", "next-event", snapshot, { fromBeat: before.beat, toBeat: snapshot.beat });
  renderSnapshot(snapshot);
  renderManualStep(snapshot);
}

function qaLanePointerDown(event) {
  if (session?.status !== "stepping") return;
  event.preventDefault();
  event.stopPropagation();
  const lane = Number(event.currentTarget.dataset.qaLane);
  const snapshot = session.update(engine.now());
  const action = selectNearestVisibleAction(snapshot, lane, snapshot.beat);
  const pointerId = `qa:${event.pointerId}`;
  stepRecorder.recordInput("down", { pointerId, lane, actionId: action?.id ?? null }, snapshot);
  if (action) {
    const result = session.press(action.id, pointerId, engine.now());
    if (result.accepted) {
      event.currentTarget.dataset.qaPointerId = pointerId;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
  }
  renderManualStep(session.snapshot(engine.now()));
}

function qaLanePointerUp(event, reason) {
  const pointerId = event.currentTarget.dataset.qaPointerId;
  if (!pointerId || session?.status !== "stepping") return;
  const result = session.release(pointerId, engine.now(), reason);
  const snapshot = session.snapshot(engine.now());
  stepRecorder.recordInput(reason === "pointercancel" ? "cancel" : "up", {
    pointerId,
    lane: Number(event.currentTarget.dataset.qaLane),
    actionId: result.noteId,
  }, snapshot);
  delete event.currentTarget.dataset.qaPointerId;
  renderManualStep(snapshot);
}

function renderManualStep(snapshot) {
  if (!snapshot) return;
  renderManualStepField(snapshot);
  elements.qaLogicalTime.textContent = `${snapshot.logicalSeconds.toFixed(3)} s`;
  elements.qaMusicalPosition.textContent = `beat ${snapshot.beat.toFixed(3)} · ${snapshot.bpm} BPM`;
  elements.qaNextEvent.textContent = snapshot.nextMeaningfulBeat === null ? "конец" : `beat ${snapshot.nextMeaningfulBeat.toFixed(3)}`;
  const active = snapshot.notes.filter((note) => note.pointerId !== null);
  elements.qaHeldContacts.replaceChildren();
  if (!active.length) elements.qaHeldContacts.textContent = "Контактов нет";
  for (const note of active) {
    const row = document.createElement("div");
    row.textContent = `${note.hand === "left" ? "L" : "R"} · lane ${note.lane + 1} · ${note.id} · ${note.pointerId}`;
    const release = document.createElement("button");
    release.type = "button";
    release.textContent = "Отпустить";
    release.addEventListener("click", () => {
      session.release(note.pointerId, engine.now(), "diagnostic-release");
      const next = session.snapshot(engine.now());
      stepRecorder.recordInput("up", { pointerId: note.pointerId, lane: note.lane, actionId: note.id }, next);
      renderManualStep(next);
    });
    row.append(release);
    elements.qaHeldContacts.append(row);
  }
  elements.qaLog.textContent = stepRecorder.entries.slice(-5).map((entry) => `${entry.logicalSeconds.toFixed(3)} ${entry.category.padEnd(5)} ${entry.identity}`).join("\n");
}

function renderManualStepField(snapshot) {
  const visual = projectManualStepVisual(snapshot, { hitLinePercent: globalSettings.hitLinePercent });
  elements.qaMiniField.style.setProperty("--qa-hit-line", `${visual.guidePercent}%`);

  const notes = document.createDocumentFragment();
  for (const note of visual.notes) {
    const plaque = document.createElement("span");
    plaque.className = "qa-mini-plaque";
    plaque.dataset.actionId = note.id;
    plaque.dataset.kind = note.kind;
    plaque.dataset.state = note.state;
    plaque.dataset.lane = String(note.lane);
    plaque.style.setProperty("--qa-lane", String(note.lane));
    plaque.style.setProperty("--qa-note-y", `${note.yPercent}%`);
    plaque.style.setProperty("--qa-hold-span", `${note.holdSpanPercent}px`);
    plaque.textContent = note.kind === "hold" ? "H" : String(note.noteCount);
    notes.append(plaque);
  }
  elements.qaMiniNotes.replaceChildren(notes);

  const contacts = document.createDocumentFragment();
  for (const contact of visual.contacts) {
    const marker = document.createElement("span");
    marker.className = "qa-mini-contact";
    marker.dataset.actionId = contact.actionId;
    marker.dataset.pointerId = contact.pointerId;
    marker.dataset.lane = String(contact.lane);
    marker.style.setProperty("--qa-lane", String(contact.lane));
    marker.textContent = contact.hand === "left" ? "L" : "R";
    contacts.append(marker);
  }
  elements.qaMiniContacts.replaceChildren(contacts);
}

function resetManualStepCase() {
  session.stop("diagnostic-reset", engine.now());
  stepRecorder.reset();
  engine.setLogicalMode(true);
  const transport = createTransport();
  session = new PerformanceSession({ manifest, layout, transport, audio: engine, diagnostics });
  session.start(engine.now());
  const snapshot = session.enterStepMode(engine.now());
  activeKeys.clear();
  buildNoteElements();
  stepRecorder.record("STATE", "reset", snapshot);
  renderSnapshot(snapshot);
  renderManualStep(snapshot);
}

function beginManualReplay() {
  const replay = stepRecorder.beginReplay();
  const snapshot = session.snapshot(engine.now());
  stepRecorder.record("STATE", `replayStart inputs=${replay.total}`, snapshot);
  renderManualStep(snapshot);
}

async function copyManualStepSnapshot() {
  const text = JSON.stringify(stepRecorder.snapshot(session.snapshot(engine.now())), null, 2);
  try {
    await navigator.clipboard.writeText(text);
    showControlFeedback(`✓ Manual-step снимок скопирован · ${new Blob([text]).size} B`);
  } catch {
    elements.snapshotImport.value = text;
    showControlFeedback("Снимок перенесён в поле импорта; clipboard недоступен.");
  }
}

function exitManualStep() {
  try {
    const snapshot = session.leaveStepMode(engine.now());
    elements.qaModeState.textContent = "intentional-pause";
    elements.qaEnterButton.hidden = false;
    elements.qaStepWorkspace.hidden = true;
    elements.controlPauseKind.textContent = `ПАУЗА · ${snapshot.logicalSeconds.toFixed(3)} s`;
  } catch (error) {
    showControlFeedback(error.message);
  }
}

function stopPerformance(reason, { showSummary, preserveView = false }) {
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
  engine.stopPreview();
  activePreview = null;
  let finalSnapshot = null;
  if (session && session.status !== "stopped") finalSnapshot = session.stop(reason, engine.now());
  if (finalSnapshot) {
    diagnostics.record("transport_stop", { transport_s: finalSnapshot.logicalSeconds, tempo: packageSettings?.bpm, song_id: manifest?.id, reason });
    diagnostics.record("run_end", { reason, transport_s: finalSnapshot.logicalSeconds, active_voice_ids: [] });
  }
  session = null;
  elements.notesLayer.replaceChildren();
  elements.emptyTapLayer.replaceChildren();
  clearContacts();
  activeKeys.clear();
  elements.interruptedOverlay.hidden = true;
  elements.controlOverlay.hidden = true;
  controlOpen = false;
  systemInterrupted = false;
  if (preserveView) return;
  if (showSummary && finalSnapshot) showSummaryView(finalSnapshot);
  else if (reason !== "restart") showSetup(reasonMessage(reason));
}

function showSummaryView(snapshot) {
  const settingsSnapshot = diagnosticSettings();
  const summary = buildPerformanceSummary(snapshot, packageSettings.bpm, settingsSnapshot);
  elements.summaryPlayed.textContent = `${summary.played} из ${summary.total}`;
  elements.summaryMissed.textContent = `${summary.missed}`;
  elements.summaryTiming.textContent = summary.medianAbsoluteAttackErrorMs === null ? "нет сыгранных нот" : `${Math.round(summary.medianAbsoluteAttackErrorMs)} мс`;
  elements.summaryHolds.textContent = formatHoldFacts(summary.holds, snapshot.interruptedHoldCount);
  elements.summarySettings.textContent = `${packageSettings.bpm} BPM · ${selectedOptions.timbre.label} · ${selectedOptions.release.label} · layout ${currentLayoutIdentity}`;
  diagnostics.record("summary_snapshot", { snapshot: summary });
  elements.setupView.hidden = true;
  elements.performanceView.hidden = true;
  elements.summaryView.hidden = false;
}

function formatHoldFacts(holds, interrupted = 0) {
  const base = holds.played === 0 ? "нет завершённых удержаний" : `${holds.shorter} короче · ${holds.close} близко · ${holds.longer} дольше`;
  return interrupted ? `${base} · ${interrupted} прервано паузой без штрафа` : base;
}

function showSetup(message) {
  elements.performanceView.hidden = true;
  elements.summaryView.hidden = true;
  elements.setupView.hidden = false;
  if (message) elements.setupStatus.textContent = message;
  elements.startButton.disabled = catalog?.packages.length === 0;
  renderPackageOptions(false);
}

function handleVisibilityChange() {
  diagnostics.record("visibility_change", { state: document.visibilityState });
  if (!document.hidden) return;
  if (session?.status === "running") interruptPerformance("system-background");
  engine.suspend();
}

function interruptPerformance(reason) {
  if (!session || session.status !== "running") return;
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
  const frozen = session.pause(reason, engine.now());
  systemInterrupted = true;
  controlOpen = false;
  renderSnapshot(frozen);
  clearContacts();
  activeKeys.clear();
  elements.controlOverlay.hidden = true;
  elements.interruptedOverlay.hidden = false;
  diagnostics.record("audio_interruption", { reason, distinct_from_intentional_pause: true });
}

async function resumeSystemInterruption() {
  if (!systemInterrupted || !session) return;
  await engine.activate();
  applyPreparedAudioOptions();
  const snapshot = session.resume(engine.now());
  systemInterrupted = false;
  elements.interruptedOverlay.hidden = true;
  renderSnapshot(snapshot);
  animationFrame = requestAnimationFrame(renderFrame);
}

async function openControlFromSystemInterruption() {
  if (!systemInterrupted || !session) return;
  await engine.activate();
  systemInterrupted = false;
  elements.interruptedOverlay.hidden = true;
  openControlPanel();
}

function recordLayoutSnapshot() {
  diagnostics.record("layout_snapshot", {
    snapshot: layout.map((event) => ({
      action_id: event.id,
      kind: event.kind,
      source_note_ids: event.notes.map((note) => note.sourceId),
      note_count: event.notes.length,
      hand: event.hand,
      column: event.lane,
      expected_transport_s: (event.beat * 60) / packageSettings.bpm,
    })),
    version: LAYOUT_VERSION,
    identity: currentLayoutIdentity,
    source_note_count: performancePlan.sourceNoteCount,
    action_count: performancePlan.actions.length,
    achieved_facts: currentLayoutFacts,
  });
}

function diagnosticSettings() {
  return {
    bpm: packageSettings?.bpm,
    visual_warning_seconds: globalSettings.warningSeconds,
    hit_line_percent: globalSettings.hitLinePercent,
    timbre: packageSettings?.timbreId,
    release: packageSettings?.releaseId,
    spatial_fx: packageSettings?.spatialFx,
    layout_identity: currentLayoutIdentity,
    difficulty_applied: packageSettings?.difficulty?.applied ?? null,
    difficulty_draft: packageSettings?.difficulty?.draft ?? null,
    difficulty_calibration_id: difficultyCalibration?.calibrationId ?? null,
    music_acceptance: "not-accepted-control-v002",
  };
}

function buildQaRuntimeSnapshot() {
  const sessionSnapshot = session ? session.snapshot(engine.now()) : null;
  return {
    schema: "r4d.music-performance.rev3.runtime-observation.v1",
    packageId: currentEntry?.id ?? null,
    packageVersion: currentEntry?.manifestSha256 ?? null,
    layoutAlgorithmVersion: LAYOUT_VERSION,
    appliedLayoutIdentity: currentLayoutIdentity,
    pendingRequiresRebuild: Boolean(packageSettings?.draftLayoutPreset),
    pendingLayoutIdentity: latestLayoutDraft?.identity ?? null,
    difficulty: packageSettings?.difficulty ? {
      applied: packageSettings.difficulty.applied,
      draft: packageSettings.difficulty.draft,
      change: classifyDifficultyChange(packageSettings.difficulty.applied, packageSettings.difficulty.draft),
      calibrationId: difficultyCalibration?.calibrationId ?? null,
    } : null,
    globalSettings,
    packageSettings,
    session: sessionSnapshot,
    layout: performancePlan ? {
      sourceAttackCount: performancePlan.sourceNoteCount,
      sourceAttacks: performancePlan.actions.flatMap((action) => action.notes.map((note) => ({
        sourceAttackId: note.sourceId,
        midi: note.midi,
        beat: action.beat + note.offsetBeats,
        durationBeats: note.durationBeats,
        velocity: note.velocity ?? null,
        articulation: note.articulation ?? note.kind,
      }))),
      actions: performancePlan.actions.map((action) => ({
        actionId: action.id,
        attackBeat: action.beat,
        lane: action.lane,
        hand: action.hand,
        kind: action.kind === "hold" ? "hold" : "short",
        holdReleaseBeat: action.kind === "hold" ? action.expectedEndBeat : null,
        sourceAttackIds: action.notes.map((note) => note.sourceId),
        hiddenSolo: false,
      })),
      achievedFacts: currentLayoutFacts,
    } : null,
    manualStep: sessionSnapshot ? stepRecorder.snapshot(sessionSnapshot) : null,
  };
}

function visualLeadBeats() {
  return (globalSettings.warningSeconds * packageSettings.bpm) / 60;
}

function createTransport() {
  if (isAstraRuntimeMode(manifest?.runtimeMode)) {
    return new AuthoredTempoTransport({
      now: () => engine.now(),
      tempoMap: manifest.tempoMap,
      manualBpm: packageSettings.bpm,
    });
  }
  return new AudioClockTransport({ now: () => engine.now(), bpm: packageSettings.bpm });
}

function selectedCatalogEntry() {
  return catalog?.packages.find((entry) => entry.id === elements.packageSelect.value) ?? null;
}

function setPreparationDisabled(disabled) {
  elements.startButton.disabled = disabled;
  elements.preparationRetry.disabled = disabled;
  elements.restartButton.disabled = disabled;
}

function markAutosaved() {
  elements.autosaveStatus.textContent = "✓ Сохранено автоматически · сейчас";
  updateSnapshotIdentity();
}

function showControlFeedback(message) {
  elements.snapshotFeedback.textContent = message;
}

function previewLabel(kind) {
  return kind === "reference" ? "Оригинал" : kind === "solo" ? "Соло" : kind === "accompaniment" ? "Сопровождение" : "Вместе";
}

function reasonMessage(reason) {
  if (reason === "pagehide") return "Исполнение остановлено.";
  if (reason === "manual") return "Исполнение завершено. Старые голоса и сопровождение освобождены.";
  return "Можно начать новое исполнение.";
}

function escapeHtml(value) {
  return value.replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
}

function camel(id) {
  return id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}
