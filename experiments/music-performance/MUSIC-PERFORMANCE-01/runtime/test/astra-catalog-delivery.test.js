import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  isAstraCatalogEntry,
  isAstraRuntimeMode,
  isFullAstraRuntimeMode,
  mergeAstraCatalogs,
  resolveAstraCatalogDelivery,
} from "../src/core/astra-catalog-delivery.js";
import {
  REV5_ASTRA_PACKAGE_IDS,
  REV5_CONTROL_PACKAGE_IDS,
  REV5_DEFAULT_PACKAGE_ID,
} from "../src/core/rev5-levels.js";
import {
  buildPublicAstraCatalogEntry,
  buildPublicAstraRuntimeManifest,
  PUBLIC_ASTRA_AUDIO_PACKAGE_SCHEMA,
  PUBLIC_ASTRA_COLLECTION_ID,
  PUBLIC_ASTRA_RIGHTS_SCOPE,
} from "../src/core/public-astra-package.js";
import { validatePackageCatalog } from "../src/core/music-package.js";

test("public catalog delivery is staged-only and private query remains isolated", () => {
  assert.deepEqual(resolveAstraCatalogDelivery(), { mode: "control", catalogUrl: null });
  assert.deepEqual(
    resolveAstraCatalogDelivery({ publicCatalogUrl: "./assets/audio/astra-rev5/catalog.json" }),
    { mode: "public", catalogUrl: "./assets/audio/astra-rev5/catalog.json" },
  );
  assert.deepEqual(
    resolveAstraCatalogDelivery({ search: "?privateAstraOverlay=1", publicCatalogUrl: "./public.json" }),
    { mode: "private", catalogUrl: "./__private-astra__/catalog.json" },
  );
  assert.throws(() => resolveAstraCatalogDelivery({ publicCatalogUrl: "https://outside.test/catalog.json" }), /scheme/);
  assert.throws(() => resolveAstraCatalogDelivery({ publicCatalogUrl: "../catalog.json" }), /escape/);
});

test("public rev5 catalog is deterministic with Shchedryk first and old controls retained", () => {
  const catalog = (ids) => ({ catalogVersion: 2, packages: ids.map((id) => ({ id })) });
  const merged = mergeAstraCatalogs(catalog(REV5_CONTROL_PACKAGE_IDS), catalog(REV5_ASTRA_PACKAGE_IDS));
  assert.equal(merged.packages.length, 9);
  assert.equal(merged.packages[0].id, REV5_DEFAULT_PACKAGE_ID);
  assert.deepEqual(merged.packages.map((entry) => entry.id), [...REV5_ASTRA_PACKAGE_IDS, ...REV5_CONTROL_PACKAGE_IDS]);
  assert.equal(isAstraCatalogEntry(merged.packages[0]), true);
  assert.equal(isAstraCatalogEntry(merged.packages.at(-1)), false);
  assert.throws(
    () => mergeAstraCatalogs(catalog(REV5_CONTROL_PACKAGE_IDS), catalog([...REV5_ASTRA_PACKAGE_IDS].reverse())),
    /exact ordered/,
  );
});

test("public and private full Astra runtime modes share authored transport behavior", () => {
  assert.equal(isAstraRuntimeMode("astra-public-full"), true);
  assert.equal(isAstraRuntimeMode("astra-private-risk"), true);
  assert.equal(isFullAstraRuntimeMode("astra-public-full"), true);
  assert.equal(isFullAstraRuntimeMode("astra-private-full"), true);
  assert.equal(isFullAstraRuntimeMode("event-timeline"), false);
});

test("public audio derivative adapts to the authored runtime contract without private source locks", () => {
  const packageId = REV5_DEFAULT_PACKAGE_ID;
  const asset = (id, name) => ({
    id,
    path: `assets/audio/${packageId}/${name}.mp3`,
    mime: "audio/mpeg",
    bytes: 123,
    sha256: "a".repeat(64),
  });
  const publicPackage = {
    schema: PUBLIC_ASTRA_AUDIO_PACKAGE_SCHEMA,
    packageId,
    title: "Щедрик · индастриал-метал",
    rightsScope: PUBLIC_ASTRA_RIGHTS_SCOPE,
    notices: "NOTICES.json",
    format: {},
    durationSeconds: 5,
    tempoMap: [{ beat: 0, bpm: 108, sourceSeconds: 0 }],
    roles: { player: ["Steel"], backingContainsPlayerRole: false, automaticPlayerRole: false },
    coreAssets: {
      reference: asset("reference", "reference"),
      "player-role-reference": asset("player-role-reference", "player-role-reference"),
      backing: asset("backing", "backing"),
    },
    phrases: [{
      id: "phrase-001",
      assetId: "motif:phrase-001",
      startBeat: 0,
      endBeat: 2,
      eventCount: 1,
      assetLeadingSecondsBeforeFirstAttack: 0,
      events: [{ track: "Steel", relativeAttackSeconds: 0, durationSeconds: 0.5, midi: 65, velocity: 100 }],
      audio: asset("motif:phrase-001", "motifs/phrase-001"),
    }],
    anchors: [{ id: "opening" }],
    recombination: {},
    runtimeContract: {
      trigger: "trusted-input-immediate",
      internalTiming: "relative-to-actual-input-no-catch-up",
      missBehavior: "silent-no-queue",
      pitchInvariantTempoRequiresRuntimeStretch: true,
    },
  };
  const runtime = buildPublicAstraRuntimeManifest(publicPackage, {
    collectionId: PUBLIC_ASTRA_COLLECTION_ID,
    rightsScope: PUBLIC_ASTRA_RIGHTS_SCOPE,
    allowlistSha256: "1".repeat(64),
    catalogSha256: "2".repeat(64),
    validationSha256: "3".repeat(64),
    publicPackageManifestSha256: "4".repeat(64),
  });
  assert.equal(runtime.soundProvenance.privateLocalOverlay, false);
  assert.equal(runtime.handoff.kind, "public-derivative");
  assert.equal(runtime.runtimeFiles.length, 4);
  assert.ok(runtime.runtimeFiles.every((file) => file.path.endsWith(".mp3")));
  assert.equal(JSON.stringify(runtime).includes("K:\\"), false);
  const entry = buildPublicAstraCatalogEntry("5".repeat(64), runtime);
  const catalog = validatePackageCatalog({ catalogVersion: 2, packages: [entry] });
  assert.equal(catalog.packages[0].manifest, `./assets/audio/astra-rev5/manifests/${packageId}.json`);
});

test("sound panel labels Astra delivery dynamically instead of calling it v002 control audio", () => {
  const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(index, /id="control-sound-state">—<\/span>/);
  assert.match(app, /public Review derivative · слуховая приёмка не заявлена/);
  assert.match(app, /контрольный звук v002 · выбор Max сохранён/);
});
