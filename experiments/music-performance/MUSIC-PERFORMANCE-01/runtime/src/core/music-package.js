import { validateManualTempoCapability } from "./tempo-control.js";

export const MUSIC_PACKAGE_CONTRACT_VERSION = 2;
export const PACKAGE_CATALOG_VERSION = 2;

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
    assertExactKeys(
      entry,
      [
        "id",
        "title",
        "manifest",
        "manifestSha256",
        "defaultTempoId",
        "tempoOptions",
        "defaultTimbreId",
        "timbreOptions",
        "defaultReleaseId",
        "releaseOptions",
        "manualTempo",
      ],
      path,
    );
    assertPackageId(entry.id, `${path}.id`);
    assertNonEmptyString(entry.title, `${path}.title`);
    assertLocalAssetUrl(entry.manifest, `${path}.manifest`);
    assertSha256(entry.manifestSha256, `${path}.manifestSha256`);
    assert(!ids.has(entry.id), `${path}.id duplicates ${entry.id}`);
    ids.add(entry.id);

    const tempoOptions = validateCatalogOptions(entry.tempoOptions, `${path}.tempoOptions`, { withBpm: true });
    const timbreOptions = validateCatalogOptions(entry.timbreOptions, `${path}.timbreOptions`);
    const releaseOptions = validateCatalogOptions(entry.releaseOptions, `${path}.releaseOptions`);
    assertOptionExists(tempoOptions, entry.defaultTempoId, `${path}.defaultTempoId`);
    assertOptionExists(timbreOptions, entry.defaultTimbreId, `${path}.defaultTimbreId`);
    assertOptionExists(releaseOptions, entry.defaultReleaseId, `${path}.defaultReleaseId`);

    const manualTempo = entry.manualTempo ? validateManualTempoCapability(entry.manualTempo) : null;
    return Object.freeze({
      id: entry.id,
      title: entry.title,
      manifest: entry.manifest,
      manifestSha256: entry.manifestSha256,
      defaultTempoId: entry.defaultTempoId,
      tempoOptions,
      defaultTimbreId: entry.defaultTimbreId,
      timbreOptions,
      defaultReleaseId: entry.defaultReleaseId,
      releaseOptions,
      ...(manualTempo ? { manualTempo } : {}),
    });
  });

  return Object.freeze({ catalogVersion: PACKAGE_CATALOG_VERSION, packages: Object.freeze(packages) });
}

export function validateMusicPackage(value) {
  assertRecord(value, "package");
  assertExactKeys(
    value,
    ["contractVersion", "id", "title", "durationBeats", "tempoOptions", "timbres", "events"],
    "package",
  );
  assert(
    value.contractVersion === MUSIC_PACKAGE_CONTRACT_VERSION,
    `package.contractVersion must be ${MUSIC_PACKAGE_CONTRACT_VERSION}`,
  );
  assertPackageId(value.id, "package.id");
  assertNonEmptyString(value.title, "package.title");
  assertFiniteNumber(value.durationBeats, "package.durationBeats", { minExclusive: 0 });

  assert(Array.isArray(value.tempoOptions) && value.tempoOptions.length > 0, "package.tempoOptions must not be empty");
  const tempoIds = new Set();
  const tempoOptions = value.tempoOptions.map((option, index) => {
    const path = `package.tempoOptions[${index}]`;
    assertRecord(option, path);
    assertExactKeys(option, ["id", "label", "tempoBpm", "accompaniment"], path);
    assertPackageId(option.id, `${path}.id`);
    assertNonEmptyString(option.label, `${path}.label`);
    assertFiniteNumber(option.tempoBpm, `${path}.tempoBpm`, { minExclusive: 0 });
    assert(!tempoIds.has(option.id), `${path}.id duplicates ${option.id}`);
    tempoIds.add(option.id);
    return Object.freeze({
      id: option.id,
      label: option.label,
      tempoBpm: option.tempoBpm,
      accompaniment: validateAccompaniment(option.accompaniment, `${path}.accompaniment`),
    });
  });

  assert(Array.isArray(value.timbres) && value.timbres.length > 0, "package.timbres must not be empty");
  const timbreIds = new Set();
  const timbres = value.timbres.map((timbre, index) => {
    const path = `package.timbres[${index}]`;
    assertRecord(timbre, path);
    assertExactKeys(timbre, ["id", "label", "instrumentId", "samples", "releaseProfiles"], path);
    assertPackageId(timbre.id, `${path}.id`);
    assertNonEmptyString(timbre.label, `${path}.label`);
    assertNonEmptyString(timbre.instrumentId, `${path}.instrumentId`);
    assert(!timbreIds.has(timbre.id), `${path}.id duplicates ${timbre.id}`);
    timbreIds.add(timbre.id);
    assert(Array.isArray(timbre.samples) && timbre.samples.length > 0, `${path}.samples must not be empty`);
    return Object.freeze({
      id: timbre.id,
      label: timbre.label,
      instrumentId: timbre.instrumentId,
      samples: validateSamples(timbre.samples, `${path}.samples`),
      releaseProfiles: validateReleaseProfiles(timbre.releaseProfiles, `${path}.releaseProfiles`),
    });
  });

  assert(Array.isArray(value.events) && value.events.length > 0, "package.events must contain at least one note");
  const eventIds = new Set();
  const events = value.events.map((event, index) => {
    const normalized = validateEvent(event, index, value.durationBeats);
    assert(!eventIds.has(normalized.id), `package.events[${index}].id duplicates ${normalized.id}`);
    eventIds.add(normalized.id);
    for (const timbre of timbres) {
      assert(
        timbre.samples.some(
          (sample) =>
            sample.kind === normalized.kind && normalized.midi >= sample.minMidi && normalized.midi <= sample.maxMidi,
        ),
        `package.events[${index}] has no ${normalized.kind} sample zone for MIDI ${normalized.midi} in ${timbre.id}`,
      );
    }
    return normalized;
  });
  events.sort((left, right) => left.beat - right.beat || left.midi - right.midi || left.id.localeCompare(right.id));

  return Object.freeze({
    contractVersion: MUSIC_PACKAGE_CONTRACT_VERSION,
    id: value.id,
    title: value.title,
    durationBeats: value.durationBeats,
    tempoOptions: Object.freeze(tempoOptions),
    timbres: Object.freeze(timbres),
    events: Object.freeze(events),
  });
}

