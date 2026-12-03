import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validatePackageCatalog } from "../src/core/music-package.js";
import { validateRev2HandoffData, validateRev2RuntimeManifest } from "../src/core/rev2-package.js";

const MUSIC_COMMIT = "61d6831df2a75501637d6de51ff4f60efba26937";
const SHARED_ID = "r4d-music-rev2-shared-harmonica-01";
const SHARED_MANIFEST_SHA256 = "d1aa85fb717fb1ae71a7c252035b4b17a8551a3cd42448c925a6aad18ea776f9";
const SHARED_ROOT = process.env.R4D_REV2_HARMONICA_PACKAGE ??
  "K:/Agents/R4D/Music-Performance-01/music/rev2/shared/r4d-music-rev2-shared-harmonica-01";
const MOUNTAIN_DATA_ALLOWLIST = new Set([
  "data/accompaniment-events.json",
  "data/instrument-map.json",
  "data/motif-events.json",
]);
const PACKAGE_SPECS = Object.freeze([
  Object.freeze({
    kind: "mountain-with-shared-timbre",
    id: "r4d-music-mountain-king-rev2-slice-01",
    title: "В пещере горного короля · rev2",
    sourceRoot: process.env.R4D_REV2_MOUNTAIN_PACKAGE ??
      "K:/Agents/R4D/Music-Performance-01/music/rev2/package/r4d-music-mountain-king-rev2-slice-01",
    sourceManifestSha256: "e5c169c5a9a4f47b0bc0183c891ad2cc33bcae555f44c7d54f627ccbb5c5e129",
  }),
  Object.freeze({
    kind: "authored-allowlist",
    id: "r4d-music-rondo-alla-turca-rev2-01",
    sourceRoot: process.env.R4D_REV2_RONDO_PACKAGE ??
      "K:/Agents/R4D/Music-Performance-01/music/rev2/package/r4d-music-rondo-alla-turca-rev2-01",
    sourceManifestSha256: "6a887b0fcd7420f83b75538d2bd3f356e26f60953a99ebdd41ce73658da5c3a3",
    runtimeAllowlistSha256: "84cf509e452114250d287b9ddef51836ad0a6db8852d1b9eb8e7805c1918cffc",
  }),
  Object.freeze({
    kind: "authored-allowlist",
    id: "r4d-music-wellerman-rev2-01",
    sourceRoot: process.env.R4D_REV2_WELLERMAN_PACKAGE ??
      "K:/Agents/R4D/Music-Performance-01/music/rev2/package/r4d-music-wellerman-rev2-01",
    sourceManifestSha256: "3022bb3a40daf7c4cb136e5d85471b3d5bc4c7f6a82687b1fec836ca419ba7b7",
    runtimeAllowlistSha256: "262b2a4ad1e29bc403966316c6885c89425eaf52c9a19b678db41e9e8534e9a2",
  }),
]);

const checkOnly = process.argv.includes("--check");
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const runtimeRoot = path.resolve(scriptDirectory, "..");
const catalogPath = path.join(runtimeRoot, "package-catalog.json");

const shared = await loadSharedHarmonica();
const plans = [];
for (const spec of PACKAGE_SPECS) {
  plans.push(spec.kind === "mountain-with-shared-timbre"
    ? await buildMountainPlan(spec, shared)
    : await buildAllowlistPlan(spec, shared));
}

const catalog = validatePackageCatalog({
  catalogVersion: 2,
  packages: plans.map((plan) => ({
    id: plan.manifest.id,
    title: plan.manifest.title,
    manifest: `./assets/audio/${plan.manifest.id}/manifest.json`,
    manifestSha256: plan.manifestSha256,
    defaultTempoId: "manual-event-timeline",
    tempoOptions: [{
      id: "manual-event-timeline",
      label: "Событийный transport",
      tempoBpm: plan.manifest.manualTempo.defaultBpm,
    }],
    defaultTimbreId: "vsco2ce-solo-violin-rev2",
    timbreOptions: plan.manifest.timbres.map(({ id, label }) => ({ id, label })),
    defaultReleaseId: "natural",
    releaseOptions: [
      { id: "articulated", label: "Чёткое" },
      { id: "natural", label: "Мягкое" },
    ],
    manualTempo: plan.manifest.manualTempo,
  })),
});
const catalogText = `${JSON.stringify(catalog, null, 2)}\n`;

