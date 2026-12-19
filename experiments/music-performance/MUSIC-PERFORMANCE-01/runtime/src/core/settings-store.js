import { REV5_ASTRA_PACKAGE_IDS, REV5_DEFAULT_PACKAGE_ID } from "./rev5-levels.js";
import { createDifficultyBundle, validateDifficultyBundle } from "./difficulty.js";

export const SETTINGS_SCHEMA = "r4d.music-performance.runtime-settings.v3";
export const SETTINGS_VERSION = 1;
export const SNAPSHOT_SCHEMA = "r4d.music-performance.rev3.settings-snapshot.v1";
export const LAYOUT_ALGORITHM_VERSION = "rev3-source-conserving-layout-v1";
export const SETTINGS_STORAGE_KEY = "r4d.music-performance-01.settings.v3";

export const DEFAULT_GLOBAL_SETTINGS = Object.freeze({
  warningSeconds: 3.1,
  hitLinePercent: 71,
  masterGain: 1,
  effectsLevel: 1,
});

export const DEFAULT_LAYOUT_RULES = Object.freeze({
  targetActionsPerBeat: 0.75,
  maxGroupNotes: 4,
  maxGroupSpanBeats: 1.5,
  alternationPreference: 0.8,
  maxSameHandSeries: 3,
  minRepeatMs: 360,
  minTransferMs: 420,
  enabledLanes: Object.freeze([1, 2, 3, 4]),
  stayTransferPreference: 0,
  doublesEnabled: true,
  targetDoubleShare: 0.04,
  holdsEnabled: true,
  targetHoldShare: 0.08,
  seed: "rev3-01",
});

export function defaultPackageSettings(entry) {
  return Object.freeze({
    bpm: entry.manualTempo?.defaultBpm ?? entry.tempoOptions?.[0]?.tempoBpm ?? 100,
    layoutPreset: REV5_ASTRA_PACKAGE_IDS.includes(entry.id) ? "custom" : "v002-control",
    layoutRules: clone(DEFAULT_LAYOUT_RULES),
    appliedLayoutIdentity: null,
    draftLayoutPreset: null,
    draftLayoutRules: null,
    customSetName: "Мой набор",
    timbreId: entry.defaultTimbreId,
    releaseId: entry.defaultReleaseId,
    spatialFx: false,
    soloGain: 1,
    accompanimentGain: 1,
    namedSets: {},
    difficulty: createDifficultyBundle(),
  });
}

export class RuntimeSettingsStore {
  #storage;
  #state;

  constructor(storage = globalThis.localStorage) {
    this.#storage = storage;
    this.#state = this.#load();
  }