export function selectPackageOptions(manifest, { tempoId, timbreId, releaseId }) {
  const tempo = manifest.tempoOptions.find((option) => option.id === tempoId);
  const timbre = manifest.timbres.find((option) => option.id === timbreId);
  if (!tempo) throw new MusicPackageError(`unknown tempo option ${tempoId}`);
  if (!timbre) throw new MusicPackageError(`unknown timbre option ${timbreId}`);
  const release = timbre.releaseProfiles.find((option) => option.id === releaseId);
  if (!release) throw new MusicPackageError(`unknown release option ${releaseId} for ${timbreId}`);
  return Object.freeze({ tempo, timbre, release });
}

function validateReleaseProfiles(value, path) {
  assert(Array.isArray(value) && value.length > 0, `${path} must not be empty`);
  const ids = new Set();
  return Object.freeze(
    value.map((profile, index) => {
      const profilePath = `${path}[${index}]`;
      assertRecord(profile, profilePath);
      assertExactKeys(profile, ["id", "label", "gainRampSeconds", "releaseSampleGain", "samples"], profilePath);
      assertPackageId(profile.id, `${profilePath}.id`);
      assertNonEmptyString(profile.label, `${profilePath}.label`);
      assertFiniteNumber(profile.gainRampSeconds, `${profilePath}.gainRampSeconds`, { min: 0.03, max: 3 });
      const releaseSampleGain = profile.releaseSampleGain ?? 0;
      assertFiniteNumber(releaseSampleGain, `${profilePath}.releaseSampleGain`, { min: 0, max: 2 });
      assert(Array.isArray(profile.samples), `${profilePath}.samples must be an array`);
      assert(!ids.has(profile.id), `${profilePath}.id duplicates ${profile.id}`);
      ids.add(profile.id);
      return Object.freeze({
        id: profile.id,
        label: profile.label,
        gainRampSeconds: profile.gainRampSeconds,
        releaseSampleGain,
        samples: validateReleaseSamples(profile.samples, `${profilePath}.samples`),
      });
    }),
  );
}

function validateReleaseSamples(value, path) {
  return Object.freeze(
    value.map((sample, index) => {
      const samplePath = `${path}[${index}]`;
      assertRecord(sample, samplePath);
      assertExactKeys(sample, ["id", "url", "sha256", "rootMidi", "minMidi", "maxMidi", "gain"], samplePath);
      assertNonEmptyString(sample.id, `${samplePath}.id`);
      assertLocalAssetUrl(sample.url, `${samplePath}.url`);
      assertSha256(sample.sha256, `${samplePath}.sha256`);
      assertMidi(sample.rootMidi, `${samplePath}.rootMidi`);
      assertMidi(sample.minMidi, `${samplePath}.minMidi`);
      assertMidi(sample.maxMidi, `${samplePath}.maxMidi`);
      assert(sample.minMidi <= sample.rootMidi && sample.rootMidi <= sample.maxMidi, `${samplePath} has invalid range`);
      const gain = sample.gain ?? 1;
      assertFiniteNumber(gain, `${samplePath}.gain`, { min: 0, max: 2 });
      return Object.freeze({ ...sample, gain });
    }),
  );
}

