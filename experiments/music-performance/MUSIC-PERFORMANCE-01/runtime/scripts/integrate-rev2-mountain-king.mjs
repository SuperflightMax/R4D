import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validatePackageCatalog } from "../src/core/music-package.js";
import { validateRev2HandoffData, validateRev2RuntimeManifest } from "../src/core/rev2-package.js";

const PACKAGE_ID = "r4d-music-mountain-king-rev2-slice-01";
const SOURCE_MANIFEST_SHA256 = "e5c169c5a9a4f47b0bc0183c891ad2cc33bcae555f44c7d54f627ccbb5c5e129";
const MUSIC_COMMIT = "107a3404d7637987dd8948b25a4bce7f1ce5c895";
const SOURCE_ROOT =
  process.env.R4D_REV2_MOUNTAIN_PACKAGE ??
  "K:/Agents/R4D/Music-Performance-01/music/rev2/package/r4d-music-mountain-king-rev2-slice-01";
const DATA_ALLOWLIST = new Set([
  "data/accompaniment-events.json",
  "data/instrument-map.json",
  "data/motif-events.json",
]);

const checkOnly = process.argv.includes("--check");
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const runtimeRoot = path.resolve(scriptDirectory, "..");
const outputRoot = path.join(runtimeRoot, "assets/audio", PACKAGE_ID);
const catalogPath = path.join(runtimeRoot, "package-catalog.json");
assertInsideRuntime(outputRoot);

const sourceManifestBytes = await fs.readFile(path.join(SOURCE_ROOT, "manifest.json"));
if (sha256(sourceManifestBytes) !== SOURCE_MANIFEST_SHA256) throw new Error("rev2 source manifest hash mismatch");
const sourceManifest = JSON.parse(sourceManifestBytes);
if (sourceManifest.packageId !== PACKAGE_ID) throw new Error("rev2 source manifest identity mismatch");

for (const item of sourceManifest.files) await verifySourceItem(item);
const runtimeSourceFiles = sourceManifest.files.filter((item) => isRuntimeAllowed(item.path));
if (runtimeSourceFiles.length !== 39) {
  throw new Error(`rev2 runtime allowlist has ${runtimeSourceFiles.length} files instead of 39`);
}
if (runtimeSourceFiles.some((item) => /(?:qa-reference-only|renders?)|\.(?:wav|ogg)$/i.test(item.path))) {
  throw new Error("forbidden rev2 source leaked into runtime allowlist");
}

const fileByPath = new Map(runtimeSourceFiles.map((item) => [normalize(item.path), item]));
const actions = await readSourceJson("data/motif-events.json");
const accompaniment = await readSourceJson("data/accompaniment-events.json");
const instruments = await readSourceJson("data/instrument-map.json");
const runtimeManifestSource = {
  contractVersion: 3,
  id: PACKAGE_ID,
  title: "В пещере горного короля · rev2",
  durationBeats: actions.musicalBeats,
  manualTempo: {
    audioStrategy: "event-timeline",
    preservesPitch: true,
    accompanimentFollowsBpm: true,
    soloFollowsBpm: true,
    minBpm: actions.manualTempoBpm.minimum,
    maxBpm: actions.manualTempoBpm.maximum,
    stepBpm: actions.manualTempoBpm.step,
    defaultBpm: actions.manualTempoBpm.default,
  },
  data: {
    actions: dataReference("data/motif-events.json"),
    accompaniment: dataReference("data/accompaniment-events.json"),
    instruments: dataReference("data/instrument-map.json"),
  },
  source: {
    musicCommit: MUSIC_COMMIT,
    packageManifestSha256: SOURCE_MANIFEST_SHA256,
  },
  rights: sourceManifest.rights,
  runtimeFiles: runtimeSourceFiles.map((item) => ({
    path: item.path,
    sha256: item.sha256,
    bytes: item.bytes,
    kind: item.path.startsWith("assets/") ? "audio" : "data",
  })),
};
const runtimeManifest = validateRev2RuntimeManifest(runtimeManifestSource);
validateRev2HandoffData(runtimeManifest, { actions, accompaniment, instruments });
const manifestText = `${JSON.stringify(runtimeManifest, null, 2)}\n`;
const manifestSha256 = sha256(Buffer.from(manifestText));

