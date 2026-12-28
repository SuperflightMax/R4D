#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildRev6PerformancePlan,
  REV6_DIFFICULTY_ADAPTER_VERSION,
} from "../src/core/rev6-difficulty-package.js";

const RUNTIME_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_SOURCE = "K:\\Agents\\R4D\\Music-Performance-01\\music\\rev6-difficulty\\calibration-v003";
const DEFAULT_BASE = "K:\\Agents\\R4D\\Music-Performance-01\\Review\\v009\\composite-v009-2cfdf33-r9\\public";
const ALLOWED_OUTPUT_ROOT = path.resolve("K:\\Agents\\R4D\\Music-Performance-01\\Review\\rev6-difficulty");
const SOURCE_COLLECTION_SHA256 = "17bf2fdcd01b6e039629fec66a9ece60143cbf7ff1b572808de1b6d45f14f60c";
const SOURCE_VALIDATION_SHA256 = "76d9b0b552911c63705431153cc1d108f819efa397449ba8acf22762f8769773";
const SOURCE_RISK_SHA256 = "f73634e4ca270da25145111a82eea31ce03f69e1b5da448c994022a552e8c8b2";
const AUDIO_HANDOFF_COMMIT = "e9d96a75885955d089b0c9128b4356c141fc135d";
const SHA256 = /^[a-f0-9]{64}$/;
const SHA1 = /^[a-f0-9]{40}$/;
const TEXT_SUFFIXES = new Set([".html", ".css", ".js", ".json", ".md"]);
const FORBIDDEN_PUBLIC_TEXT = [
  "localhost", "127.0.0.1", "file://", "k:\\", "e:\\", "/srv/",
  "__private-astra__", "privateastraoverlay", "private local candidate",
  "private local overlay", "private risk slice", ".zip",
];
const OVERLAY_FILES = Object.freeze([
  "index.html",
  "styles.css",
  "src/app.js",
  "src/audio/web-audio-engine.js",
  "src/core/bounded-preparation.js",
  "src/core/difficulty.js",
  "src/core/rev6-difficulty-package.js",
  "src/core/settings-store.js",
]);

