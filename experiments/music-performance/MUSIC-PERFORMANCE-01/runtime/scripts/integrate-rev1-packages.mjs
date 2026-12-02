import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validateMusicPackage, validatePackageCatalog } from "../src/core/music-package.js";

const EXPECTED_PACKAGE_IDS = Object.freeze([
  "r4d-music-mountain-king-rev1",
  "r4d-music-rondo-alla-turca-rev1",
  "r4d-music-wellerman-rev1",
]);
const TITLES = Object.freeze({
  "r4d-music-mountain-king-rev1": "В пещере горного короля",
  "r4d-music-rondo-alla-turca-rev1": "Rondo alla turca",
  "r4d-music-wellerman-rev1": "Wellerman",
});
const RELEASE_LABELS = Object.freeze({ articulated: "Чёткое", natural: "Мягкое" });

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "../../../../..");
const sourceRoot = path.join(
  repositoryRoot,
  "experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev1-packages",
);
const runtimeDirectory = path.resolve(scriptDirectory, "..");
const outputRoot = path.join(runtimeDirectory, "assets/audio");
const catalogPath = path.join(runtimeDirectory, "package-catalog.json");

assertInsideRuntime(outputRoot);
const handoffCatalog = await readJson(path.join(sourceRoot, "catalog.json"));
if (JSON.stringify(handoffCatalog.packageIds) !== JSON.stringify(EXPECTED_PACKAGE_IDS)) {
  throw new Error(`handoff must contain exactly ${EXPECTED_PACKAGE_IDS.join(", ")}`);
}

// Validate every manifest path and hash before replacing a single runtime byte.
const plans = [];
for (const packageId of EXPECTED_PACKAGE_IDS) plans.push(await buildPlan(packageId));

await fs.rm(outputRoot, { recursive: true, force: true });
await fs.mkdir(outputRoot, { recursive: true });

const catalogEntries = [];
const results = [];
for (const plan of plans) {
  const outputDirectory = path.join(outputRoot, plan.packageId);
  await fs.mkdir(outputDirectory, { recursive: true });
  for (const item of plan.runtimeAudio) {
    const relativePath = relativeInside(plan.externalPackageRoot, item.localPath);
    const destination = path.join(outputDirectory, relativePath);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(item.localPath, destination);
    if ((await digestFile(destination)) !== item.sha256) throw new Error(`copied asset hash mismatch: ${destination}`);
  }

  const manifestText = `${JSON.stringify(plan.runtimeManifest, null, 2)}\n`;
  const manifestPath = path.join(outputDirectory, "manifest.json");
  await fs.writeFile(manifestPath, manifestText, "utf8");
  const manifestSha256 = sha256(Buffer.from(manifestText, "utf8"));
  catalogEntries.push({
    id: plan.packageId,
    title: plan.runtimeManifest.title,
    manifest: `./assets/audio/${plan.packageId}/manifest.json`,
    manifestSha256,
    defaultTempoId: plan.runtimeManifest.tempoOptions[0].id,
    tempoOptions: plan.runtimeManifest.tempoOptions.map(({ id, label, tempoBpm }) => ({ id, label, tempoBpm })),
    defaultTimbreId: plan.runtimeManifest.timbres[0].id,
    timbreOptions: plan.runtimeManifest.timbres.map(({ id, label }) => ({ id, label })),
    defaultReleaseId: "natural",
    releaseOptions: plan.runtimeManifest.timbres[0].releaseProfiles.map(({ id, label }) => ({ id, label })),
  });

  const actualFiles = await listFiles(outputDirectory);
  if (actualFiles.length !== plan.runtimeAudio.length + 1) {
    throw new Error(`${plan.packageId} output contains unexpected files`);
  }
  results.push({
    packageId: plan.packageId,
    sourceManifestSha256: plan.sourceManifestSha256,
    generatedManifestSha256: manifestSha256,
    runtimeAudioFiles: plan.runtimeAudio.length,
    events: plan.runtimeManifest.events.length,
    tempos: plan.runtimeManifest.tempoOptions.map((option) => option.tempoBpm),
    timbres: plan.runtimeManifest.timbres.map((option) => option.id),
    releases: plan.runtimeManifest.timbres[0].releaseProfiles.map((option) => option.id),
  });
}