if (checkOnly) {
  for (const plan of plans) await verifyIntegratedPlan(plan);
  const actualCatalog = validatePackageCatalog(JSON.parse(await fs.readFile(catalogPath, "utf8")));
  if (JSON.stringify(actualCatalog) !== JSON.stringify(catalog)) throw new Error("three-package catalog is stale");
} else {
  for (const plan of plans) await writeIntegratedPlan(plan);
  await fs.writeFile(catalogPath, catalogText, "utf8");
}

console.log(JSON.stringify({
  status: "PASS",
  mode: checkOnly ? "check" : "integrate",
  musicCommit: MUSIC_COMMIT,
  sharedTimbre: {
    id: SHARED_ID,
    manifestSha256: SHARED_MANIFEST_SHA256,
    audioAssets: shared.audioItems.length,
  },
  packages: plans.map((plan) => ({
    id: plan.manifest.id,
    sourceManifestSha256: plan.manifest.source.packageManifestSha256,
    runtimeAllowlistSha256: plan.manifest.source.runtimeAllowlistSha256 ?? null,
    generatedManifestSha256: plan.manifestSha256,
    runtimeFiles: plan.runtimeItems.length,
    runtimeAudioFiles: plan.runtimeItems.filter((item) => item.kind === "audio").length,
    actions: plan.handoff.actions.actions.length,
    notes: plan.handoff.actions.actions.flatMap((action) => action.notes).length,
    holds: plan.handoff.actions.actions.filter((action) => action.type === "hold").map((action) => action.id),
    hands: Object.fromEntries(["left", "right"].map((hand) => [
      hand,
      plan.handoff.actions.actions.filter((action) => action.hand === hand).length,
    ])),
    manualTempo: plan.manifest.manualTempo,
    timbres: plan.manifest.timbres.map((timbre) => timbre.id),
  })),
}, null, 2));

async function loadSharedHarmonica() {
  const manifestBytes = await fs.readFile(path.join(SHARED_ROOT, "manifest.json"));
  if (sha256(manifestBytes) !== SHARED_MANIFEST_SHA256) throw new Error("shared harmonica manifest hash mismatch");
  const manifest = JSON.parse(manifestBytes);
  if (manifest.bundleId !== SHARED_ID) throw new Error("shared harmonica identity mismatch");
  for (const item of manifest.files) await verifyItem(SHARED_ROOT, item);
  const audioItems = manifest.files.filter((item) => item.path.startsWith("assets/") && item.path.endsWith(".mp3"));
  if (audioItems.length !== 28) throw new Error(`shared harmonica has ${audioItems.length} audio assets instead of 28`);
  const mappingItem = manifest.files.find((item) => item.path === "harmonica-mapping.json");
  if (!mappingItem) throw new Error("shared harmonica mapping is missing");
  const mapping = JSON.parse(await fs.readFile(path.join(SHARED_ROOT, mappingItem.path), "utf8"));
  if (mapping.bundleId !== SHARED_ID) throw new Error("shared harmonica mapping identity mismatch");
  return Object.freeze({ manifest, audioItems, mappingItem, mapping });
}