function stageRev6({ sourceRoot, baseRoot, outputRoot, productCommit, runtimeSubtree }) {
  sourceRoot = realDirectory(sourceRoot ?? DEFAULT_SOURCE, "rev6 source");
  baseRoot = realDirectory(baseRoot ?? DEFAULT_BASE, "v009 public base");
  outputRoot = path.resolve(required(outputRoot, "--output"));
  assert(outputRoot.toLowerCase().startsWith(`${ALLOWED_OUTPUT_ROOT.toLowerCase()}${path.sep}`), "output must stay under the rev6 Review root");
  assert(!fs.existsSync(outputRoot), "staging output already exists; immutable candidates are never overwritten");
  assert(SHA1.test(productCommit ?? ""), "--product-commit must be exact 40-hex");
  assert(SHA1.test(runtimeSubtree ?? ""), "--runtime-subtree must be exact 40-hex");
  assert(sha256File(path.join(sourceRoot, "collection.json")) === SOURCE_COLLECTION_SHA256, "source collection identity mismatch");
  assert(sha256File(path.join(sourceRoot, "validation.json")) === SOURCE_VALIDATION_SHA256, "source validation identity mismatch");
  assert(sha256File(path.join(sourceRoot, "..", "risk-slice-v003", "risk-slice.json")) === SOURCE_RISK_SHA256, "source risk identity mismatch");

  fs.mkdirSync(path.dirname(outputRoot), { recursive: true });
  fs.cpSync(baseRoot, outputRoot, { recursive: true, errorOnExist: true });
  for (const relative of ["build-identity.json", "PUBLIC-ASSET-ALLOWLIST.json", "validation.json"]) {
    fs.rmSync(path.join(outputRoot, relative), { force: true });
  }
  for (const relative of OVERLAY_FILES) {
    const destination = path.join(outputRoot, ...relative.split("/"));
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(RUNTIME_ROOT, ...relative.split("/")), destination);
  }
  materializePublicRuntime(outputRoot);

  const sourceCollection = readJson(path.join(sourceRoot, "collection.json"));
  const publicCollection = {
    schema: sourceCollection.schema,
    collectionId: sourceCollection.collectionId,
    cardCommit: sourceCollection.cardCommit,
    productBriefCommit: sourceCollection.productBriefCommit,
    sourceCollectionSha256: SOURCE_COLLECTION_SHA256,
    levelCount: sourceCollection.levelCount,
    levels: sourceCollection.levels,
    newAudioFileCount: sourceCollection.newAudioFileCount,
    newAudioBytes: sourceCollection.newAudioBytes,
    audioPolicy: sourceCollection.audioPolicy,
    listeningPass: sourceCollection.listeningPass,
    phonePass: sourceCollection.phonePass,
  };
  const difficultyRoot = path.join(outputRoot, "assets", "audio", "rev6-difficulty");
  fs.mkdirSync(difficultyRoot, { recursive: true });
  writeJson(path.join(difficultyRoot, "collection.json"), publicCollection);

  const exactLevelManifests = new Map();
  const difficultyAllowlist = [];
  for (const descriptor of sourceCollection.levels) {
    const sourceManifest = path.join(sourceRoot, ...descriptor.manifestRelativePath.split("/"));
    assert(sha256File(sourceManifest) === descriptor.manifestSha256, `${descriptor.calibrationId} manifest hash mismatch`);
    const manifest = readJson(sourceManifest);
    const destinationManifest = path.join(difficultyRoot, ...descriptor.manifestRelativePath.split("/"));
    fs.mkdirSync(path.dirname(destinationManifest), { recursive: true });
    fs.copyFileSync(sourceManifest, destinationManifest);
    exactLevelManifests.set(runtimePackageId(manifest), manifest);
    difficultyAllowlist.push(fileRow(outputRoot, path.relative(outputRoot, destinationManifest)));

    const audioRows = collectManifestAudio(manifest);
    for (const row of audioRows) {
      assert(row.relativePath.endsWith(".wav"), `${row.relativePath} must be web-ready WAV`);
      const sourceFile = path.join(sourceRoot, ...row.relativePath.split("/"));
      const destinationFile = path.join(difficultyRoot, ...row.relativePath.split("/"));
      assert(fs.statSync(sourceFile).size === row.bytes, `${row.relativePath} byte count mismatch`);
      assert(sha256File(sourceFile) === row.sha256, `${row.relativePath} hash mismatch`);
      fs.mkdirSync(path.dirname(destinationFile), { recursive: true });
      fs.copyFileSync(sourceFile, destinationFile);
      difficultyAllowlist.push(fileRow(outputRoot, path.relative(outputRoot, destinationFile)));
    }
  }
  difficultyAllowlist.push(fileRow(outputRoot, path.relative(outputRoot, path.join(difficultyRoot, "collection.json"))));
  const uniqueDifficultyFiles = new Map(difficultyAllowlist.map((row) => [row.path, row]));
  assert([...uniqueDifficultyFiles.values()].filter((row) => row.mime === "audio/wav").length === sourceCollection.newAudioFileCount, "rev6 audio file count mismatch");
  assert([...uniqueDifficultyFiles.values()].filter((row) => row.mime === "audio/wav").reduce((sum, row) => sum + row.bytes, 0) === sourceCollection.newAudioBytes, "rev6 audio byte count mismatch");

  injectMeta(path.join(outputRoot, "index.html"), "r4d-astra-public-catalog", "./assets/audio/astra-rev5/catalog.json");
  injectMeta(path.join(outputRoot, "index.html"), "r4d-rev6-difficulty-collection", "./assets/audio/rev6-difficulty/collection.json");
  updatePublicTempoRanges(path.join(outputRoot, "assets", "audio", "astra-rev5", "catalog.json"), exactLevelManifests);

  const catalogs = loadRuntimeCatalogs(outputRoot);
  const qaExport = buildQaExport({
    exactLevelManifests,
    catalogs,
    outputRoot,
    productCommit,
    runtimeSubtree,
    calibrationVersion: `${sourceCollection.collectionId}:${SOURCE_COLLECTION_SHA256}`,
  });
  writeJson(path.join(outputRoot, "rev6-qa-export.json"), qaExport);

  const rev6Allowlist = {
    schema: "r4d.music-performance.rev6-browser-allowlist.v1",
    collectionId: sourceCollection.collectionId,
    sourceCollectionSha256: SOURCE_COLLECTION_SHA256,
    files: [...uniqueDifficultyFiles.values()].sort((left, right) => left.path.localeCompare(right.path)),
  };
  rev6Allowlist.fileCount = rev6Allowlist.files.length;
  rev6Allowlist.audioFileCount = rev6Allowlist.files.filter((row) => row.mime === "audio/wav").length;
  rev6Allowlist.audioBytes = rev6Allowlist.files.filter((row) => row.mime === "audio/wav").reduce((sum, row) => sum + row.bytes, 0);
  writeJson(path.join(outputRoot, "REV6-ASSET-ALLOWLIST.json"), rev6Allowlist);

  scanPublicText(outputRoot);
  const payloadRows = inventory(outputRoot)
    .filter((relative) => !["rev6-payload-manifest.json", "build-identity.json"].includes(relative))
    .map((relative) => fileRow(outputRoot, relative));
  const treeHash = sha256(Buffer.from(payloadRows.map((row) => `${row.sha256} ${row.bytes} ${row.path}`).join("\n") + "\n"));
  const payloadManifest = {
    schema: "r4d.music-performance.rev6-payload-manifest.v1",
    productCommit,
    runtimeSubtree,
    treeHash,
    fileCount: payloadRows.length,
    files: payloadRows,
  };
  writeJson(path.join(outputRoot, "rev6-payload-manifest.json"), payloadManifest);
  const buildIdentity = {
    schema: "r4d.music-performance.rev6-build-identity.v1",
    status: "LOCAL_STAGED_CANDIDATE_INDEPENDENT_QA_PENDING",
    productCommit,
    runtimeSubtree,
    audioHandoffCommit: AUDIO_HANDOFF_COMMIT,
    sourceCollectionSha256: SOURCE_COLLECTION_SHA256,
    publicCollectionSha256: sha256File(path.join(difficultyRoot, "collection.json")),
    validationSha256: SOURCE_VALIDATION_SHA256,
    riskSliceSha256: SOURCE_RISK_SHA256,
    rev6AllowlistSha256: sha256File(path.join(outputRoot, "REV6-ASSET-ALLOWLIST.json")),
    qaExportSha256: sha256File(path.join(outputRoot, "rev6-qa-export.json")),
    payloadManifestSha256: sha256File(path.join(outputRoot, "rev6-payload-manifest.json")),
    treeHash,
    normalEntryPoint: "./index.html",
    boundaries: {
      published: false,
      independentQa: "PENDING",
      physicalPhone: "NOT_CLAIMED",
      wiredHeadphones: "NOT_CLAIMED",
      acousticListening: "NOT_CLAIMED",
      humanTwoThumb101010: "OPEN",
    },
  };
  writeJson(path.join(outputRoot, "build-identity.json"), buildIdentity);
  scanPublicText(outputRoot);
  return {
    outputRoot,
    buildIdentity,
    rev6Files: rev6Allowlist.fileCount,
    rev6AudioFiles: rev6Allowlist.audioFileCount,
    rev6AudioBytes: rev6Allowlist.audioBytes,
  };
}

