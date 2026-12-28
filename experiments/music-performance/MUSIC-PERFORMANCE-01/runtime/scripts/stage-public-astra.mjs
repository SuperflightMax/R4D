#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validatePackageCatalog } from "../src/core/music-package.js";
import { mergeAstraCatalogs, PUBLIC_ASTRA_CATALOG_META } from "../src/core/astra-catalog-delivery.js";
import {
  buildPublicAstraCatalogEntry,
  buildPublicAstraRuntimeManifest,
  PUBLIC_ASTRA_COLLECTION_ID,
  PUBLIC_ASTRA_RIGHTS_SCOPE,
} from "../src/core/public-astra-package.js";
import { REV5_ASTRA_PACKAGE_IDS } from "../src/core/rev5-levels.js";

const SHA256 = /^[a-f0-9]{64}$/;
const FORBIDDEN_SUFFIXES = new Set([".wav", ".flac", ".ogg", ".zip", ".sf2", ".mid", ".midi"]);
const FORBIDDEN_PARTS = new Set(["source", "sources", "private", "bank", "banks", "stems", "qa-reference"]);
const FORBIDDEN_TEXT = ["localhost", "127.0.0.1", "file://", "k:\\", "e:\\", "packagepath", ".wav", ".flac", ".zip", ".sf2"];
const FORBIDDEN_RUNTIME_TEXT = [
  "localhost",
  "127.0.0.1",
  "file://",
  "k:\\",
  "e:\\",
  "packagepath",
  "/srv/",
  "__private-astra__",
  "privateastraoverlay",
  "private local candidate",
  "private local overlay",
  "private risk slice",
  "rolled_back_v003_root",
  "independent_qa_commit",
  "independent_qa_verdict",
  "android_nostore_candidate",
  "unchanged v002 control",
];
const PUBLIC_RUNTIME_REPLACEMENTS = Object.freeze([
  Object.freeze({
    relative: "src/core/astra-catalog-delivery.js",
    from: `export function resolveAstraCatalogDelivery({ search = "", publicCatalogUrl = "" } = {}) {
  const privateRequested = new URLSearchParams(search).get("privateAstraOverlay") === "1";
  if (privateRequested) {
    return Object.freeze({ mode: "private", catalogUrl: "./__private-astra__/catalog.json" });
  }
  if (!publicCatalogUrl) return Object.freeze({ mode: "control", catalogUrl: null });`,
    to: `export function resolveAstraCatalogDelivery({ publicCatalogUrl = "" } = {}) {
  if (!publicCatalogUrl) return Object.freeze({ mode: "control", catalogUrl: null });`,
  }),
  Object.freeze({
    relative: "src/app.js",
    from: `      : ASTRA_CATALOG_DELIVERY.mode === "private"
        ? "PRIVATE LOCAL CANDIDATE · шесть полных уровней Astra с K:. Start проверит SHA и подготовит выбранный пакет."
        : ASTRA_CATALOG_DELIVERY.mode === "public"
          ? "PUBLIC v009 CANDIDATE · шесть уровней Astra и три контрольных произведения. Start проверит SHA и подготовит выбранный пакет."
          : "Первая команда активирует звук, проверит файлы по SHA-256 и подготовит выбранное произведение."`,
    to: `      : ASTRA_CATALOG_DELIVERY.mode === "public"
        ? "PUBLIC v009 CANDIDATE · шесть уровней Astra и три контрольных произведения. Start проверит SHA и подготовит выбранный пакет."
        : "Первая команда активирует звук, проверит файлы по SHA-256 и подготовит выбранное произведение."`,
  }),
  Object.freeze({
    relative: "src/app.js",
    from: `  elements.controlSoundState.textContent = isAstraCatalogEntry(currentEntry)
    ? ASTRA_CATALOG_DELIVERY.mode === "public"
      ? "Astra authored package · public Review derivative · слуховая приёмка не заявлена"
      : "Astra authored package · private local candidate"
    : "контрольный звук v002 · выбор Max сохранён";`,
    to: `  elements.controlSoundState.textContent = isAstraCatalogEntry(currentEntry)
    ? "Astra authored package · public Review derivative · слуховая приёмка не заявлена"
    : "контрольный звук v002 · выбор Max сохранён";`,
  }),
  Object.freeze({
    relative: "src/app.js",
    from: "Private risk slice сохраняет exact authored tempo map; ручное масштабирование откроется только с pitch-preserving Music handoff.",
    to: "Этот authored package сохраняет exact tempo map; ручное масштабирование доступно только при pitch-preserving handoff.",
  }),
  Object.freeze({
    relative: "src/audio/web-audio-engine.js",
    from: `    const delivery = handoff.soundProvenance.privateLocalOverlay ? "private" : "public";
    const completeness = handoff.handoff.kind === "risk-slice" ? "risk" : "full";`,
    to: `    const delivery = "public";
    const completeness = handoff.handoff.kind === "risk-slice" ? "risk" : "full";`,
  }),
  Object.freeze({
    relative: "src/audio/web-audio-engine.js",
    from: `      this.#astraSourceCache.set(handoff.packageId, source);
    }
    const assetPrefix = delivery === "private" ? "./__private-astra__/" : "./";`,
    to: `      this.#astraSourceCache.set(handoff.packageId, source);
    }
    const assetPrefix = "./";`,
  }),
  Object.freeze({
    relative: "src/audio/web-audio-engine.js",
    from: `    const delivery = source.handoff.soundProvenance.privateLocalOverlay ? "private" : "public";
    const assetPrefix = delivery === "private" ? "./__private-astra__/" : "./";`,
    to: `    const delivery = "public";
    const assetPrefix = "./";`,
  }),
  Object.freeze({
    relative: "src/core/astra-package.js",
    from: `      const allowedAudio = file.path.endsWith(".mp3") || (privateLocalOverlay && file.path.endsWith(".wav"));
      assert(allowedAudio, \`\${path} audio must be MP3, or exact WAV inside the private local overlay\`);`,
    to: `      const allowedAudio = file.path.endsWith(".mp3");
      assert(allowedAudio, \`\${path} audio must be MP3 in the public build\`);`,
  }),
]);

