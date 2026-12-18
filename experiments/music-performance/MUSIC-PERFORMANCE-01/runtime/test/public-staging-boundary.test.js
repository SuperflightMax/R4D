import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  assertPublicTextInventory,
  materializePublicOnlyRuntime,
} from "../scripts/stage-public-astra.mjs";

const runtimeRoot = fileURLToPath(new URL("../", import.meta.url));
const publicRuntimeFiles = [
  "src/app.js",
  "src/audio/web-audio-engine.js",
  "src/core/astra-catalog-delivery.js",
  "src/core/astra-package.js",
];

test("public staging removes the private overlay branch and rejects later text leakage", (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "r4d-v009-public-boundary-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const relative of publicRuntimeFiles) {
    const destination = path.join(root, ...relative.split("/"));
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(runtimeRoot, ...relative.split("/")), destination);
  }

  materializePublicOnlyRuntime(root);
  const stagedText = publicRuntimeFiles
    .map((relative) => fs.readFileSync(path.join(root, ...relative.split("/")), "utf8"))
    .join("\n");
  assert.doesNotMatch(stagedText, /__private-astra__|privateAstraOverlay|PRIVATE LOCAL CANDIDATE|private local candidate|private local overlay|private risk slice/i);
  assert.match(stagedText, /public Review derivative · слуховая приёмка не заявлена/);
  assert.match(stagedText, /const delivery = "public"/);

  fs.writeFileSync(path.join(root, "leak.json"), JSON.stringify({ route: "/srv/internal", verdict: "ANDROID_NOSTORE_CANDIDATE_PASS" }));
  assert.throws(() => assertPublicTextInventory(root), /forbidden public text/);
});