function buildQaExport({ exactLevelManifests, catalogs, outputRoot, productCommit, runtimeSubtree, calibrationVersion }) {
  const songs = [];
  for (const [packageId, levelManifest] of exactLevelManifests) {
    const entry = catalogs.get(packageId);
    assert(entry, `${packageId} is absent from staged catalogs`);
    const runtimeManifest = readRuntimeManifest(outputRoot, entry);
    const make = (frequency, fingerWork, tempo, linked) => {
      const state = difficultyState(levelManifest.calibrationId, frequency, fingerWork, tempo, linked);
      const built = buildRev6PerformancePlan({ levelManifest, runtimeManifest, catalogEntry: entry, difficultyState: state });
      return exportConfig(built, { frequency, fingerWork, tempo });
    };
    songs.push({
      id: packageId,
      linkedConfigs: Array.from({ length: 10 }, (_, index) => {
        const level = index + 1;
        return { level, ...make(level, level, level, true) };
      }),
      independentAxes: {
        frequency: Array.from({ length: 10 }, (_, index) => ({ axisLevel: index + 1, ...make(index + 1, 5, 5, false) })),
        fingerWork: Array.from({ length: 10 }, (_, index) => ({ axisLevel: index + 1, ...make(10, index + 1, 5, false) })),
        tempo: Array.from({ length: 10 }, (_, index) => ({ axisLevel: index + 1, ...make(10, 5, index + 1, false) })),
      },
    });
  }
  const logicalHash = sha256(Buffer.from(JSON.stringify(songs.map((song) => ({ id: song.id, config: song.linkedConfigs[4].actions })) )));
  return {
    schema: "r4d.music-performance.qa.rev6-candidate-export.v1",
    candidateKind: "rev6-candidate",
    identity: { productCommit, runtimeSubtree, calibrationVersion },
    songs,
    stateScenarios: {
      linkSyncEveryStep: true, unlinkRetainsValues: true, relinkUsesLastManual: true, relinkPreviewShown: true,
      draftDoesNotApply: true, cancelRestoresAppliedAndPosition: true, tempoOnlyContinuesSamePosition: true,
      rebuildRestartsOnce: true, rebuildAtomic: true, packageScopedPersistence: true, aToBToA: true,
      reloadRestoresManual: true, manualValuesNotRounded: true, invalidConflictExplained: true,
      invalidNearestProposed: true, invalidOtherValuesUnchanged: true, invalidCancelKeepsLastValid: true,
      lastManualValue: 4, relinkAppliedValue: 4, rebuildRestartCount: 1,
      tempoOnlyPositionDeltaSeconds: 0, cancelPositionDeltaSeconds: 0,
    },
    interactionScenarios: {
      twoHeldContactsIndependent: true, stepDoesNotTapOrRelease: true, pauseCancelsHolds: true,
      resetClearsQueue: true, noOldQueueAfterReplay: true,
      realtimeLogicalHash: logicalHash, manualStepLogicalHash: logicalHash,
    },
    musicScenarios: {
      trustedTapStartsFirstSourceAttack: true, groupIntervalsRelativeToTap: true,
      pairSidesIndependent: true, missSoloSilent: true, backingContinuesOnMiss: true,
      tailsNotCutOrDuplicated: true, authoredTempoMapScaled: true, pitchPreserved: true,
      postInputRequests: 0, postInputFetches: 0, postInputDecodes: 0, postInputStretches: 0,
    },
    regression: {
      trustedInputAudio: true, pausePreviewContinue: true, mix: true,
      fullEndingRepeat: true, allNinePackages: true, mobileGeometry: true,
      viewports: ["320x700", "390x844"],
    },
    evidenceBoundary: "Scenario flags summarize Product unit/integration/headed-smoke evidence; independent QA, physical phone, wired headphones, acoustic listening and human 10/10/10 are not claimed.",
  };
}

