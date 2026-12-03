import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { validateRev2HandoffData, validateRev2RuntimeManifest } from "../src/core/rev2-package.js";

const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageRoot = path.join(runtimeRoot, "assets/audio/r4d-music-mountain-king-rev2-slice-01");

test("rev2 runtime manifest pins exactly the 39 allowed handoff files", () => {
  const manifestBytes = fs.readFileSync(path.join(packageRoot, "manifest.json"));
  const manifest = validateRev2RuntimeManifest(JSON.parse(manifestBytes));
  const diskFiles = walk(packageRoot)
    .map((filename) => path.relative(packageRoot, filename).replaceAll("\\", "/"))
    .filter((filename) => filename !== "manifest.json")
    .sort();

  assert.equal(hash(manifestBytes), "18ad00fb63d559973e106db5ebaa1f584918ada53b20b09284f1ff4d47dc9c95");
  assert.equal(manifest.source.packageManifestSha256, "e5c169c5a9a4f47b0bc0183c891ad2cc33bcae555f44c7d54f627ccbb5c5e129");
  assert.equal(manifest.runtimeFiles.length, 39);
  assert.equal(manifest.runtimeFiles.filter((item) => item.kind === "audio").length, 36);
  assert.deepEqual(diskFiles, manifest.runtimeFiles.map((item) => item.path).sort());
  assert.equal(diskFiles.some((filename) => /(?:qa-reference|renders?|source|\.wav$|\.ogg$)/i.test(filename)), false);

  for (const item of manifest.runtimeFiles) {
    const bytes = fs.readFileSync(path.join(packageRoot, ...item.path.split("/")));
    assert.equal(bytes.length, item.bytes, item.path);
    assert.equal(hash(bytes), item.sha256, item.path);
  }
});

test("rev2 handoff validates the canonical 24 action / 76 note trace", () => {
  const manifest = validateRev2RuntimeManifest(readJson("manifest.json"));
  const handoff = validateRev2HandoffData(manifest, {
    actions: readJson("data/motif-events.json"),
    accompaniment: readJson("data/accompaniment-events.json"),
    instruments: readJson("data/instrument-map.json"),
  });

  assert.equal(handoff.actions.actions.length, 24);
  assert.equal(handoff.actions.actions.flatMap((action) => action.notes).length, 76);
  assert.deepEqual(
    handoff.actions.actions.filter((action) => action.type === "hold").map((action) => action.id),
    ["mk-action-08", "mk-action-16", "mk-action-24"],
  );
  assert.deepEqual(
    handoff.actions.actions.map((action) => action.lane),
    Array.from({ length: 24 }, (_, index) => [1, 3, 2, 4][index % 4]),
  );
  assert.equal(handoff.actions.automaticSoloPlaybackAllowedInRuntime, false);
  assert.equal(handoff.accompaniment.arrangement.containsSoloMelody, false);
  assert.equal(handoff.instruments.oscillatorsOrGeneratedTones, false);
});

function readJson(filename) {
  return JSON.parse(fs.readFileSync(path.join(packageRoot, ...filename.split("/")), "utf8"));
}

function walk(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(folder, entry.name);
    return entry.isDirectory() ? walk(filename) : [filename];
  });
}

function hash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}