const catalog = validatePackageCatalog({ catalogVersion: 2, packages: catalogEntries });
await fs.writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ status: "PASS", catalogEntries: catalog.packages.length, packages: results }, null, 2));

async function buildPlan(packageId) {
  const handoffDirectory = path.join(sourceRoot, packageId);
  const sourceManifestPath = path.join(handoffDirectory, "manifest.json");
  const sourceManifestBytes = await fs.readFile(sourceManifestPath);
  const sourceManifest = JSON.parse(sourceManifestBytes.toString("utf8"));
  if (sourceManifest.schema !== "r4d.music-performance.music-manifest.v2") {
    throw new Error(`${packageId}: unexpected manifest schema ${sourceManifest.schema}`);
  }
  if (sourceManifest.packageId !== packageId) throw new Error(`${packageId}: manifest identity mismatch`);
  for (const item of sourceManifest.files) await verifyManifestItem(item);

  const playback = await readJson(path.join(handoffDirectory, "playback-map.json"));
  const instruments = await readJson(path.join(handoffDirectory, "instruments.json"));
  const soloEvents = await readJson(path.join(handoffDirectory, "solo-events.json"));
  if (soloEvents.arrangement.automaticPlaybackAllowedInRuntime !== false) {
    throw new Error(`${packageId}: solo events must prohibit automatic runtime playback`);
  }
  if (playback.qaReferencePolicy !== "Files under qa-reference-only are prohibited in runtime.") {
    throw new Error(`${packageId}: unexpected QA reference policy`);
  }

  const runtimeAudio = sourceManifest.files.filter(
    (item) =>
      (item.role === "runtime-accompaniment-audio" || item.role === "runtime-solo-sample") &&
      path.extname(item.localPath).toLowerCase() === ".mp3",
  );
  if (runtimeAudio.some((item) => item.localPath.toLowerCase().includes("qa-reference-only"))) {
    throw new Error(`${packageId}: QA reference leaked into runtime plan`);
  }
  const externalPackageRoot = findPackageRoot(runtimeAudio[0]?.localPath, packageId);
  const fileByRelativePath = new Map(
    runtimeAudio.map((item) => [normalizeRelative(relativeInside(externalPackageRoot, item.localPath)), item]),
  );

  const tempoOptions = playback.tempoVariants.map((variant, index) => {
    const item = requireRuntimeItem(fileByRelativePath, variant.accompanimentMp3);
    return {
      id: `tempo-${variant.bpm}`,
      label: `${index === 0 ? "Основной" : "Быстрее"} · ${variant.bpm} BPM`,
      tempoBpm: variant.bpm,
      accompaniment: {
        url: `./${encodeRelativeUrl(variant.accompanimentMp3)}`,
        sha256: item.sha256,
        containsSolo: false,
        gain: 1,
      },
    };
  });

  const timbres = instruments.timbres.map((timbre) => ({
    id: timbre.id,
    label: timbre.name,
    instrumentId: timbre.id,
    samples: [
      ...buildSampleZones(timbre, "short", fileByRelativePath),
      ...buildSampleZones(timbre, "hold", fileByRelativePath),
    ],
    releaseProfiles: Object.entries(timbre.releaseProfiles).map(([id, profile]) => ({
      id,
      label: RELEASE_LABELS[id] ?? id,
      gainRampSeconds: profile.gainRampSeconds,
      releaseSampleGain: profile.releaseSampleGain ?? 0,
      samples: profile.releaseSampleRole
        ? buildReleaseZones(timbre, profile.releaseSampleRole, fileByRelativePath)
        : [],
    })),
  }));

  const runtimeManifest = validateMusicPackage({
    contractVersion: 2,
    id: packageId,
    title: TITLES[packageId],
    durationBeats: soloEvents.musicalBeats,
    tempoOptions,
    timbres,
    events: soloEvents.events.map((event) => ({
      id: event.id,
      beat: event.expectedAttackBeat,
      durationBeats: event.durationBeats,
      midi: event.performanceMidi,
      kind: event.articulation,
      gain: event.velocity,
    })),
  });

  return {
    packageId,
    sourceManifestSha256: sha256(sourceManifestBytes),
    runtimeAudio,
    externalPackageRoot,
    runtimeManifest,
  };
}