const catalogSource = JSON.parse(await fs.readFile(catalogPath, "utf8"));
const catalogEntry = {
  id: PACKAGE_ID,
  title: runtimeManifest.title,
  manifest: `./assets/audio/${PACKAGE_ID}/manifest.json`,
  manifestSha256,
  defaultTempoId: "manual-event-timeline",
  tempoOptions: [{ id: "manual-event-timeline", label: "Событийный transport", tempoBpm: 96 }],
  defaultTimbreId: "vsco2ce-solo-violin",
  timbreOptions: [{ id: "vsco2ce-solo-violin", label: "VSCO 2 CE Solo Violin" }],
  defaultReleaseId: "natural",
  releaseOptions: [
    { id: "articulated", label: "Чёткое" },
    { id: "natural", label: "Мягкое" },
  ],
  manualTempo: runtimeManifest.manualTempo,
};
const otherEntries = catalogSource.packages.filter(
  (entry) => entry.id !== PACKAGE_ID && entry.id !== "r4d-music-mountain-king-rev1",
);
const catalog = validatePackageCatalog({ catalogVersion: 2, packages: [catalogEntry, ...otherEntries] });
const catalogText = `${JSON.stringify(catalog, null, 2)}\n`;

if (checkOnly) {
  await verifyIntegratedOutput(manifestText, catalog);
} else {
  await fs.rm(outputRoot, { recursive: true, force: true });
  await fs.mkdir(outputRoot, { recursive: true });
  for (const item of runtimeSourceFiles) {
    const source = path.join(SOURCE_ROOT, item.path);
    const destination = path.join(outputRoot, item.path);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(source, destination);
    if ((await digestFile(destination)) !== item.sha256) throw new Error(`copied hash mismatch: ${item.path}`);
  }
  await fs.writeFile(path.join(outputRoot, "manifest.json"), manifestText, "utf8");
  await fs.writeFile(catalogPath, catalogText, "utf8");
}

console.log(
  JSON.stringify(
    {
      status: "PASS",
      mode: checkOnly ? "check" : "integrate",
      packageId: PACKAGE_ID,
      sourceManifestSha256: SOURCE_MANIFEST_SHA256,
      generatedManifestSha256: manifestSha256,
      runtimeFiles: runtimeSourceFiles.length,
      runtimeAudioFiles: runtimeSourceFiles.filter((item) => item.path.startsWith("assets/")).length,
      actions: actions.actions.length,
      notes: actions.actions.flatMap((action) => action.notes).length,
      holds: actions.actions.filter((action) => action.type === "hold").map((action) => action.id),
      manualTempo: runtimeManifest.manualTempo,
    },
    null,
    2,
  ),
);

function isRuntimeAllowed(relativePath) {
  const normalized = normalize(relativePath);
  return (normalized.startsWith("assets/") && normalized.endsWith(".mp3")) || DATA_ALLOWLIST.has(normalized);
}

function dataReference(relativePath) {
  const item = fileByPath.get(normalize(relativePath));
  if (!item) throw new Error(`runtime data is not source-authorized: ${relativePath}`);
  return { url: `./${relativePath}`, sha256: item.sha256 };
}

async function verifySourceItem(item) {
  const relativePath = normalize(item.path);
  if (relativePath.startsWith("../") || path.isAbsolute(relativePath)) throw new Error(`unsafe source path ${item.path}`);
  const filename = path.join(SOURCE_ROOT, item.path);
  const stat = await fs.stat(filename).catch(() => null);
  if (!stat?.isFile()) throw new Error(`source manifest file missing: ${item.path}`);
  if (stat.size !== item.bytes) throw new Error(`source size mismatch: ${item.path}`);
  if ((await digestFile(filename)) !== item.sha256) throw new Error(`source hash mismatch: ${item.path}`);
}

async function verifyIntegratedOutput(expectedManifestText, expectedCatalog) {
  const expectedPaths = new Set([...runtimeSourceFiles.map((item) => normalize(item.path)), "manifest.json"]);
  const actualPaths = new Set((await listFiles(outputRoot)).map((item) => normalize(path.relative(outputRoot, item))));
  if (JSON.stringify([...actualPaths].sort()) !== JSON.stringify([...expectedPaths].sort())) {
    throw new Error("integrated rev2 package contains missing or unexpected files");
  }
  for (const item of runtimeSourceFiles) {
    if ((await digestFile(path.join(outputRoot, item.path))) !== item.sha256) {
      throw new Error(`integrated hash mismatch: ${item.path}`);
    }
  }
  if ((await fs.readFile(path.join(outputRoot, "manifest.json"), "utf8")) !== expectedManifestText) {
    throw new Error("integrated runtime manifest is stale");
  }
  const actualCatalog = validatePackageCatalog(JSON.parse(await fs.readFile(catalogPath, "utf8")));
  const expectedEntry = expectedCatalog.packages.find((entry) => entry.id === PACKAGE_ID);
  const actualEntry = actualCatalog.packages.find((entry) => entry.id === PACKAGE_ID);
  if (JSON.stringify(actualEntry) !== JSON.stringify(expectedEntry)) throw new Error("catalog rev2 entry is stale");
}

async function readSourceJson(relativePath) {
  return JSON.parse(await fs.readFile(path.join(SOURCE_ROOT, relativePath), "utf8"));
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

async function digestFile(filename) {
  return sha256(await fs.readFile(filename));
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function normalize(value) {
  return value.replaceAll("\\", "/").toLowerCase();
}
