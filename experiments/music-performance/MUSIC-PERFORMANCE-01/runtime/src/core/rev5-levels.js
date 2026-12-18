export const REV5_DEFAULT_PACKAGE_ID = "r4d-music-shchedryk-industrial-rev5-01";

export const REV5_CONTROL_PACKAGE_IDS = Object.freeze([
  "r4d-music-mountain-king-rev2-slice-01",
  "r4d-music-rondo-alla-turca-rev2-01",
  "r4d-music-wellerman-rev2-01",
]);

export const REV5_ASTRA_PACKAGE_IDS = Object.freeze([
  REV5_DEFAULT_PACKAGE_ID,
  "r4d-music-jingle-western-rev5-01",
  "r4d-music-mozart-power-rev5-01",
  "r4d-music-mozart-orchestra-rev5-01",
  "r4d-music-jingle-swing-rev5-01",
  "r4d-music-dog-waltz-polka-rev5-01",
]);

export const REV5_LEVELS = Object.freeze([
  level(REV5_CONTROL_PACKAGE_IDS[0], "В пещере горного короля", "existing-control", "mountain-king"),
  level(REV5_CONTROL_PACKAGE_IDS[1], "Rondo alla turca", "existing-control", "rondo-alla-turca"),
  level(REV5_CONTROL_PACKAGE_IDS[2], "Wellerman", "existing-control", "wellerman"),
  level(REV5_ASTRA_PACKAGE_IDS[0], "Щедрик · индастриал-метал", "awaiting-music-handoff", "shchedryk"),
  level(REV5_ASTRA_PACKAGE_IDS[1], "Jingle Bells · вестерн → сёрф-рок", "awaiting-music-handoff", "jingle-bells"),
  level(REV5_ASTRA_PACKAGE_IDS[2], "Моцарт · Турецкий марш · пауэр-метал", "awaiting-music-handoff", "mozart-turkish-march"),
  level(REV5_ASTRA_PACKAGE_IDS[3], "Моцарт · Янычарский оркестр · Шествие", "awaiting-music-handoff", "mozart-turkish-march"),
  level(REV5_ASTRA_PACKAGE_IDS[4], "Jingle Bells · Последний поезд", "awaiting-music-handoff", "jingle-bells"),
  level(REV5_ASTRA_PACKAGE_IDS[5], "Собачий вальс · Побег из цирка", "awaiting-music-handoff", "dog-waltz"),
]);

export function validateRev5LevelRegistry(levels = REV5_LEVELS) {
  if (!Array.isArray(levels) || levels.length !== 9) throw new Error("rev5 requires exactly nine stable package identities");
  const ids = new Set();
  for (const [index, entry] of levels.entries()) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error(`rev5 level ${index} must be an object`);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(entry.id)) throw new Error(`rev5 level ${index} has an invalid package id`);
    if (ids.has(entry.id)) throw new Error(`rev5 package id ${entry.id} is duplicated`);
    ids.add(entry.id);
    if (typeof entry.title !== "string" || !entry.title.trim()) throw new Error(`rev5 level ${entry.id} has no title`);
    if (entry.runtimeStatus !== "existing-control" && entry.runtimeStatus !== "awaiting-music-handoff") {
      throw new Error(`rev5 level ${entry.id} has an invalid runtime status`);
    }
  }
  for (const id of [...REV5_CONTROL_PACKAGE_IDS, ...REV5_ASTRA_PACKAGE_IDS]) {
    if (!ids.has(id)) throw new Error(`rev5 package id ${id} is missing`);
  }
  if (!ids.has(REV5_DEFAULT_PACKAGE_ID)) throw new Error("rev5 default Shchedryk identity is missing");
  return Object.freeze(levels.map((entry) => Object.freeze({ ...entry })));
}

export function resolveRev5InitialPackageId(savedPackageId, levels = REV5_LEVELS) {
  const valid = validateRev5LevelRegistry(levels);
  return valid.some((entry) => entry.id === savedPackageId) ? savedPackageId : REV5_DEFAULT_PACKAGE_ID;
}

export function rev5LevelById(packageId, levels = REV5_LEVELS) {
  return validateRev5LevelRegistry(levels).find((entry) => entry.id === packageId) ?? null;
}

function level(id, title, runtimeStatus, compositionFamily) {
  return Object.freeze({ id, title, runtimeStatus, compositionFamily });
}
