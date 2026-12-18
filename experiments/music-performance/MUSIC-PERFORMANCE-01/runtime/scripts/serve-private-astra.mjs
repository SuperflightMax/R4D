import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildPrivateAstraFullCatalogEntry,
  buildPrivateAstraFullManifest,
  PRIVATE_ASTRA_AGGREGATE_SHA256,
  PRIVATE_ASTRA_COLLECTION_ID,
  PRIVATE_ASTRA_FULL_MUSIC_COMMIT,
  PRIVATE_ASTRA_VALIDATION_SHA256,
} from "../src/core/private-astra-overlay.js";
import { createConfigurablePerformancePlan } from "../src/core/configurable-layout.js";
import { defaultPackageSettings } from "../src/core/settings-store.js";

const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultCollectionRoot = "K:\\Agents\\R4D\\Music-Performance-01\\music\\rev5\\astra\\full-six-v001";

export function preparePrivateAstraCollection({
  collectionRoot = process.env.R4D_ASTRA_REV5_FULL_ROOT || defaultCollectionRoot,
} = {}) {
  const aggregatePath = path.join(collectionRoot, "full-six-manifest.json");
  const validationPath = path.join(collectionRoot, "validation.json");
  verifyFile(aggregatePath, PRIVATE_ASTRA_AGGREGATE_SHA256);
  verifyFile(validationPath, PRIVATE_ASTRA_VALIDATION_SHA256);
  const aggregate = JSON.parse(fs.readFileSync(aggregatePath, "utf8"));
  const validation = JSON.parse(fs.readFileSync(validationPath, "utf8"));
  assert(aggregate.collectionId === PRIVATE_ASTRA_COLLECTION_ID && aggregate.packageCount === 6, "private Astra aggregate identity changed");
  assert(validation.packageCount === 6 && validation.allHashesMatch === true && validation.allAudioDecodes === true, "private Astra validation is not complete");
  assert(validation.publicationRights === "BLOCKED_PENDING_WRITTEN_PERMISSION", "private Astra rights status changed");

  const privateRoutes = new Map();
  const manifestRoutes = new Map();
  const catalogEntries = [];
  const summaries = [];
  let audioFileCount = 0;
  let audioBytes = 0;
  for (const descriptor of aggregate.packages) {
    const packagePath = descriptor.packagePath;
    verifyInside(collectionRoot, packagePath);
    verifyFile(packagePath, descriptor.packageSha256);
    const packageData = JSON.parse(fs.readFileSync(packagePath, "utf8"));
    assert(packageData.packageId === descriptor.packageId, "private Astra package descriptor mismatch");
    const manifest = buildPrivateAstraFullManifest({
      packageData,
      packageManifestSha256: descriptor.packageSha256,
    });
    const manifestBytes = jsonBytes(manifest);
    const manifestSha256 = sha256(manifestBytes);
    const catalogEntry = buildPrivateAstraFullCatalogEntry(manifestSha256, manifest);
    catalogEntries.push(catalogEntry);
    manifestRoutes.set(`/__private-astra__/manifests/${manifest.packageId}.json`, manifestBytes);

    const packageRoot = path.dirname(packagePath);
    const sourceById = new Map([
      ["reference", packageData.browserDelivery.outputs.fullReference],
      ["player-role-reference", packageData.browserDelivery.outputs.playerRole],
      ["backing", packageData.browserDelivery.outputs.backing],
      ...packageData.tapRelativeGroups.groups.map((group) => [`motif:${group.id}`, group.audio]),
    ]);
    for (const file of manifest.runtimeFiles) {
      const source = sourceById.get(file.id);
      assert(source, `private Astra source path is missing for ${manifest.packageId}/${file.id}`);
      const sourcePath = path.join(packageRoot, source.relativePath);
      verifyInside(packageRoot, sourcePath);
      verifyFile(sourcePath, file.sha256, file.bytes);
      privateRoutes.set(`/__private-astra__/${file.path}`, sourcePath);
      audioFileCount += 1;
      audioBytes += file.bytes;
    }
    const runtimeManifest = Object.freeze({
      ...manifest,
      id: manifest.packageId,
      authoredActions: manifest.actions,
      runtimeMode: "astra-private-full",
    });
    const layout = createConfigurablePerformancePlan(
      runtimeManifest,
      defaultPackageSettings(catalogEntry),
      { leadBeats: 6 },
    );
    const layoutAssets = layout.plan.actions.flatMap((action) => action.notes.map((note) => note.assetId));
    assert(layout.plan.sourceNoteCount === manifest.actions.length, `full Astra layout source count changed for ${manifest.packageId}`);
    assert(layoutAssets.length === manifest.actions.length && new Set(layoutAssets).size === manifest.actions.length, `full Astra layout lost or duplicated a phrase for ${manifest.packageId}`);
    summaries.push(Object.freeze({
      runtimePackageId: manifest.packageId,
      sourcePackageId: manifest.handoff.sourcePackageId,
      packageManifestSha256: descriptor.packageSha256,
      generatedManifestSha256: manifestSha256,
      durationSeconds: manifest.handoff.durationSeconds,
      tempoPoints: manifest.tempoMap.segments.length,
      phrases: manifest.actions.length,
      holds: manifest.actions.filter((action) => action.type === "hold").length,
      roleEvents: manifest.handoff.roleEventCount,
      anchors: manifest.handoff.anchors,
      runtimeAudioFiles: manifest.runtimeFiles.length,
      layoutActions: layout.plan.actions.length,
      layoutIdentity: layout.identity,
      layoutFacts: layout.facts,
    }));
  }
  assert(catalogEntries.length === 6 && privateRoutes.size === 534, "private Astra collection allowlist is incomplete");
  assert(audioFileCount === 534 && audioBytes === 561756036, "private Astra audio totals changed");
  const catalogBytes = jsonBytes({ catalogVersion: 2, packages: catalogEntries });
  return Object.freeze({
    collectionRoot,
    aggregatePath,
    validationPath,
    catalogBytes,
    manifestRoutes,
    privateRoutes,
    summaries: Object.freeze(summaries),
    audioFileCount,
    audioBytes,
  });
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const overlay = preparePrivateAstraCollection({ collectionRoot: args.collectionRoot });
  const summary = {
    status: "PASS",
    mode: args.check ? "check" : "serve",
    runtimeRoot,
    collectionRoot: overlay.collectionRoot,
    collectionId: PRIVATE_ASTRA_COLLECTION_ID,
    musicCommit: PRIVATE_ASTRA_FULL_MUSIC_COMMIT,
    aggregateManifestSha256: PRIVATE_ASTRA_AGGREGATE_SHA256,
    validationSha256: PRIVATE_ASTRA_VALIDATION_SHA256,
    packageCount: overlay.summaries.length,
    audioFiles: overlay.audioFileCount,
    audioBytes: overlay.audioBytes,
    publicAudioCopied: false,
    packages: overlay.summaries,
  };
  if (args.check) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    return;
  }
  const server = http.createServer((request, response) => serve(request, response, overlay));
  server.listen(args.port, "127.0.0.1", () => {
    process.stdout.write(`${JSON.stringify({ ...summary, url: `http://127.0.0.1:${args.port}/?privateAstraOverlay=1` }, null, 2)}\n`);
  });
}