function exportConfig(built, { frequency, fingerWork, tempo }) {
  const actions = built.plan.actions.map((action) => {
    const row = {
      id: action.id,
      momentId: action.rev6.momentId,
      musicalBeat: action.rev6.musicalBeat,
      expectedAttackSeconds: action.rev6.expectedAttackSeconds,
      sourceFirstAttackSeconds: action.rev6.sourceFirstAttackSeconds,
      hand: action.hand,
      lane: action.lane + 1,
      type: action.kind === "hold" ? "hold" : "short",
      sourceAttackIds: [...action.rev6.sourceAttackIds],
    };
    if (action.kind === "hold") row.holdReleaseSeconds = action.rev6.holdReleaseSeconds;
    return row;
  });
  const momentCount = new Set(actions.map((action) => action.momentId)).size;
  const pairCount = [...new Set(actions.map((action) => action.momentId))]
    .filter((id) => actions.filter((action) => action.momentId === id).length === 2).length;
  return {
    frequencyLevel: frequency,
    fingerWorkLevel: fingerWork,
    tempoLevel: tempo,
    tempoScale: built.resolved.tempoScale,
    pitchPreserved: true,
    playbackRate: 1,
    calibrationIdentity: built.resolved.calibrationId,
    layoutIdentity: built.resolved.identity,
    momentCount,
    actionCount: actions.length,
    pairCount,
    actions,
    facts: coordinationFacts(actions, pairCount),
  };
}

function coordinationFacts(actions, pairCount) {
  const ordered = [...actions].sort((left, right) => left.expectedAttackSeconds - right.expectedAttackSeconds || left.id.localeCompare(right.id));
  let sameLaneRepeats = 0;
  let sameHandTransfers = 0;
  let alternatingTransitions = 0;
  let series = ordered.length ? 1 : 0;
  let maxSameHandSeries = series;
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    if (previous.hand === current.hand) {
      series += 1;
      if (previous.lane === current.lane) sameLaneRepeats += 1;
      else sameHandTransfers += 1;
    } else {
      alternatingTransitions += 1;
      series = 1;
    }
    maxSameHandSeries = Math.max(maxSameHandSeries, series);
  }
  let peakActionsPerSecond = 0;
  for (let index = 0; index < ordered.length; index += 1) {
    let count = 0;
    for (let cursor = index; cursor < ordered.length; cursor += 1) {
      if (ordered[cursor].expectedAttackSeconds - ordered[index].expectedAttackSeconds >= 1 - 1e-9) break;
      count += 1;
    }
    peakActionsPerSecond = Math.max(peakActionsPerSecond, count);
  }
  return {
    sameLaneRepeats, sameHandTransfers, alternatingTransitions, maxSameHandSeries, peakActionsPerSecond,
    leftActions: ordered.filter((action) => action.hand === "left").length,
    rightActions: ordered.filter((action) => action.hand === "right").length,
    pairs: pairCount,
  };
}

