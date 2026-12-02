export const MUSIC_PACKAGE_CONTRACT_VERSION = 1;
export const PACKAGE_CATALOG_VERSION = 1;

const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const PACKAGE_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export class MusicPackageError extends Error {
  constructor(message) {
    super(message);
    this.name = "MusicPackageError";
  }
}

export function validatePackageCatalog(value) {
  assertRecord(value, "catalog");
  assertExactKeys(value, ["catalogVersion", "packages"], "catalog");
  assert(value.catalogVersion === PACKAGE_CATALOG_VERSION, `catalog.catalogVersion must be ${PACKAGE_CATALOG_VERSION}`);
  assert(Array.isArray(value.packages), "catalog.packages must be an array");

  const ids = new Set();
  const packages = value.packages.map((entry, index) => {
    const path = `catalog.packages[${index}]`;
    assertRecord(entry, path);
    assertExactKeys(entry, ["id", "title", "manifest", "manifestSha256"], path);
    assertPackageId(entry.id, `${path}.id`);
    assertNonEmptyString(entry.title, `${path}.title`);
    assertLocalAssetUrl(entry.manifest, `${path}.manifest`);
    assertSha256(entry.manifestSha256, `${path}.manifestSha256`);
    assert(!ids.has(entry.id), `${path}.id duplicates ${entry.id}`);
    ids.add(entry.id);
    return Object.freeze({ ...entry });
  });

  return Object.freeze({ catalogVersion: PACKAGE_CATALOG_VERSION, packages: Object.freeze(packages) });
}

export function validateMusicPackage(value) {
  assertRecord(value, "package");
  assertExactKeys(
    value,
    ["contractVersion", "id", "title", "tempoBpm", "durationBeats", "accompaniment", "solo", "events"],
    "package",
  );
  assert(
    value.contractVersion === MUSIC_PACKAGE_CONTRACT_VERSION,
    `package.contractVersion must be ${MUSIC_PACKAGE_CONTRACT_VERSION}`,
  );
  assertPackageId(value.id, "package.id");
  assertNonEmptyString(value.title, "package.title");
  assertFiniteNumber(value.tempoBpm, "package.tempoBpm", { minExclusive: 0 });
  assertFiniteNumber(value.durationBeats, "package.durationBeats", { minExclusive: 0 });

  const accompaniment = validateAccompaniment(value.accompaniment);
  const solo = validateSolo(value.solo);
  assert(Array.isArray(value.events) && value.events.length > 0, "package.events must contain at least one note");

  const eventIds = new Set();
  const events = value.events.map((event, index) => {
    const normalized = validateEvent(event, index, value.durationBeats);
    assert(!eventIds.has(normalized.id), `package.events[${index}].id duplicates ${normalized.id}`);
    eventIds.add(normalized.id);
    assert(
      solo.samples.some(
        (sample) =>
          sample.kind === normalized.kind && normalized.midi >= sample.minMidi && normalized.midi <= sample.maxMidi,
      ),
      `package.events[${index}] has no ${normalized.kind} sample zone for MIDI ${normalized.midi}`,
    );
    return normalized;
  });

  events.sort((left, right) => left.beat - right.beat || left.midi - right.midi || left.id.localeCompare(right.id));

  return Object.freeze({
    contractVersion: MUSIC_PACKAGE_CONTRACT_VERSION,
    id: value.id,
    title: value.title,
    tempoBpm: value.tempoBpm,
    durationBeats: value.durationBeats,
    accompaniment,
    solo,
    events: Object.freeze(events),
  });
}

function validateAccompaniment(value) {
  assertRecord(value, "package.accompaniment");
  assertExactKeys(value, ["url", "sha256", "containsSolo", "gain"], "package.accompaniment");
  assertLocalAssetUrl(value.url, "package.accompaniment.url");
  assertSha256(value.sha256, "package.accompaniment.sha256");
  assert(value.containsSolo === false, "package.accompaniment.containsSolo must be false");
  const gain = value.gain ?? 1;
  assertFiniteNumber(gain, "package.accompaniment.gain", { min: 0, max: 2 });
  return Object.freeze({ url: value.url, sha256: value.sha256, containsSolo: false, gain });
}

