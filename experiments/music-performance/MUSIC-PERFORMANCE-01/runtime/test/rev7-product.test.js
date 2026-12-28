import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { DEFAULT_PREPARATION_POLICY } from "../src/core/bounded-preparation.js";

const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("rev7 preparation policy is the exact bounded network and decode contract", () => {
  assert.deepEqual(DEFAULT_PREPARATION_POLICY, {
    fetchConcurrency: 4,
    decodeConcurrency: 2,
    timeoutMs: 30_000,
    maxAttempts: 3,
    backoffMs: [250, 750],
  });
});

test("Start and difficulty rebuild prepare only the selected plan closure", () => {
  const app = read("src/app.js");
  assert.match(app, /resolveAstraClosure\(runtimeManifest\)[\s\S]*?resolveAstraStartClosure\(runtimeManifest, rev6Candidate\)/);
  assert.match(app, /baseAssetIds: listRev6AttemptBaseAssetIds\(runtimeManifest, built\.plan\)/);
  assert.match(app, /additionalAssets: built\.runtimeAssets\.map/);
  assert.match(app, /assets: built\.runtimeAssets,[\s\S]*?baseAssetIds: listRev6AttemptBaseAssetIds\(manifest, built\.plan\)/);
  assert.doesNotMatch(app, /listRev6RuntimeAssets/);
});

test("failed preparation exposes an explicit retry without resetting saved controls", () => {
  const app = read("src/app.js");
  const html = read("index.html");
  assert.match(html, /id="preparation-retry"[^>]*hidden>[\s\S]*?Повторить подготовку/);
  assert.match(app, /preparationRetry\.addEventListener\("click", prepareAndStart\)/);
  assert.match(app, /showSetup\(`Не удалось подготовить выбранную попытку:[\s\S]*?preparationRetry\.hidden = false/);
  assert.match(app, /settingsStore\.updatePackage\(entry\.id, defaultPackageSettings\(entry\)/);
  assert.doesNotMatch(app, /preparationRetry[\s\S]{0,200}resetPackage/);
});

test("live progress presents selected resources and bytes before gameplay", () => {
  const app = read("src/app.js");
  assert.match(app, /onProgress: renderPreparationProgress/);
  assert.match(app, /Готовим звук \$\{loaded\}\/\$\{total\}/);
  assert.match(app, /formatBytes\(progress\.loadedBytes/);
  assert.match(app, /formatBytes\(progress\.totalBytes/);
  assert.match(app, /await uiPreparation;[\s\S]*?beginPerformance\(\);/);
});

function read(relative) {
  return fs.readFileSync(path.join(runtimeRoot, relative), "utf8");
}