function serve(request, response, overlay) {
  try {
    const url = new URL(request.url, "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    if (pathname === "/__private-astra__/catalog.json") return sendBytes(response, overlay.catalogBytes, "application/json; charset=utf-8");
    const manifest = overlay.manifestRoutes.get(pathname);
    if (manifest) return sendBytes(response, manifest, "application/json; charset=utf-8");
    const privateFile = overlay.privateRoutes.get(pathname);
    if (privateFile) return sendFile(response, privateFile, "audio/wav");

    const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const filename = path.resolve(runtimeRoot, relative);
    if (!inside(runtimeRoot, filename) || !fs.existsSync(filename) || !fs.statSync(filename).isFile()) {
      response.writeHead(404).end("Not found");
      return;
    }
    sendFile(response, filename, mime(filename));
  } catch (error) {
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" }).end(error.message);
  }
}

function sendFile(response, filename, contentType) {
  response.writeHead(200, { "Content-Type": contentType, "Content-Length": fs.statSync(filename).size });
  fs.createReadStream(filename).pipe(response);
}

function sendBytes(response, bytes, contentType) {
  response.writeHead(200, { "Content-Type": contentType, "Content-Length": bytes.byteLength });
  response.end(bytes);
}

function verifyFile(filename, expectedSha256, expectedBytes = undefined) {
  if (!fs.existsSync(filename)) throw new Error(`private handoff file is missing: ${filename}`);
  const stat = fs.statSync(filename);
  if (expectedBytes !== undefined && stat.size !== expectedBytes) throw new Error(`private handoff size mismatch: ${filename}`);
  if (sha256(fs.readFileSync(filename)) !== expectedSha256) throw new Error(`private handoff SHA-256 mismatch: ${filename}`);
}

function verifyInside(root, filename) {
  const relative = path.relative(path.resolve(root), path.resolve(filename));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error(`private path escapes its allowlist root: ${filename}`);
}

function jsonBytes(value) { return Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8"); }
function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }

function parseArgs(args) {
  const result = { check: false, port: 4175, collectionRoot: undefined };
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--check") result.check = true;
    else if (args[index] === "--port") result.port = Number(args[++index]);
    else if (args[index] === "--collection-root") result.collectionRoot = args[++index];
    else throw new Error(`unknown argument ${args[index]}`);
  }
  if (!Number.isInteger(result.port) || result.port < 1024 || result.port > 65535) throw new Error("port must be 1024..65535");
  return result;
}

function inside(root, filename) {
  const relative = path.relative(root, filename);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function mime(filename) {
  const extension = path.extname(filename).toLowerCase();
  return ({
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".mp3": "audio/mpeg",
  })[extension] ?? "application/octet-stream";
}

function assert(condition, message) { if (!condition) throw new Error(message); }

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