export function stagePublicAstra({
  sourceRoot,
  publicRoot,
  expectedAllowlistSha256,
  expectedCatalogSha256,
  expectedValidationSha256,
  expectedNoticesSha256,
} = {}) {
  sourceRoot = resolveDirectory(sourceRoot, "source root");
  publicRoot = resolveDirectory(publicRoot, "public root");
  materializePublicOnlyRuntime(publicRoot);
  for (const value of [expectedAllowlistSha256, expectedCatalogSha256, expectedValidationSha256, expectedNoticesSha256]) {
    assert(SHA256.test(value), "expected derivative identities must be lowercase SHA-256");
  }
  const allowlistPath = path.join(sourceRoot, "PUBLIC-ASSET-ALLOWLIST.json");
  const catalogPath = path.join(sourceRoot, "catalog.json");
  const validationPath = path.join(sourceRoot, "validation.json");
  const noticesPath = path.join(sourceRoot, "NOTICES.json");
  assert(sha256File(allowlistPath) === expectedAllowlistSha256, "public Audio allowlist identity mismatch");
  assert(sha256File(catalogPath) === expectedCatalogSha256, "public Audio catalog identity mismatch");
  assert(sha256File(validationPath) === expectedValidationSha256, "public Audio validation identity mismatch");
  assert(sha256File(noticesPath) === expectedNoticesSha256, "public Audio NOTICES identity mismatch");
  const allowlist = readJson(allowlistPath);
  const audioCatalog = readJson(catalogPath);
  const validation = readJson(validationPath);
  assert(allowlist.schema === "r4d.music-performance.public-audio-allowlist.v009", "unsupported public Audio allowlist schema");
  assert(audioCatalog.schema === "r4d.music-performance.public-audio-collection.v009", "unsupported public Audio catalog schema");
  assert(validation.schema === "r4d.music-performance.public-audio-validation.v009", "unsupported public Audio validation schema");
  for (const value of [allowlist, audioCatalog, validation]) {
    assert(value.collectionId === PUBLIC_ASTRA_COLLECTION_ID, "public Audio collection identity mismatch");
  }
  assert(allowlist.rightsScope === PUBLIC_ASTRA_RIGHTS_SCOPE, "public Audio rights scope mismatch");
  assert(audioCatalog.rightsScope === PUBLIC_ASTRA_RIGHTS_SCOPE, "public Audio catalog rights mismatch");
  assert(audioCatalog.packageCount === 6 && validation.packageCount === 6, "public Audio must contain exactly six packages");
  assert(validation.allAssetsDecode === true, "public Audio validation did not decode every asset");
  assert(validation.normalizationApplied === false && validation.limiterApplied === false, "public Audio processing contract changed");

  const listed = validateAllowlist(sourceRoot, allowlist);
  const actual = inventory(sourceRoot).filter((relative) => relative !== "PUBLIC-ASSET-ALLOWLIST.json");
  assert(JSON.stringify(actual) === JSON.stringify([...listed.keys()].sort()), "public Audio source inventory differs from its exact allowlist");
  scanTextFiles(sourceRoot, ["PUBLIC-ASSET-ALLOWLIST.json", ...actual]);

  const sourcePackageIds = audioCatalog.packages.map((entry) => entry.packageId);
  assert(JSON.stringify(sourcePackageIds) === JSON.stringify(REV5_ASTRA_PACKAGE_IDS), "public Audio packages are not the exact ordered rev5 six");
  const runtimeEntries = [];
  const runtimeManifests = [];
  for (const descriptor of audioCatalog.packages) {
    assert(descriptor.manifest?.mime === "application/json", `${descriptor.packageId} manifest MIME is invalid`);
    const relative = safeRelative(descriptor.manifest.path);
    const sourceManifestPath = path.join(sourceRoot, ...relative.split("/"));
    assert(listed.get(relative)?.sha256 === descriptor.manifest.sha256, `${descriptor.packageId} manifest is not pinned by the allowlist`);
    assert(sha256File(sourceManifestPath) === descriptor.manifest.sha256, `${descriptor.packageId} public manifest hash mismatch`);
    const publicPackage = readJson(sourceManifestPath);
    const runtimeManifest = buildPublicAstraRuntimeManifest(publicPackage, {
      collectionId: audioCatalog.collectionId,
      rightsScope: audioCatalog.rightsScope,
      allowlistSha256: expectedAllowlistSha256,
      catalogSha256: expectedCatalogSha256,
      validationSha256: expectedValidationSha256,
      publicPackageManifestSha256: descriptor.manifest.sha256,
    });
    const runtimeBytes = jsonBytes(runtimeManifest);
    runtimeManifests.push({ packageId: descriptor.packageId, bytes: runtimeBytes });
    runtimeEntries.push(buildPublicAstraCatalogEntry(sha256(runtimeBytes), runtimeManifest));
  }

  for (const [relative, row] of listed) {
    const destination = path.join(publicRoot, ...relative.split("/"));
    assert(!fs.existsSync(destination), `public Audio path would overwrite an existing payload file: ${relative}`);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(sourceRoot, ...relative.split("/")), destination);
    assert(sha256File(destination) === row.sha256, `staged public Audio hash mismatch: ${relative}`);
  }
  const stagedAllowlist = path.join(publicRoot, "PUBLIC-ASSET-ALLOWLIST.json");
  assert(!fs.existsSync(stagedAllowlist), "public Audio allowlist would overwrite an existing payload file");
  fs.copyFileSync(allowlistPath, stagedAllowlist);

  const runtimeManifestDirectory = path.join(publicRoot, "assets", "audio", "astra-rev5", "manifests");
  fs.mkdirSync(runtimeManifestDirectory, { recursive: true });
  for (const item of runtimeManifests) {
    fs.writeFileSync(path.join(runtimeManifestDirectory, `${item.packageId}.json`), item.bytes);
  }
  const runtimeCatalog = validatePackageCatalog({ catalogVersion: 2, packages: runtimeEntries });
  const controlCatalog = validatePackageCatalog(readJson(path.join(publicRoot, "package-catalog.json")));
  mergeAstraCatalogs(controlCatalog, runtimeCatalog);
  const runtimeCatalogRelative = "assets/audio/astra-rev5/catalog.json";
  fs.writeFileSync(path.join(publicRoot, ...runtimeCatalogRelative.split("/")), jsonBytes(runtimeCatalog));
  injectCatalogMeta(path.join(publicRoot, "index.html"), `./${runtimeCatalogRelative}`);

  const stagedFiles = inventory(publicRoot);
  assertPublicTextInventory(publicRoot, stagedFiles);
  for (const relative of stagedFiles) assertPublicPath(relative);
  return Object.freeze({
    collectionId: PUBLIC_ASTRA_COLLECTION_ID,
    allowlistSha256: expectedAllowlistSha256,
    catalogSha256: expectedCatalogSha256,
    validationSha256: expectedValidationSha256,
    noticesSha256: expectedNoticesSha256,
    sourceFileCount: listed.size + 1,
    sourceAudioFileCount: [...listed.keys()].filter((value) => value.endsWith(".mp3")).length,
    runtimeManifestCount: runtimeManifests.length,
    runtimeCatalog: runtimeCatalogRelative,
    defaultPackageId: runtimeCatalog.packages[0].id,
    publicRuntimeTransforms: [...new Set(PUBLIC_RUNTIME_REPLACEMENTS.map((item) => item.relative))].sort(),
  });
}

