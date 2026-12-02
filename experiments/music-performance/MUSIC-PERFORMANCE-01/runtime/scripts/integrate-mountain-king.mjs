import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validateMusicPackage, validatePackageCatalog } from "../src/core/music-package.js";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "../../../../..");
const sourceDirectory = path.join(
  repositoryRoot,
  "experiments/music-performance/MUSIC-PERFORMANCE-01/music/mountain-king-v1",
);
const runtimeDirectory = path.resolve(scriptDirectory, "..");
const outputDirectory = path.join(runtimeDirectory, "assets/audio/mountain-king-v1");
const catalogPath = path.join(runtimeDirectory, "package-catalog.json");

const sourceManifestPath = path.join(sourceDirectory, "manifest.json");
const sourceManifestBytes = await fs.readFile(sourceManifestPath);
const sourceManifest = JSON.parse(sourceManifestBytes.toString("utf8"));
const soloEvents = await readJson(path.join(sourceDirectory, "solo-events.json"));
const accompanimentEvents = await readJson(path.join(sourceDirectory, "accompaniment-events.json"));
const instrument = await readJson(path.join(sourceDirectory, "instrument.json"));

if (sourceManifest.schema !== "r4d.music-performance.music-manifest.v1") {
  throw new Error(`unexpected source manifest schema: ${sourceManifest.schema}`);
}
if (soloEvents.arrangement.automaticPlaybackAllowedInRuntime !== false) {
  throw new Error("solo events must forbid automatic runtime playback");
}
if (accompanimentEvents.arrangement.containsSoloMelody !== false) {
  throw new Error("accompaniment handoff must exclude the solo melody");
}

for (const item of sourceManifest.files) await verifyManifestItem(item);

const runtimeAudio = sourceManifest.files.filter((item) => item.role === "runtime-audio");
if (runtimeAudio.length === 0 || runtimeAudio.some((item) => path.extname(item.localPath).toLowerCase() !== ".mp3")) {
  throw new Error("runtime-audio handoff must contain only web-ready MP3 files");
}

const accompanimentItem = runtimeAudio.find(
  (item) => path.basename(item.localPath) === "mountain-king-accompaniment-v1.mp3",
);
if (!accompanimentItem) throw new Error("runtime accompaniment is absent from handoff manifest");
const externalPackageRoot = path.dirname(path.dirname(accompanimentItem.localPath));

await fs.mkdir(outputDirectory, { recursive: true });
const copiedFiles = [];
for (const item of runtimeAudio) {
  const relativePath = path.relative(externalPackageRoot, item.localPath);
  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    throw new Error(`runtime asset escapes package root: ${item.localPath}`);
  }
  const destination = path.join(outputDirectory, relativePath);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.copyFile(item.localPath, destination);
  const copiedHash = await digestFile(destination);
  if (copiedHash !== item.sha256) throw new Error(`copied asset hash mismatch: ${destination}`);
  copiedFiles.push(relativePath.replaceAll("\\", "/"));
}

const fileByNormalizedPath = new Map(
  runtimeAudio.map((item) => [path.normalize(item.localPath).toLowerCase(), item]),
);
const samples = [];
for (const kind of ["short", "hold"]) {
  const zones = [...instrument.zones[kind]].sort((left, right) => left.rootMidi - right.rootMidi);
  for (let index = 0; index < zones.length; index += 1) {
    const zone = zones[index];
    const absoluteSource = path.join(externalPackageRoot, zone.pathFromPackageRoot);
    const manifestItem = fileByNormalizedPath.get(path.normalize(absoluteSource).toLowerCase());
    if (!manifestItem) throw new Error(`sample is not allowed by source manifest: ${absoluteSource}`);
    const previousRoot = zones[index - 1]?.rootMidi;
    const nextRoot = zones[index + 1]?.rootMidi;
    samples.push({
      id: `${kind}-midi-${zone.rootMidi}`,
      kind,
      url: `./${encodeRelativeUrl(zone.pathFromPackageRoot)}`,
      sha256: manifestItem.sha256,
      rootMidi: zone.rootMidi,
      minMidi: previousRoot === undefined ? 0 : Math.floor((previousRoot + zone.rootMidi) / 2) + 1,
      maxMidi: nextRoot === undefined ? 127 : Math.floor((zone.rootMidi + nextRoot) / 2),
      gain: 1,
      releaseSeconds: instrument.playback[kind].releaseSeconds,
    });
  }
}

const tempoBpm = soloEvents.arrangement.tempoBpm;
const durationBeats = round(sourceManifest.renderDurationSeconds * (tempoBpm / 60), 6);
const runtimeManifest = validateMusicPackage({
  contractVersion: 1,
  id: sourceManifest.packageId,
  title: "В пещере горного короля",
  tempoBpm,
  durationBeats,
  accompaniment: {
    url: `./${encodeRelativeUrl(path.relative(externalPackageRoot, accompanimentItem.localPath))}`,
    sha256: accompanimentItem.sha256,
    containsSolo: false,
    gain: 0.9,
  },
  solo: {
    instrumentId: instrument.name,
    releaseSeconds: instrument.playback.hold.releaseSeconds,
    samples,
  },
  events: soloEvents.events.map((event) => ({
    id: event.id,
    beat: event.expectedAttackBeat,
    durationBeats: event.durationBeats,
    midi: event.midi,
    kind: event.articulation,
  })),
});

const runtimeManifestText = `${JSON.stringify(runtimeManifest, null, 2)}\n`;
const runtimeManifestPath = path.join(outputDirectory, "manifest.json");
await fs.writeFile(runtimeManifestPath, runtimeManifestText, "utf8");
const runtimeManifestHash = sha256(Buffer.from(runtimeManifestText, "utf8"));

const currentCatalog = validatePackageCatalog(await readJson(catalogPath));
const packages = currentCatalog.packages
  .filter((entry) => entry.id !== runtimeManifest.id)
  .concat({
    id: runtimeManifest.id,
    title: runtimeManifest.title,
    manifest: `./assets/audio/${runtimeManifest.id}/manifest.json`,
    manifestSha256: runtimeManifestHash,
  })
  .sort((left, right) => left.id.localeCompare(right.id));
const catalog = validatePackageCatalog({ catalogVersion: 1, packages });
await fs.writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");

console.log(
  JSON.stringify(
    {
      status: "PASS",
      sourceManifestSha256: sha256(sourceManifestBytes),
      sourceManifestFilesVerified: sourceManifest.files.length,
      runtimeAudioFilesCopied: copiedFiles.length,
      runtimeManifestSha256: runtimeManifestHash,
      soloEvents: runtimeManifest.events.length,
      outputDirectory,
    },
    null,
    2,
  ),
);

async function verifyManifestItem(item) {
  const stat = await fs.stat(item.localPath);
  if (!stat.isFile()) throw new Error(`manifest path is not a file: ${item.localPath}`);
  if (stat.size !== item.bytes) throw new Error(`manifest size mismatch: ${item.localPath}`);
  const actualHash = await digestFile(item.localPath);
  if (actualHash !== item.sha256) throw new Error(`manifest hash mismatch: ${item.localPath}`);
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

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
