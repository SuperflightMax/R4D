import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { validateRev2HandoffData, validateRev2RuntimeManifest } from "../src/core/rev2-package.js";

const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sharedManifestSha256 = "d1aa85fb717fb1ae71a7c252035b4b17a8551a3cd42448c925a6aad18ea776f9";
const specs = Object.freeze([
  Object.freeze({
    id: "r4d-music-mountain-king-rev2-slice-01",
    manifestSha256: "5387a0245256729cd6de0ee5d0caebacc6947976f799616209a355496ca4bed9",
    sourceManifestSha256: "e5c169c5a9a4f47b0bc0183c891ad2cc33bcae555f44c7d54f627ccbb5c5e129",
    runtimeFiles: 68, audioFiles: 64, actions: 24, notes: 76, left: 12, right: 12,
    holds: ["mk-action-08", "mk-action-16", "mk-action-24"],
  }),
  Object.freeze({
    id: "r4d-music-rondo-alla-turca-rev2-01",
    manifestSha256: "434a423471f148149487f5e49ddd1d2f4bc2244832c9c71c4a608daa5eafd750",
    sourceManifestSha256: "6a887b0fcd7420f83b75538d2bd3f356e26f60953a99ebdd41ce73658da5c3a3",
    runtimeAllowlistSha256: "84cf509e452114250d287b9ddef51836ad0a6db8852d1b9eb8e7805c1918cffc",
    runtimeFiles: 72, audioFiles: 68, actions: 53, notes: 128, left: 27, right: 26,
    holds: ["rondo-action-016", "rondo-action-032", "rondo-action-048"],
  }),
  Object.freeze({
    id: "r4d-music-wellerman-rev2-01",
    manifestSha256: "361014724cac29531098f622ab4fbcf6099ae2a2efd29f42a75662c8f47aadc8",
    sourceManifestSha256: "3022bb3a40daf7c4cb136e5d85471b3d5bc4c7f6a82687b1fec836ca419ba7b7",
    runtimeAllowlistSha256: "262b2a4ad1e29bc403966316c6885c89425eaf52c9a19b678db41e9e8534e9a2",
    runtimeFiles: 72, audioFiles: 68, actions: 23, notes: 51, left: 12, right: 11,
    holds: ["wellerman-action-016", "wellerman-action-017"],
  }),
]);

test("all three rev2 manifests pin only the exact runtime allowlists", () => {
  for (const spec of specs) {
    const packageRoot = packageRootFor(spec.id);
    const manifestBytes = fs.readFileSync(path.join(packageRoot, "manifest.json"));
    const manifest = validateRev2RuntimeManifest(JSON.parse(manifestBytes));
    const diskFiles = walk(packageRoot)
      .map((filename) => path.relative(packageRoot, filename).replaceAll("\\", "/"))
      .filter((filename) => filename !== "manifest.json")
      .sort();

    assert.equal(hash(manifestBytes), spec.manifestSha256, spec.id);
    assert.equal(manifest.source.packageManifestSha256, spec.sourceManifestSha256, spec.id);
    assert.equal(manifest.source.runtimeAllowlistSha256, spec.runtimeAllowlistSha256, spec.id);
    assert.equal(manifest.source.sharedTimbreManifestSha256, sharedManifestSha256, spec.id);
    assert.equal(manifest.runtimeFiles.length, spec.runtimeFiles, spec.id);
    assert.equal(manifest.runtimeFiles.filter((item) => item.kind === "audio").length, spec.audioFiles, spec.id);
    assert.deepEqual(diskFiles, manifest.runtimeFiles.map((item) => item.path).sort(), spec.id);
    assert.equal(diskFiles.some((filename) => /(?:qa-reference|renders?|source|\.wav$|\.ogg$)/i.test(filename)), false, spec.id);
    assert.deepEqual(manifest.timbres.map((item) => item.id), [
      "vsco2ce-solo-violin-rev2",
      "vcsl-hohner-special20-c-rev2",
    ], spec.id);

    for (const item of manifest.runtimeFiles) {
      const bytes = fs.readFileSync(path.join(packageRoot, ...item.path.split("/")));
      assert.equal(bytes.length, item.bytes, `${spec.id}:${item.path}`);
      assert.equal(hash(bytes), item.sha256, `${spec.id}:${item.path}`);
    }
  }
});

test("all three rev2 handoffs preserve the exact authored action and note traces", () => {
  for (const spec of specs) {
    const packageRoot = packageRootFor(spec.id);
    const manifest = validateRev2RuntimeManifest(readJson(packageRoot, "manifest.json"));
    const data = Object.fromEntries(Object.entries(manifest.data).map(([name, reference]) => [
      name,
      readJson(packageRoot, reference.url.replace(/^\.\//, "")),
    ]));
    const handoff = validateRev2HandoffData(manifest, data);

    assert.equal(handoff.actions.actions.length, spec.actions, spec.id);
    assert.equal(handoff.actions.actions.flatMap((action) => action.notes).length, spec.notes, spec.id);
    assert.equal(handoff.actions.actions.filter((action) => action.hand === "left").length, spec.left, spec.id);
    assert.equal(handoff.actions.actions.filter((action) => action.hand === "right").length, spec.right, spec.id);
    assert.deepEqual(
      handoff.actions.actions.filter((action) => action.type === "hold").map((action) => action.id),
      spec.holds,
      spec.id,
    );
    assert.deepEqual(
      handoff.actions.actions.map((action) => action.lane),
      Array.from({ length: spec.actions }, (_, index) => [1, 3, 2, 4][index % 4]),
      spec.id,
    );
    assert.equal(handoff.actions.automaticSoloPlaybackAllowedInRuntime, false, spec.id);
    assert.equal(handoff.accompaniment.arrangement.containsSoloMelody, false, spec.id);
    assert.equal(handoff.instruments.oscillatorsOrGeneratedTones, false, spec.id);
    assert.ok(handoff.instruments.roles.harmonicaShort.length > 0, spec.id);
    assert.ok(handoff.instruments.roles.harmonicaHold.length > 0, spec.id);
  }
});

function packageRootFor(id) {
  return path.join(runtimeRoot, "assets/audio", id);
}

function readJson(root, filename) {
  return JSON.parse(fs.readFileSync(path.join(root, ...filename.split("/")), "utf8"));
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