export function materializePublicOnlyRuntime(publicRoot) {
  publicRoot = resolveDirectory(publicRoot, "public root");
  for (const replacement of PUBLIC_RUNTIME_REPLACEMENTS) {
    const file = path.join(publicRoot, ...replacement.relative.split("/"));
    const before = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
    const occurrences = before.split(replacement.from).length - 1;
    assert(occurrences === 1, `public runtime transform expected one exact match in ${replacement.relative}, got ${occurrences}`);
    fs.writeFileSync(file, before.replace(replacement.from, replacement.to), "utf8");
  }
  assertPublicTextInventory(publicRoot);
}

export function assertPublicTextInventory(publicRoot, relatives = inventory(publicRoot)) {
  scanTextFiles(publicRoot, relatives, FORBIDDEN_RUNTIME_TEXT);
}

function validateAllowlist(root, allowlist) {
  assert(Array.isArray(allowlist.files), "public Audio allowlist files are absent");
  assert(allowlist.fileCountExcludingThisManifest === allowlist.files.length, "public Audio allowlist count mismatch");
  const rows = new Map();
  for (const row of allowlist.files) {
    const relative = safeRelative(row.path);
    assert(!rows.has(relative), `duplicate public Audio path: ${relative}`);
    assert((relative.endsWith(".mp3") && row.mime === "audio/mpeg") || (relative.endsWith(".json") && row.mime === "application/json"), `public Audio MIME mismatch: ${relative}`);
    assert(Number.isInteger(row.bytes) && row.bytes > 0, `public Audio byte count is invalid: ${relative}`);
    assert(SHA256.test(row.sha256), `public Audio SHA-256 is invalid: ${relative}`);
    const file = path.join(root, ...relative.split("/"));
    const stat = fs.lstatSync(file);
    assert(stat.isFile() && !stat.isSymbolicLink(), `public Audio allowlist path is not a regular file: ${relative}`);
    assert(stat.size === row.bytes && sha256File(file) === row.sha256, `public Audio allowlist hash/size mismatch: ${relative}`);
    rows.set(relative, row);
  }
  return rows;
}