  get global() {
    return clone(this.#state.global);
  }

  get lastPackageId() {
    return this.#state.lastPackageId;
  }

  setLastPackageId(packageId) {
    this.#state.lastPackageId = text(packageId, "lastPackageId");
    this.#save();
  }

  hasPackage(packageId) {
    return Object.prototype.hasOwnProperty.call(this.#state.packages, packageId);
  }

  package(packageId, defaults) {
    const fallback = validatePackageSettings(defaults);
    const stored = this.#state.packages[packageId];
    if (!stored) {
      this.#state.packages[packageId] = clone(fallback);
      this.#save();
    }
    return clone(validatePackageSettings({ ...fallback, ...stored, layoutRules: { ...fallback.layoutRules, ...stored?.layoutRules } }));
  }

  updateGlobal(patch) {
    this.#state.global = validateGlobalSettings({ ...this.#state.global, ...patch });
    this.#save();
    return this.global;
  }

  updatePackage(packageId, defaults, patch) {
    const current = this.package(packageId, defaults);
    const next = validatePackageSettings({
      ...current,
      ...patch,
      layoutRules: patch.layoutRules ? { ...current.layoutRules, ...patch.layoutRules } : current.layoutRules,
      draftLayoutRules: patch.draftLayoutRules
        ? { ...(current.draftLayoutRules ?? current.layoutRules), ...patch.draftLayoutRules }
        : patch.draftLayoutRules === null
          ? null
          : current.draftLayoutRules,
      namedSets: patch.namedSets ? { ...current.namedSets, ...patch.namedSets } : current.namedSets,
      difficulty: patch.difficulty ?? current.difficulty,
    });
    this.#state.packages[packageId] = clone(next);
    this.#state.lastPackageId = packageId;
    this.#save();
    return clone(next);
  }

  resetPackage(packageId, defaults) {
    this.#state.packages[packageId] = clone(validatePackageSettings(defaults));
    this.#save();
    return this.package(packageId, defaults);
  }

  exportSnapshot({ name = "Применённые настройки", packageId, packageManifestSha256, layoutIdentity, packageSettings }) {
    const settings = validatePackageSettings({
      ...packageSettings,
      appliedLayoutIdentity: layoutIdentity,
      draftLayoutPreset: null,
      draftLayoutRules: null,
    });
    const basis = {
      schema: SNAPSHOT_SCHEMA,
      name,
      packageId,
      packageVersion: packageManifestSha256,
      algorithmVersion: LAYOUT_ALGORITHM_VERSION,
      layoutIdentity,
      seed: settings.layoutPreset === "custom" ? settings.layoutRules.seed : null,
      settings,
      global: this.global,
    };
    return Object.freeze({ ...basis, identity: sha256Hex(canonicalJson(basis)) });
  }

  importSnapshot(snapshot, { packageId, packageManifestSha256 }) {
    const validated = this.validateSnapshot(snapshot, { packageId, packageManifestSha256 });
    const current = this.package(packageId, validated.package);
    this.#state.global = clone(validated.global);
    this.#state.packages[packageId] = clone(validatePackageSettings({
      ...current,
      bpm: validated.package.bpm,
      timbreId: validated.package.timbreId,
      releaseId: validated.package.releaseId,
      spatialFx: validated.package.spatialFx,
      soloGain: validated.package.soloGain,
      accompanimentGain: validated.package.accompanimentGain,
      difficulty: validated.package.difficulty,
      draftLayoutPreset: validated.package.layoutPreset,
      draftLayoutRules: validated.package.layoutRules,
      namedSets: validated.package.namedSets,
    }));
    this.#state.lastPackageId = packageId;
    this.#save();
    return Object.freeze({ global: this.global, package: this.package(packageId, current) });
  }

  validateSnapshot(snapshot, { packageId, packageManifestSha256 }) {
    record(snapshot, "snapshot");
    const allowed = new Set(["schema", "name", "packageId", "packageVersion", "algorithmVersion", "layoutIdentity", "seed", "settings", "global", "identity"]);
    const unknown = Object.keys(snapshot).filter((key) => !allowed.has(key));
    if (unknown.length) throw new Error(`Снимок содержит неизвестные поля: ${unknown.join(", ")}`);
    if (snapshot.schema !== SNAPSHOT_SCHEMA) {
      throw new Error("Снимок имеет неподдерживаемую версию");
    }
    if (snapshot.packageId !== packageId) throw new Error("Снимок относится к другому музыкальному пакету");
    if (snapshot.packageVersion !== packageManifestSha256) throw new Error("Снимок относится к другой версии пакета");
    if (snapshot.algorithmVersion !== LAYOUT_ALGORITHM_VERSION) throw new Error("Снимок использует другую версию раскладки");
    if (typeof snapshot.layoutIdentity !== "string" || !snapshot.layoutIdentity) throw new Error("Снимок не содержит layout identity");
    const { identity, ...basis } = snapshot;
    if (!/^[a-f0-9]{64}$/.test(identity ?? "") || sha256Hex(canonicalJson(basis)) !== identity) {
      throw new Error("Контрольная identity снимка не совпадает с содержимым");
    }
    return Object.freeze({
      global: validateGlobalSettings(snapshot.global),
      package: validatePackageSettings(snapshot.settings),
    });
  }

  #load() {
    try {
      const parsed = JSON.parse(this.#storage?.getItem(SETTINGS_STORAGE_KEY) ?? "null");
      if (parsed?.schema !== SETTINGS_SCHEMA || parsed.version !== SETTINGS_VERSION) throw new Error("version");
      return {
        schema: SETTINGS_SCHEMA,
        version: SETTINGS_VERSION,
        global: validateGlobalSettings(parsed.global),
        lastPackageId: typeof parsed.lastPackageId === "string" ? parsed.lastPackageId : REV5_DEFAULT_PACKAGE_ID,
        packages: recordOrEmpty(parsed.packages),
      };
    } catch {
      return {
        schema: SETTINGS_SCHEMA,
        version: SETTINGS_VERSION,
        global: clone(DEFAULT_GLOBAL_SETTINGS),
        lastPackageId: REV5_DEFAULT_PACKAGE_ID,
        packages: {},
      };
    }
  }

  #save() {
    this.#storage?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.#state));
  }
}

export function validateGlobalSettings(value) {
  record(value, "global settings");
  return Object.freeze({
    warningSeconds: range(value.warningSeconds, 1.5, 6, "warningSeconds"),
    hitLinePercent: range(value.hitLinePercent, 55, 82, "hitLinePercent"),
    masterGain: range(value.masterGain, 0, 1.2, "masterGain"),
    effectsLevel: range(value.effectsLevel, 0, 1, "effectsLevel"),
  });
}