function buildSampleZones(timbre, kind, fileByRelativePath) {
  return withMidiRanges(timbre.zones[kind]).map((zone) => {
    const item = requireRuntimeItem(fileByRelativePath, zone.pathFromPackageRoot);
    return {
      id: `${timbre.id}-${kind}-${zone.rootMidi}`,
      kind,
      url: `./${encodeRelativeUrl(zone.pathFromPackageRoot)}`,
      sha256: item.sha256,
      rootMidi: zone.rootMidi,
      minMidi: zone.minMidi,
      maxMidi: zone.maxMidi,
      gain: timbre.recommendedSoloGain,
      releaseSeconds: timbre.releaseProfiles.natural.gainRampSeconds,
    };
  });
}

function buildReleaseZones(timbre, role, fileByRelativePath) {
  return withMidiRanges(timbre.zones[role]).map((zone) => {
    const item = requireRuntimeItem(fileByRelativePath, zone.pathFromPackageRoot);
    return {
      id: `${timbre.id}-${role}-${zone.rootMidi}`,
      url: `./${encodeRelativeUrl(zone.pathFromPackageRoot)}`,
      sha256: item.sha256,
      rootMidi: zone.rootMidi,
      minMidi: zone.minMidi,
      maxMidi: zone.maxMidi,
      gain: 1,
    };
  });
}

function withMidiRanges(zones) {
  const sorted = [...zones].sort((left, right) => left.rootMidi - right.rootMidi);
  return sorted.map((zone, index) => ({
    ...zone,
    minMidi: index === 0 ? 0 : Math.floor((sorted[index - 1].rootMidi + zone.rootMidi) / 2) + 1,
    maxMidi: index === sorted.length - 1 ? 127 : Math.floor((zone.rootMidi + sorted[index + 1].rootMidi) / 2),
  }));
}

async function verifyManifestItem(item) {
  const stat = await fs.stat(item.localPath).catch(() => null);
  if (!stat?.isFile()) throw new Error(`manifest path is not a file: ${item.localPath}`);
  if (stat.size !== item.bytes) throw new Error(`manifest size mismatch: ${item.localPath}`);
  if ((await digestFile(item.localPath)) !== item.sha256) throw new Error(`manifest hash mismatch: ${item.localPath}`);
}

function requireRuntimeItem(fileByRelativePath, relativePath) {
  const item = fileByRelativePath.get(normalizeRelative(relativePath));
  if (!item) throw new Error(`runtime file is not authorized by handoff manifest: ${relativePath}`);
  return item;
}

function findPackageRoot(filePath, packageId) {
  let current = path.dirname(filePath);
  while (path.basename(current).toLowerCase() !== packageId.toLowerCase()) {
    const parent = path.dirname(current);
    if (parent === current) throw new Error(`cannot locate external root for ${packageId}`);
    current = parent;
  }
  return current;
}

function relativeInside(root, target) {
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`path escapes package root: ${target}`);
  }
  return relative.replaceAll("\\", "/");
}

function assertInsideRuntime(target) {
  const relative = path.relative(runtimeDirectory, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`unsafe runtime output path: ${target}`);
  }
}

async function listFiles(root) {
  const output = [];
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    const entryPath = path.join(root, entry.name);
    if (entry.isDirectory()) output.push(...(await listFiles(entryPath)));
    else if (entry.isFile()) output.push(entryPath);
  }
  return output;
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function digestFile(filePath) {
  return sha256(await fs.readFile(filePath));
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function encodeRelativeUrl(relativePath) {
  return relativePath.replaceAll("\\", "/").split("/").map(encodeURIComponent).join("/");
}

function normalizeRelative(relativePath) {
  return relativePath.replaceAll("\\", "/").toLowerCase();
}