function validateCatalogOptions(value, path, { withBpm = false } = {}) {
  assert(Array.isArray(value) && value.length > 0, `${path} must not be empty`);
  const ids = new Set();
  return Object.freeze(
    value.map((option, index) => {
      const optionPath = `${path}[${index}]`;
      assertRecord(option, optionPath);
      assertExactKeys(option, withBpm ? ["id", "label", "tempoBpm"] : ["id", "label"], optionPath);
      assertPackageId(option.id, `${optionPath}.id`);
      assertNonEmptyString(option.label, `${optionPath}.label`);
      if (withBpm) assertFiniteNumber(option.tempoBpm, `${optionPath}.tempoBpm`, { minExclusive: 0 });
      assert(!ids.has(option.id), `${optionPath}.id duplicates ${option.id}`);
      ids.add(option.id);
      return Object.freeze({ id: option.id, label: option.label, ...(withBpm ? { tempoBpm: option.tempoBpm } : {}) });
    }),
  );
}

function validateAccompaniment(value, path) {
  assertRecord(value, path);
  assertExactKeys(value, ["url", "sha256", "containsSolo", "gain"], path);
  assertLocalAssetUrl(value.url, `${path}.url`);
  assertSha256(value.sha256, `${path}.sha256`);
  assert(value.containsSolo === false, `${path}.containsSolo must be false`);
  const gain = value.gain ?? 1;
  assertFiniteNumber(gain, `${path}.gain`, { min: 0, max: 2 });
  return Object.freeze({ url: value.url, sha256: value.sha256, containsSolo: false, gain });
}

function validateSamples(value, path) {
  const ids = new Set();
  return Object.freeze(
    value.map((sample, index) => {
      const samplePath = `${path}[${index}]`;
      assertRecord(sample, samplePath);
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
        samplePath,
      );
      assertNonEmptyString(sample.id, `${samplePath}.id`);
      assert(!ids.has(sample.id), `${samplePath}.id duplicates ${sample.id}`);
      ids.add(sample.id);
      assert(sample.kind === "short" || sample.kind === "hold", `${samplePath}.kind must be short or hold`);
      assertLocalAssetUrl(sample.url, `${samplePath}.url`);
      assertSha256(sample.sha256, `${samplePath}.sha256`);
      assertMidi(sample.rootMidi, `${samplePath}.rootMidi`);
      assertMidi(sample.minMidi, `${samplePath}.minMidi`);
      assertMidi(sample.maxMidi, `${samplePath}.maxMidi`);
      assert(sample.minMidi <= sample.rootMidi, `${samplePath}.minMidi must be <= rootMidi`);
      assert(sample.rootMidi <= sample.maxMidi, `${samplePath}.rootMidi must be <= maxMidi`);
      const gain = sample.gain ?? 1;
      assertFiniteNumber(gain, `${samplePath}.gain`, { min: 0, max: 2 });
      assertFiniteNumber(sample.releaseSeconds, `${samplePath}.releaseSeconds`, { min: 0.03, max: 3 });
      const hasLoopStart = sample.loopStartSeconds !== undefined;
      const hasLoopEnd = sample.loopEndSeconds !== undefined;
      assert(hasLoopStart === hasLoopEnd, `${samplePath} must define both loopStartSeconds and loopEndSeconds`);
      if (hasLoopStart) {
        assertFiniteNumber(sample.loopStartSeconds, `${samplePath}.loopStartSeconds`, { min: 0 });
        assertFiniteNumber(sample.loopEndSeconds, `${samplePath}.loopEndSeconds`, {
          minExclusive: sample.loopStartSeconds,
        });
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
    }),
  );
}

function validateEvent(value, index, packageDurationBeats) {
  const path = `package.events[${index}]`;
  assertRecord(value, path);
  assertExactKeys(value, ["id", "beat", "durationBeats", "midi", "kind", "gain"], path);
  assertNonEmptyString(value.id, `${path}.id`);
  assertFiniteNumber(value.beat, `${path}.beat`, { min: 0 });
  assertFiniteNumber(value.durationBeats, `${path}.durationBeats`, { minExclusive: 0 });
  assertMidi(value.midi, `${path}.midi`);
  assert(value.kind === "short" || value.kind === "hold", `${path}.kind must be short or hold`);
  const gain = value.gain ?? 1;
  assertFiniteNumber(gain, `${path}.gain`, { min: 0, max: 2 });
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
    gain,
  });
}

function assertOptionExists(options, id, path) {
  assertNonEmptyString(id, path);
  assert(options.some((option) => option.id === id), `${path} does not identify an available option`);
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