export function validatePackageSettings(value) {
  record(value, "package settings");
  const rules = value.layoutRules ?? DEFAULT_LAYOUT_RULES;
  record(rules, "layout rules");
  const enabledLanes = [...new Set(rules.enabledLanes ?? [])].map(Number).sort((a, b) => a - b);
  if (!enabledLanes.length || enabledLanes.some((lane) => !Number.isInteger(lane) || lane < 1 || lane > 4)) {
    throw new Error("Должна быть включена хотя бы одна дорожка 1–4");
  }
  return Object.freeze({
    bpm: range(value.bpm, 40, 240, "bpm"),
    layoutPreset: value.layoutPreset === "custom" ? "custom" : "v002-control",
    layoutRules: validateLayoutRules(rules),
    appliedLayoutIdentity:
      value.appliedLayoutIdentity === null || value.appliedLayoutIdentity === undefined
        ? null
        : text(value.appliedLayoutIdentity, "appliedLayoutIdentity"),
    draftLayoutPreset:
      value.draftLayoutPreset === null || value.draftLayoutPreset === undefined
        ? null
        : value.draftLayoutPreset === "custom"
          ? "custom"
          : "v002-control",
    draftLayoutRules:
      value.draftLayoutRules === null || value.draftLayoutRules === undefined
        ? null
        : validateLayoutRules(value.draftLayoutRules, { allowEmptyLanes: true }),
    customSetName: text(value.customSetName ?? "Мой набор", "customSetName").slice(0, 40),
    timbreId: text(value.timbreId, "timbreId"),
    releaseId: text(value.releaseId, "releaseId"),
    spatialFx: Boolean(value.spatialFx),
    soloGain: range(value.soloGain, 0, 1.4, "soloGain"),
    accompanimentGain: range(value.accompanimentGain, 0, 1.4, "accompanimentGain"),
    namedSets: recordOrEmpty(value.namedSets),
    difficulty: validateDifficultyBundle(value.difficulty),
  });
}

function validateLayoutRules(rules, { allowEmptyLanes = false } = {}) {
  record(rules, "layout rules");
  const enabledLanes = [...new Set(rules.enabledLanes ?? [])].map(Number).sort((a, b) => a - b);
  if ((!allowEmptyLanes && !enabledLanes.length) || enabledLanes.some((lane) => !Number.isInteger(lane) || lane < 1 || lane > 4)) {
    throw new Error("Должна быть включена хотя бы одна дорожка 1–4");
  }
  return Object.freeze({
      targetActionsPerBeat: range(rules.targetActionsPerBeat, 0.15, 2.5, "targetActionsPerBeat"),
      maxGroupNotes: integer(rules.maxGroupNotes, 1, 8, "maxGroupNotes"),
      maxGroupSpanBeats: range(rules.maxGroupSpanBeats, 0, 4, "maxGroupSpanBeats"),
      alternationPreference: range(rules.alternationPreference, 0, 1, "alternationPreference"),
      maxSameHandSeries: integer(rules.maxSameHandSeries, 1, 12, "maxSameHandSeries"),
      minRepeatMs: range(rules.minRepeatMs, 0, 2500, "minRepeatMs"),
      minTransferMs: range(rules.minTransferMs, 0, 2500, "minTransferMs"),
      enabledLanes: Object.freeze(enabledLanes),
      stayTransferPreference: range(rules.stayTransferPreference, -1, 1, "stayTransferPreference"),
      doublesEnabled: Boolean(rules.doublesEnabled),
      targetDoubleShare: range(rules.targetDoubleShare, 0, 0.5, "targetDoubleShare"),
      holdsEnabled: Boolean(rules.holdsEnabled),
      targetHoldShare: range(rules.targetHoldShare, 0, 0.5, "targetHoldShare"),
      seed: text(rules.seed, "seed").slice(0, 40),
  });
}

function recordOrEmpty(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? clone(value) : {};
}

function range(value, min, max, name) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) throw new Error(`${name} must be ${min}..${max}`);
  return number;
}

function integer(value, min, max, name) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new Error(`${name} must be integer ${min}..${max}`);
  return number;
}

function text(value, name) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} must be non-empty text`);
  return value.trim();
}

function record(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${name} must be an object`);
}

function clone(value) {
  return structuredClone(value);
}

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}

export function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const bitLength = bytes.length * 8;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);
  const hash = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const words = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) words[index] = view.getUint32(offset + index * 4, false);
    for (let index = 16; index < 64; index += 1) {
      const x = words[index - 15];
      const y = words[index - 2];
      const s0 = rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3);
      const s1 = rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10);
      words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let index = 0; index < 64; index += 1) {
      const s1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choice = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + choice + SHA256_K[index] + words[index]) >>> 0;
      const s0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + majority) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    hash[0] = (hash[0] + a) >>> 0; hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0; hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0; hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0; hash[7] = (hash[7] + h) >>> 0;
  }
  return [...hash].map((word) => word.toString(16).padStart(8, "0")).join("");
}

function rotateRight(value, amount) {
  return (value >>> amount) | (value << (32 - amount));
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