async function buildMountainPlan(spec, shared) {
  const sourceManifest = await loadSourceManifest(spec);
  const baseFiles = sourceManifest.files.filter((item) => {
    const normalized = normalize(item.path);
    return (normalized.startsWith("assets/") && normalized.endsWith(".mp3")) || MOUNTAIN_DATA_ALLOWLIST.has(normalized);
  });
  if (baseFiles.length !== 39) throw new Error(`Mountain base allowlist has ${baseFiles.length} files instead of 39`);
  const baseItems = baseFiles.map((item) => copyItem(spec.sourceRoot, item.path, item.path, item, item.path.startsWith("assets/") ? "audio" : "data"));
  const sharedAudio = shared.audioItems.map((item) => copyItem(SHARED_ROOT, item.path, item.path, item, "audio"));
  const mappingDestination = "data/harmonica-mapping.json";
  const mappingItem = copyItem(SHARED_ROOT, shared.mappingItem.path, mappingDestination, shared.mappingItem, "data");
  const runtimeItems = [...baseItems, ...sharedAudio, mappingItem];
  assertUniqueDestinations(runtimeItems);
  const baseMap = new Map(baseItems.map((item) => [item.destinationPath, item]));
  const actions = await readJson(spec.sourceRoot, "data/motif-events.json");
  const accompaniment = await readJson(spec.sourceRoot, "data/accompaniment-events.json");
  const instruments = await readJson(spec.sourceRoot, "data/instrument-map.json");
  const timbres = [
    {
      id: "vsco2ce-solo-violin-rev2",
      label: "VSCO 2 CE Solo Violin",
      shortRole: "soloShort",
      holdRole: "soloHold",
      releaseSampleRoles: [],
      license: "CC0-1.0",
    },
    shared.mapping.timbre,
  ];
  const manifestSource = {
    contractVersion: 3,
    id: spec.id,
    title: spec.title,
    durationBeats: actions.musicalBeats,
    manualTempo: manualTempoFromActions(actions),
    timbres,
    data: {
      actions: dataReference(baseMap, "data/motif-events.json"),
      accompaniment: dataReference(baseMap, "data/accompaniment-events.json"),
      instruments: dataReference(baseMap, "data/instrument-map.json"),
      harmonica: { url: `./${mappingDestination}`, sha256: shared.mappingItem.sha256 },
    },
    source: {
      musicCommit: MUSIC_COMMIT,
      packageManifestSha256: spec.sourceManifestSha256,
      sharedTimbreManifestSha256: SHARED_MANIFEST_SHA256,
    },
    rights: sourceManifest.rights,
    runtimeFiles: runtimeItems.map(runtimeFileRecord),
  };
  return finishPlan(spec, runtimeItems, manifestSource, { actions, accompaniment, instruments, harmonica: shared.mapping });
}

async function buildAllowlistPlan(spec, shared) {
  const sourceManifest = await loadSourceManifest(spec);
  const allowlistBytes = await fs.readFile(path.join(spec.sourceRoot, "runtime-allowlist.json"));
  if (sha256(allowlistBytes) !== spec.runtimeAllowlistSha256) throw new Error(`${spec.id} runtime allowlist hash mismatch`);
  const allowlist = JSON.parse(allowlistBytes);
  if (allowlist.packageId !== spec.id) throw new Error(`${spec.id} runtime allowlist identity mismatch`);
  if (allowlist.runtimeFiles.length !== 72) throw new Error(`${spec.id} runtime allowlist must contain 72 files`);
  const sourceMap = new Map(sourceManifest.files.map((item) => [item.path, item]));
  const runtimeItems = allowlist.runtimeFiles.map((item) => {
    const sourceItem = sourceMap.get(item.path);
    if (!sourceItem || sourceItem.sha256 !== item.sha256 || sourceItem.bytes !== item.bytes) {
      throw new Error(`${spec.id} allowlist is not pinned by source manifest: ${item.path}`);
    }
    return copyItem(spec.sourceRoot, item.path, item.path, item, item.kind);
  });
  assertUniqueDestinations(runtimeItems);
  assertNoForbiddenRuntimeFiles(runtimeItems);
  assertSharedAssetsMatch(spec.id, runtimeItems, shared);
  const actions = await readJson(spec.sourceRoot, "data/motif-events.json");
  const accompaniment = await readJson(spec.sourceRoot, "data/accompaniment-events.json");
  const instruments = await readJson(spec.sourceRoot, "data/instrument-map.json");
  const spatial = await readJson(spec.sourceRoot, "data/spatial-processing.json");
  assertEmbeddedHarmonicaMatches(spec.id, allowlist, instruments, shared);
  const manifestSource = {
    contractVersion: 3,
    id: spec.id,
    title: allowlist.title,
    durationBeats: allowlist.durationBeats,
    manualTempo: allowlist.manualTempo,
    timbres: allowlist.timbreOptions,
    data: {
      ...allowlist.runtimeManifestData,
      spatial: { url: allowlist.spatial.url, sha256: allowlist.spatial.sha256 },
    },
    source: {
      musicCommit: MUSIC_COMMIT,
      packageManifestSha256: spec.sourceManifestSha256,
      runtimeAllowlistSha256: spec.runtimeAllowlistSha256,
      sharedTimbreManifestSha256: SHARED_MANIFEST_SHA256,
    },
    rights: sourceManifest.rights,
    runtimeFiles: runtimeItems.map(runtimeFileRecord),
  };
  return finishPlan(spec, runtimeItems, manifestSource, { actions, accompaniment, instruments, spatial });
}