function injectCatalogMeta(indexPath, catalogUrl) {
  const marker = `<meta name="${PUBLIC_ASTRA_CATALOG_META}" content="${catalogUrl}">`;
  let html = fs.readFileSync(indexPath, "utf8");
  assert(!html.includes(`name="${PUBLIC_ASTRA_CATALOG_META}"`), "public Astra catalog meta already exists");
  const insertionPoint = html.includes('<meta charset="UTF-8" />')
    ? '<meta charset="UTF-8" />'
    : '<meta charset="UTF-8">';
  assert(html.includes(insertionPoint), "runtime index has no deterministic meta insertion point");
  html = html.replace(insertionPoint, `${insertionPoint}\n    ${marker}`);
  fs.writeFileSync(indexPath, html, "utf8");
}

function scanTextFiles(root, relatives, patterns = FORBIDDEN_TEXT) {
  for (const relative of relatives) {
    if (!relative.endsWith(".json") && !relative.endsWith(".html") && !relative.endsWith(".js") && !relative.endsWith(".css") && !relative.endsWith(".md")) continue;
    const text = fs.readFileSync(path.join(root, ...relative.split("/")), "utf8").toLowerCase();
    const hit = patterns.find((pattern) => text.includes(pattern));
    assert(!hit, `forbidden public text '${hit}' in ${relative}`);
  }
}

