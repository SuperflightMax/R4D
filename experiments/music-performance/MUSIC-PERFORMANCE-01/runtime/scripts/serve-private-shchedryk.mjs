import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildPrivateShchedrykCatalogEntry,
  buildPrivateShchedrykManifest,
  PRIVATE_SHCHEDRYK_RISK_GATE_SHA256,
  PRIVATE_SHCHEDRYK_SCORE_SHA256,
} from "../src/core/private-astra-overlay.js";

const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultAstraRoot = "K:\\Agents\\R4D\\Music-Performance-01\\music\\rev5\\astra";

export function preparePrivateOverlay({
  astraRoot = process.env.R4D_ASTRA_REV5_ROOT || defaultAstraRoot,
} = {}) {
  const riskRoot = path.join(astraRoot, "risk-gate", "shchedryk-industrial-v001");
  const riskGatePath = path.join(riskRoot, "risk-gate.json");
  const scorePath = path.join(astraRoot, "source-locks", "guitar", "Project", "heavy", "built", "panzer.json");
  verifyFile(riskGatePath, PRIVATE_SHCHEDRYK_RISK_GATE_SHA256);
  verifyFile(scorePath, PRIVATE_SHCHEDRYK_SCORE_SHA256);
  const riskGate = JSON.parse(fs.readFileSync(riskGatePath, "utf8"));
  const score = JSON.parse(fs.readFileSync(scorePath, "utf8"));
  const manifest = buildPrivateShchedrykManifest({ riskGate, score });
  const manifestBytes = jsonBytes(manifest);
  const manifestSha256 = sha256(manifestBytes);
  const catalogEntry = buildPrivateShchedrykCatalogEntry(manifestSha256, manifest);
  const catalogBytes = jsonBytes({ catalogVersion: 2, packages: [catalogEntry] });

  const sourceById = new Map([
    ["reference", riskGate.outputs.fullReference.path],
    ["player-role-reference", riskGate.outputs.playerRole.path],
    ["backing", riskGate.outputs.backing.path],
    ...riskGate.motifGroups.map((motif) => [`motif:${motif.id}`, motif.audio.path]),
  ]);
  const privateRoutes = new Map();
  for (const file of manifest.runtimeFiles) {
    const sourcePath = sourceById.get(file.id);
    if (!sourcePath) throw new Error(`private source path is missing for ${file.id}`);
    verifyFile(sourcePath, file.sha256, file.bytes);
    privateRoutes.set(`/__private-astra__/${file.path}`, sourcePath);
  }

  return Object.freeze({
    astraRoot,
    riskRoot,
    riskGatePath,
    scorePath,
    manifest,
    manifestBytes,
    manifestSha256,
    catalogBytes,
    privateRoutes,
  });
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const overlay = preparePrivateOverlay({ astraRoot: args.astraRoot });
  const summary = {
    status: "PASS",
    mode: args.check ? "check" : "serve",
    runtimeRoot,
    astraRoot: overlay.astraRoot,
    packageId: overlay.manifest.packageId,
    sourcePackageId: overlay.manifest.handoff.sourcePackageId,
    musicCommit: overlay.manifest.handoff.musicCommit,
    riskGateSha256: PRIVATE_SHCHEDRYK_RISK_GATE_SHA256,
    scoreSha256: PRIVATE_SHCHEDRYK_SCORE_SHA256,
    generatedManifestSha256: overlay.manifestSha256,
    actions: overlay.manifest.actions.length,
    holds: overlay.manifest.actions.filter((action) => action.type === "hold").map((action) => action.id),
    audioFiles: overlay.manifest.runtimeFiles.filter((file) => file.kind === "audio").length,
    publicAudioCopied: false,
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
    if (pathname === "/__private-astra__/manifest.json") return sendBytes(response, overlay.manifestBytes, "application/json; charset=utf-8");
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
  const actual = sha256(fs.readFileSync(filename));
  if (actual !== expectedSha256) throw new Error(`private handoff SHA-256 mismatch: ${filename}`);
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function parseArgs(args) {
  const result = { check: false, port: 4175, astraRoot: undefined };
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--check") result.check = true;
    else if (args[index] === "--port") result.port = Number(args[++index]);
    else if (args[index] === "--astra-root") result.astraRoot = args[++index];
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

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