function finishPlan(spec, runtimeItems, manifestSource, handoffSource) {
  assertNoForbiddenRuntimeFiles(runtimeItems);
  const manifest = validateRev2RuntimeManifest(manifestSource);
  const handoff = validateRev2HandoffData(manifest, handoffSource);
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  return Object.freeze({
    spec,
    runtimeItems: Object.freeze(runtimeItems),
    manifest,
    handoff,
    manifestText,
    manifestSha256: sha256(Buffer.from(manifestText)),
    outputRoot: path.join(runtimeRoot, "assets/audio", spec.id),
  });
}

async function loadSourceManifest(spec) {
  const bytes = await fs.readFile(path.join(spec.sourceRoot, "manifest.json"));
  if (sha256(bytes) !== spec.sourceManifestSha256) throw new Error(`${spec.id} source manifest hash mismatch`);
  const manifest = JSON.parse(bytes);
  if (manifest.packageId !== spec.id) throw new Error(`${spec.id} source manifest identity mismatch`);
  for (const item of manifest.files) await verifyItem(spec.sourceRoot, item);
  return manifest;
}

function assertSharedAssetsMatch(packageId, runtimeItems, shared) {
  const itemMap = new Map(runtimeItems.map((item) => [item.destinationPath, item]));
  for (const sharedItem of shared.audioItems) {
    const item = itemMap.get(sharedItem.path);
    if (!item || item.sha256 !== sharedItem.sha256 || item.bytes !== sharedItem.bytes) {
      throw new Error(`${packageId} does not contain exact shared harmonica asset ${sharedItem.path}`);
    }
  }
}

function assertEmbeddedHarmonicaMatches(packageId, allowlist, instruments, shared) {
  if (JSON.stringify(allowlist.timbreOptions[1]) !== JSON.stringify(shared.mapping.timbre)) {
    throw new Error(`${packageId} harmonica timbre metadata differs from shared mapping`);
  }
  for (const [role, zones] of Object.entries(shared.mapping.roles)) {
    if (JSON.stringify(instruments.roles[role]) !== JSON.stringify(zones)) {
      throw new Error(`${packageId} role ${role} differs from shared mapping`);
    }
  }
  for (const id of ["articulated", "natural"]) {
    if (JSON.stringify(instruments.releaseProfiles[id]) !== JSON.stringify(shared.mapping.releaseProfiles[id])) {
      throw new Error(`${packageId} release profile ${id} differs from shared mapping`);
    }
  }
}

async function writeIntegratedPlan(plan) {
  assertInsideRuntime(plan.outputRoot);
  await fs.rm(plan.outputRoot, { recursive: true, force: true });
  await fs.mkdir(plan.outputRoot, { recursive: true });
  for (const item of plan.runtimeItems) {
    const destination = path.join(plan.outputRoot, item.destinationPath);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(path.join(item.sourceRoot, item.sourcePath), destination);
    if ((await digestFile(destination)) !== item.sha256) throw new Error(`copied hash mismatch: ${item.destinationPath}`);
  }
  await fs.writeFile(path.join(plan.outputRoot, "manifest.json"), plan.manifestText, "utf8");
}