function inventory(root) {
  const rows = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      assert(!entry.isSymbolicLink(), `public payload contains a symlink: ${file}`);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) rows.push(path.relative(root, file).split(path.sep).join("/"));
    }
  };
  walk(root);
  return rows.sort();
}

function assertPublicPath(relative) {
  const normalized = safeRelative(relative);
  const parts = normalized.toLowerCase().split("/");
  assert(!parts.some((part) => FORBIDDEN_PARTS.has(part)), `forbidden public path component: ${relative}`);
  assert(!FORBIDDEN_SUFFIXES.has(path.posix.extname(normalized).toLowerCase()), `forbidden public file extension: ${relative}`);
}

function safeRelative(value) {
  assert(typeof value === "string" && value && !value.includes("\\"), "public path must use URL slashes");
  assert(!value.startsWith("/") && !value.split("/").includes("..") && !/^[a-z][a-z0-9+.-]*:/i.test(value), `public path escapes its root: ${value}`);
  assertPublicPathShallow(value);
  return value;
}

function assertPublicPathShallow(value) {
  const parts = value.toLowerCase().split("/");
  assert(!parts.some((part) => FORBIDDEN_PARTS.has(part)), `forbidden public path component: ${value}`);
  assert(!FORBIDDEN_SUFFIXES.has(path.posix.extname(value).toLowerCase()), `forbidden public file extension: ${value}`);
}

function readJson(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function jsonBytes(value) { return Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8"); }
function sha256(bytes) { return crypto.createHash("sha256").update(bytes).digest("hex"); }
function sha256File(file) { return sha256(fs.readFileSync(file)); }
function resolveDirectory(value, label) {
  assert(typeof value === "string" && value, `${label} is required`);
  const resolved = fs.realpathSync(value);
  assert(fs.statSync(resolved).isDirectory(), `${label} is not a directory`);
  return resolved;
}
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
    const result = stagePublicAstra({
      sourceRoot: args.source,
      publicRoot: args["public-root"],
      expectedAllowlistSha256: args["allowlist-sha256"],
      expectedCatalogSha256: args["catalog-sha256"],
      expectedValidationSha256: args["validation-sha256"],
      expectedNoticesSha256: args["notices-sha256"],
    });
    process.stdout.write(`${JSON.stringify({ status: "PUBLIC_ASTRA_STAGED", ...result }, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exitCode = 1;
  }
}