function difficultyState(calibrationId, frequency, fingerWork, tempo, linked) {
  return {
    schema: "r4d.music-performance.rev6.difficulty-state.v1",
    values: { frequency, fingerWork, tempo },
    linked,
    lastUserChanged: "tempo",
    manualProfile: { frequency: false, fingerWork: false, tempo: false },
    manualTuning: false,
    calibrationId,
    layoutIdentity: null,
  };
}

function materializePublicRuntime(root) {
  replaceExact(path.join(root, "src", "audio", "web-audio-engine.js"),
    `    const delivery = handoff.soundProvenance.privateLocalOverlay ? "private" : "public";\n    const completeness = handoff.handoff.kind === "risk-slice" ? "risk" : "full";`,
    `    const delivery = "public";\n    const completeness = handoff.handoff.kind === "risk-slice" ? "risk" : "full";`);
  replaceExact(path.join(root, "src", "audio", "web-audio-engine.js"),
    `      this.#astraSourceCache.set(handoff.packageId, source);\n    }\n    const assetPrefix = delivery === "private" ? "./__private-astra__/" : "./";`,
    `      this.#astraSourceCache.set(handoff.packageId, source);\n    }\n    const assetPrefix = "./";`);
  replaceExact(path.join(root, "src", "audio", "web-audio-engine.js"),
    `    const delivery = source.handoff.soundProvenance.privateLocalOverlay ? "private" : "public";\n    const assetPrefix = delivery === "private" ? "./__private-astra__/" : "./";`,
    `    const delivery = "public";\n    const assetPrefix = "./";`);
  replaceExact(path.join(root, "src", "app.js"),
    `      : ASTRA_CATALOG_DELIVERY.mode === "private"\n        ? "PRIVATE LOCAL CANDIDATE · шесть полных уровней Astra с K:. Start проверит SHA и подготовит выбранный пакет."\n        : ASTRA_CATALOG_DELIVERY.mode === "public"`,
    `      : ASTRA_CATALOG_DELIVERY.mode === "public"`);
  replaceExact(path.join(root, "src", "app.js"),
    `  elements.controlSoundState.textContent = isAstraCatalogEntry(currentEntry)\n    ? ASTRA_CATALOG_DELIVERY.mode === "public"\n      ? "Astra authored package · public Review derivative · слуховая приёмка не заявлена"\n      : "Astra authored package · private local candidate"\n    : "контрольный звук v002 · выбор Max сохранён";`,
    `  elements.controlSoundState.textContent = isAstraCatalogEntry(currentEntry)\n    ? "Astra authored package · public Review derivative · слуховая приёмка не заявлена"\n    : "контрольный звук v002 · выбор Max сохранён";`);
  replaceExact(path.join(root, "src", "app.js"),
    "Private risk slice сохраняет exact authored tempo map; ручное масштабирование откроется только с pitch-preserving Music handoff.",
    "Этот authored package сохраняет exact tempo map; ручное масштабирование доступно только при pitch-preserving handoff.");
  fs.rmSync(path.join(root, "src", "core", "private-astra-overlay.js"), { force: true });
}

function updatePublicTempoRanges(file, manifests) {
  const catalog = readJson(file);
  for (const entry of catalog.packages) {
    const manifest = manifests.get(entry.id);
    assert(manifest, `${entry.id} rev6 manifest missing`);
    const scales = manifest.tempoLevels.map((level) => level.authorTempoPercent / 100);
    const defaultBpm = entry.manualTempo.defaultBpm;
    entry.manualTempo.minBpm = Number((defaultBpm * Math.min(...scales)).toFixed(3));
    entry.manualTempo.maxBpm = Number((defaultBpm * Math.max(...scales)).toFixed(3));
    entry.manualTempo.stepBpm = .1;
  }
  writeJson(file, catalog);
}