async function verifyIntegratedPlan(plan) {
  const expectedPaths = new Set([...plan.runtimeItems.map((item) => normalize(item.destinationPath)), "manifest.json"]);
  const actualPaths = new Set((await listFiles(plan.outputRoot)).map((item) => normalize(path.relative(plan.outputRoot, item))));
  if (JSON.stringify([...actualPaths].sort()) !== JSON.stringify([...expectedPaths].sort())) {
    throw new Error(`${plan.manifest.id} contains missing or unexpected files`);
  }
  for (const item of plan.runtimeItems) {
    if ((await digestFile(path.join(plan.outputRoot, item.destinationPath))) !== item.sha256) {
      throw new Error(`${plan.manifest.id} integrated hash mismatch: ${item.destinationPath}`);
    }
  }
  if ((await fs.readFile(path.join(plan.outputRoot, "manifest.json"), "utf8")) !== plan.manifestText) {
    throw new Error(`${plan.manifest.id} runtime manifest is stale`);
  }
}

function copyItem(sourceRoot, sourcePath, destinationPath, item, kind) {
  return Object.freeze({
    sourceRoot,
    sourcePath,
    destinationPath,
    sha256: item.sha256,
    bytes: item.bytes,
    kind,
  });
}

function runtimeFileRecord(item) {
  return { path: item.destinationPath, sha256: item.sha256, bytes: item.bytes, kind: item.kind };
}

function dataReference(itemMap, relativePath) {
  const item = itemMap.get(relativePath);
  if (!item) throw new Error(`runtime data is not source-authorized: ${relativePath}`);
  return { url: `./${relativePath}`, sha256: item.sha256 };
}

function manualTempoFromActions(actions) {
  return {
    audioStrategy: "event-timeline",
    preservesPitch: true,
    accompanimentFollowsBpm: true,
    soloFollowsBpm: true,
    minBpm: actions.manualTempoBpm.minimum,
    maxBpm: actions.manualTempoBpm.maximum,
    stepBpm: actions.manualTempoBpm.step,
    defaultBpm: actions.manualTempoBpm.default,
  };
}

function assertUniqueDestinations(items) {
  const paths = new Set();
  for (const item of items) {
    if (paths.has(item.destinationPath)) throw new Error(`duplicate runtime destination ${item.destinationPath}`);
    paths.add(item.destinationPath);
  }
}

function assertNoForbiddenRuntimeFiles(items) {
  if (items.some((item) => /(?:^|\/)(?:qa-reference-only|renders?|source)(?:\/|$)|\.(?:wav|ogg)$/i.test(item.destinationPath))) {
    throw new Error("forbidden source leaked into runtime allowlist");
  }
}

async function verifyItem(root, item) {
  const relativePath = normalize(item.path);
  if (relativePath.startsWith("../") || path.isAbsolute(relativePath)) throw new Error(`unsafe source path ${item.path}`);
  const filename = path.join(root, item.path);
  const stat = await fs.stat(filename).catch(() => null);
  if (!stat?.isFile()) throw new Error(`source manifest file missing: ${item.path}`);
  if (stat.size !== item.bytes) throw new Error(`source size mismatch: ${item.path}`);
  if ((await digestFile(filename)) !== item.sha256) throw new Error(`source hash mismatch: ${item.path}`);
}

async function readJson(root, relativePath) {
  return JSON.parse(await fs.readFile(path.join(root, relativePath), "utf8"));
}

async function listFiles(root) {
  const output = [];
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    const filename = path.join(root, entry.name);
    if (entry.isDirectory()) output.push(...(await listFiles(filename)));
    else if (entry.isFile()) output.push(filename);
  }
  return output;
}

function assertInsideRuntime(target) {
  const relative = path.relative(runtimeRoot, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error(`unsafe output ${target}`);
}

async function digestFile(filename) { return sha256(await fs.readFile(filename)); }
function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function normalize(value) { return value.replaceAll("\\", "/"); }