function validateSolo(value) {
  assertRecord(value, "package.solo");
  assertExactKeys(value, ["instrumentId", "releaseSeconds", "samples"], "package.solo");
  assertNonEmptyString(value.instrumentId, "package.solo.instrumentId");
  assertFiniteNumber(value.releaseSeconds, "package.solo.releaseSeconds", { min: 0.03, max: 3 });
  assert(Array.isArray(value.samples) && value.samples.length > 0, "package.solo.samples must not be empty");

  const ids = new Set();
  const samples = value.samples.map((sample, index) => {
    const path = `package.solo.samples[${index}]`;
    assertRecord(sample, path);
    assertExactKeys(
      sample,
      [
        "id",
        "kind",
        "url",
        "sha256",
        "rootMidi",
        "minMidi",
        "maxMidi",
        "gain",
        "releaseSeconds",
        "loopStartSeconds",
        "loopEndSeconds",
      ],
      path,
    );
    assertNonEmptyString(sample.id, `${path}.id`);
    assert(!ids.has(sample.id), `${path}.id duplicates ${sample.id}`);
    ids.add(sample.id);
    assert(sample.kind === "short" || sample.kind === "hold", `${path}.kind must be short or hold`);
    assertLocalAssetUrl(sample.url, `${path}.url`);
    assertSha256(sample.sha256, `${path}.sha256`);
    assertMidi(sample.rootMidi, `${path}.rootMidi`);
    assertMidi(sample.minMidi, `${path}.minMidi`);
    assertMidi(sample.maxMidi, `${path}.maxMidi`);
    assert(sample.minMidi <= sample.rootMidi, `${path}.minMidi must be <= rootMidi`);
    assert(sample.rootMidi <= sample.maxMidi, `${path}.rootMidi must be <= maxMidi`);
    const gain = sample.gain ?? 1;
    assertFiniteNumber(gain, `${path}.gain`, { min: 0, max: 2 });
    assertFiniteNumber(sample.releaseSeconds, `${path}.releaseSeconds`, { min: 0.03, max: 3 });

    const hasLoopStart = sample.loopStartSeconds !== undefined;
    const hasLoopEnd = sample.loopEndSeconds !== undefined;
    assert(hasLoopStart === hasLoopEnd, `${path} must define both loopStartSeconds and loopEndSeconds`);
    if (hasLoopStart) {
      assertFiniteNumber(sample.loopStartSeconds, `${path}.loopStartSeconds`, { min: 0 });
      assertFiniteNumber(sample.loopEndSeconds, `${path}.loopEndSeconds`, { minExclusive: sample.loopStartSeconds });
    }

    return Object.freeze({
      id: sample.id,
      kind: sample.kind,
      url: sample.url,
      sha256: sample.sha256,
      rootMidi: sample.rootMidi,
      minMidi: sample.minMidi,
      maxMidi: sample.maxMidi,
      gain,
      releaseSeconds: sample.releaseSeconds,
      ...(hasLoopStart
        ? { loopStartSeconds: sample.loopStartSeconds, loopEndSeconds: sample.loopEndSeconds }
        : {}),
    });
  });

  return Object.freeze({
    instrumentId: value.instrumentId,
    releaseSeconds: value.releaseSeconds,
    samples: Object.freeze(samples),
  });
}

function validateEvent(value, index, packageDurationBeats) {
  const path = `package.events[${index}]`;
  assertRecord(value, path);
  assertExactKeys(value, ["id", "beat", "durationBeats", "midi", "kind"], path);
  assertNonEmptyString(value.id, `${path}.id`);
  assertFiniteNumber(value.beat, `${path}.beat`, { min: 0 });
  assertFiniteNumber(value.durationBeats, `${path}.durationBeats`, { minExclusive: 0 });
  assertMidi(value.midi, `${path}.midi`);
  assert(value.kind === "short" || value.kind === "hold", `${path}.kind must be short or hold`);
  assert(value.beat <= packageDurationBeats, `${path}.beat is after package.durationBeats`);
  assert(
    value.beat + value.durationBeats <= packageDurationBeats + Number.EPSILON,
    `${path} extends past package.durationBeats`,
  );
  return Object.freeze({
    id: value.id,
    beat: value.beat,
    durationBeats: value.durationBeats,
    midi: value.midi,
    kind: value.kind,
  });
}

function assertExactKeys(value, allowedKeys, path) {
  const allowed = new Set(allowedKeys);
  for (const key of Object.keys(value)) {
    assert(allowed.has(key), `${path}.${key} is not part of contract v${MUSIC_PACKAGE_CONTRACT_VERSION}`);
  }
}

function assertLocalAssetUrl(value, path) {
  assertNonEmptyString(value, path);
  assert(!value.includes("\\"), `${path} must use URL slashes`);
  assert(!value.startsWith("/") && !value.startsWith("//"), `${path} must be relative`);
  assert(!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value), `${path} must not contain a URL scheme`);
  assert(!value.split("/").includes(".."), `${path} must not escape its package directory`);
}

function assertSha256(value, path) {
  assert(typeof value === "string" && SHA256_PATTERN.test(value), `${path} must be lowercase SHA-256`);
}

function assertPackageId(value, path) {
  assert(typeof value === "string" && PACKAGE_ID_PATTERN.test(value), `${path} must be a lowercase package id`);
}

function assertMidi(value, path) {
  assert(Number.isInteger(value) && value >= 0 && value <= 127, `${path} must be an integer MIDI note`);
}

function assertNonEmptyString(value, path) {
  assert(typeof value === "string" && value.trim().length > 0, `${path} must be a non-empty string`);
}

function assertFiniteNumber(value, path, { min, minExclusive, max } = {}) {
  assert(Number.isFinite(value), `${path} must be a finite number`);
  if (min !== undefined) assert(value >= min, `${path} must be >= ${min}`);
  if (minExclusive !== undefined) assert(value > minExclusive, `${path} must be > ${minExclusive}`);
  if (max !== undefined) assert(value <= max, `${path} must be <= ${max}`);
}

function assertRecord(value, path) {
  assert(value !== null && typeof value === "object" && !Array.isArray(value), `${path} must be an object`);
}

function assert(condition, message) {
  if (!condition) throw new MusicPackageError(message);
}
