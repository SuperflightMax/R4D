import assert from "node:assert/strict";
import test from "node:test";

import { MusicPackageError, validateMusicPackage, validatePackageCatalog } from "../src/core/music-package.js";
import { HASH_A, makePackage } from "./fixtures.js";

test("music package validation returns a stable chronological event contract", () => {
  const source = makePackage({
    events: [
      { id: "late", beat: 4, durationBeats: 1, midi: 64, kind: "short" },
      { id: "early", beat: 2, durationBeats: 2, midi: 60, kind: "hold" },
    ],
  });

  const result = validateMusicPackage(source);

  assert.deepEqual(
    result.events.map((event) => event.id),
    ["early", "late"],
  );
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.events), true);
});

test("every tempo accompaniment must explicitly exclude the solo melody", () => {
  const source = makePackage({
    tempoOptions: [
      {
        id: "original-60",
        label: "Original 60 BPM",
        tempoBpm: 60,
        accompaniment: { url: "./accompaniment.mp3", sha256: HASH_A, containsSolo: true },
      },
    ],
  });

  assert.throws(() => validateMusicPackage(source), /containsSolo must be false/);
});

test("contract rejects external assets and uncovered pitches", () => {
  const external = makePackage({
    tempoOptions: [
      {
        id: "original-60",
        label: "Original 60 BPM",
        tempoBpm: 60,
        accompaniment: {
          url: "https://example.com/accompaniment.mp3",
          sha256: HASH_A,
          containsSolo: false,
        },
      },
    ],
  });
  assert.throws(() => validateMusicPackage(external), MusicPackageError);

  const uncovered = makePackage({
    events: [{ id: "n-high", beat: 1, durationBeats: 1, midi: 90, kind: "short" }],
  });
  assert.throws(() => validateMusicPackage(uncovered), /has no short sample zone/);
});

test("catalog pins every manifest with SHA-256", () => {
  const catalog = validatePackageCatalog({
    catalogVersion: 2,
    packages: [
      {
        id: "test-piece",
        title: "Test Piece",
        manifest: "./assets/audio/test-piece/manifest.json",
        manifestSha256: HASH_A,
        defaultTempoId: "original-60",
        tempoOptions: [{ id: "original-60", label: "Original 60 BPM", tempoBpm: 60 }],
        defaultTimbreId: "test-timbre",
        timbreOptions: [{ id: "test-timbre", label: "Test timbre" }],
        defaultReleaseId: "natural",
        releaseOptions: [
          { id: "articulated", label: "Articulated" },
          { id: "natural", label: "Natural" },
        ],
      },
    ],
  });
  assert.equal(catalog.packages[0].manifestSha256, HASH_A);

  assert.throws(
    () =>
      validatePackageCatalog({
        catalogVersion: 2,
        packages: [
          {
            id: "test-piece",
            title: "Test Piece",
            manifest: "./manifest.json",
            manifestSha256: "wrong",
            defaultTempoId: "original-60",
            tempoOptions: [{ id: "original-60", label: "Original 60 BPM", tempoBpm: 60 }],
            defaultTimbreId: "test-timbre",
            timbreOptions: [{ id: "test-timbre", label: "Test timbre" }],
            defaultReleaseId: "natural",
            releaseOptions: [
              { id: "articulated", label: "Articulated" },
              { id: "natural", label: "Natural" },
            ],
          },
        ],
      }),
    /lowercase SHA-256/,
  );
});