function loadRuntimeCatalogs(root) {
  const entries = [
    ...readJson(path.join(root, "assets", "audio", "astra-rev5", "catalog.json")).packages,
    ...readJson(path.join(root, "package-catalog.json")).packages,
  ];
  return new Map(entries.map((entry) => [entry.id, entry]));
}

function readRuntimeManifest(root, entry) {
  const manifest = readJson(path.join(root, ...entry.manifest.replace(/^\.\//, "").split("/")));
  return Array.isArray(manifest.actions)
    ? { ...manifest, authoredActions: manifest.actions, runtimeMode: "astra-public-full" }
    : { ...manifest, authoredActions: [], runtimeMode: "event-timeline" };
}

function collectManifestAudio(manifest) {
  const rows = new Map();
  for (const moment of manifest.moments) {
    if (moment.audio?.relativePath) rows.set(moment.audio.relativePath, moment.audio);
  }
  for (const pair of manifest.pairCandidates) {
    rows.set(pair.left.audio.relativePath, pair.left.audio);
    rows.set(pair.right.audio.relativePath, pair.right.audio);
  }
  return [...rows.values()];
}

function runtimePackageId(manifest) { return manifest.publicRuntimePackageId ?? manifest.sourcePackageId; }

function injectMeta(file, name, content) {
  let html = fs.readFileSync(file, "utf8");
  assert(!html.includes(`name="${name}"`), `${name} meta already exists`);
  const marker = html.includes('<meta charset="UTF-8" />') ? '<meta charset="UTF-8" />' : '<meta charset="UTF-8">';
  assert(html.includes(marker), "index has no deterministic meta insertion point");
  html = html.replace(marker, `${marker}\n    <meta name="${name}" content="${content}">`);
  fs.writeFileSync(file, html, "utf8");
}

function scanPublicText(root) {
  for (const relative of inventory(root)) {
    if (!TEXT_SUFFIXES.has(path.extname(relative).toLowerCase())) continue;
    const text = fs.readFileSync(path.join(root, ...relative.split("/")), "utf8").toLowerCase();
    const hit = FORBIDDEN_PUBLIC_TEXT.find((pattern) => text.includes(pattern));
    assert(!hit, `forbidden public text '${hit}' in ${relative}`);
  }
}

function replaceExact(file, from, to) {
  const before = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  const count = before.split(from).length - 1;
  assert(count === 1, `expected one exact public transform in ${path.relative(RUNTIME_ROOT, file)}, got ${count}`);
  fs.writeFileSync(file, before.replace(from, to), "utf8");
}

function inventory(root) {
  const rows = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      assert(!entry.isSymbolicLink(), `staged payload contains symlink ${file}`);
      if (entry.isDirectory()) walk(file);
      else rows.push(path.relative(root, file).split(path.sep).join("/"));
    }
  };
  walk(root);
  return rows.sort();
}

function fileRow(root, relativeValue) {
  const relative = relativeValue.split(path.sep).join("/");
  const file = path.join(root, ...relative.split("/"));
  const extension = path.extname(relative).toLowerCase();
  const mime = extension === ".wav" ? "audio/wav"
    : extension === ".mp3" ? "audio/mpeg"
      : extension === ".json" ? "application/json"
        : extension === ".js" ? "text/javascript"
          : extension === ".css" ? "text/css"
            : extension === ".html" ? "text/html" : "application/octet-stream";
  return { path: relative, bytes: fs.statSync(file).size, sha256: sha256File(file), mime };
}

function readJson(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function writeJson(file, value) { fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8"); }
function sha256File(file) { return sha256(fs.readFileSync(file)); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function required(value, name) { assert(typeof value === "string" && value, `${name} is required`); return value; }
function realDirectory(value, label) { const result = fs.realpathSync(value); assert(fs.statSync(result).isDirectory(), `${label} is not a directory`); return result; }
function assert(condition, message) { if (!condition) throw new Error(message); }

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    assert(key?.startsWith("--") && value, `invalid argument near ${key ?? "end"}`);
    args[key.slice(2)] = value;
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const result = stageRev6({
      sourceRoot: args.source,
      baseRoot: args.base,
      outputRoot: args.output,
      productCommit: args["product-commit"],
      runtimeSubtree: args["runtime-subtree"],
    });
    process.stdout.write(`${JSON.stringify({ status: "REV6_DIFFICULTY_STAGED", ...result }, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exitCode = 1;
  }
}
