export const DIFFICULTY_SCHEMA = "r4d.music-performance.rev6.difficulty-state.v1";
export const DIFFICULTY_CALIBRATION_SCHEMA = "r4d.music-performance.rev6.difficulty-calibration.v1";
export const DIFFICULTY_AXES = Object.freeze(["frequency", "fingerWork", "tempo"]);

export function createLegacyDifficultyState() {
  return Object.freeze({
    schema: DIFFICULTY_SCHEMA,
    values: Object.freeze({ frequency: 5, fingerWork: 5, tempo: 5 }),
    linked: true,
    lastUserChanged: "tempo",
    manualProfile: Object.freeze({ frequency: true, fingerWork: true, tempo: true }),
    manualTuning: true,
    calibrationId: null,
    layoutIdentity: null,
  });
}

export function createDifficultyBundle(state = createLegacyDifficultyState()) {
  const applied = validateDifficultyState(state);
  return Object.freeze({ applied, draft: applied });
}

export function validateDifficultyBundle(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return createDifficultyBundle();
  const applied = validateDifficultyState(value.applied ?? createLegacyDifficultyState());
  const draft = validateDifficultyState(value.draft ?? applied);
  return Object.freeze({ applied, draft });
}

export function validateDifficultyState(value) {
  record(value, "difficulty state");
  record(value.values, "difficulty values");
  const values = Object.freeze(Object.fromEntries(
    DIFFICULTY_AXES.map((axis) => [axis, level(value.values[axis], axis)]),
  ));
  const lastUserChanged = DIFFICULTY_AXES.includes(value.lastUserChanged) ? value.lastUserChanged : "tempo";
  const linked = Boolean(value.linked);
  if (linked && !DIFFICULTY_AXES.every((axis) => values[axis] === values[lastUserChanged])) {
    throw new Error("Связанные уровни сложности должны иметь одно значение");
  }
  const calibrationId = value.calibrationId === null || value.calibrationId === undefined
    ? null
    : text(value.calibrationId, "calibrationId");
  const layoutIdentity = value.layoutIdentity === null || value.layoutIdentity === undefined
    ? null
    : text(value.layoutIdentity, "layoutIdentity");
  const manualProfile = Object.freeze(Object.fromEntries(DIFFICULTY_AXES.map((axis) => [
    axis,
    value.manualProfile ? Boolean(value.manualProfile[axis]) : Boolean(value.manualTuning),
  ])));
  return Object.freeze({
    schema: DIFFICULTY_SCHEMA,
    values,
    linked,
    lastUserChanged,
    manualProfile,
    manualTuning: DIFFICULTY_AXES.some((axis) => manualProfile[axis]),
    calibrationId,
    layoutIdentity,
  });
}

export function changeDifficultyAxis(value, axis, nextLevel) {
  if (!DIFFICULTY_AXES.includes(axis)) throw new Error(`Неизвестная ось сложности: ${axis}`);
  const state = validateDifficultyState(value);
  const next = level(nextLevel, axis);
  const values = state.linked
    ? Object.fromEntries(DIFFICULTY_AXES.map((key) => [key, next]))
    : { ...state.values, [axis]: next };
  const manualProfile = state.linked
    ? Object.fromEntries(DIFFICULTY_AXES.map((key) => [key, false]))
    : { ...state.manualProfile, [axis]: false };
  return validateDifficultyState({
    ...state,
    values,
    lastUserChanged: axis,
    manualProfile,
  });
}

export function setDifficultyLinked(value, linked) {
  const state = validateDifficultyState(value);
  if (Boolean(linked) === state.linked) return state;
  if (!linked) return validateDifficultyState({ ...state, linked: false });
  const chosen = state.values[state.lastUserChanged];
  const changesValues = DIFFICULTY_AXES.some((axis) => state.values[axis] !== chosen);
  return validateDifficultyState({
    ...state,
    linked: true,
    values: Object.fromEntries(DIFFICULTY_AXES.map((axis) => [axis, chosen])),
    manualProfile: changesValues
      ? Object.fromEntries(DIFFICULTY_AXES.map((axis) => [axis, false]))
      : state.manualProfile,
  });
}

export function classifyDifficultyChange(appliedValue, draftValue) {
  const applied = validateDifficultyState(appliedValue);
  const draft = validateDifficultyState(draftValue);
  const changedAxes = DIFFICULTY_AXES.filter((axis) => applied.values[axis] !== draft.values[axis]);
  const linkChanged = applied.linked !== draft.linked || applied.lastUserChanged !== draft.lastUserChanged;
  if (!changedAxes.length) return Object.freeze({ kind: linkChanged ? "link-only" : "none", changedAxes, linkChanged });
  if (changedAxes.every((axis) => axis === "tempo")) {
    return Object.freeze({ kind: "tempo-only", changedAxes, linkChanged });
  }
  return Object.freeze({ kind: "rebuild", changedAxes, linkChanged });
}

export function applyDifficultyDraft(bundleValue, calibration = null) {
  const bundle = validateDifficultyBundle(bundleValue);
  const change = classifyDifficultyChange(bundle.applied, bundle.draft);
  if (["tempo-only", "rebuild"].includes(change.kind)) {
    if (!calibration) throw new Error("Нет точной rev6-калибровки этого произведения");
    const validated = validateDifficultyCalibration(calibration);
    if (bundle.draft.calibrationId !== validated.calibrationId) {
      throw new Error("Черновик относится к другой rev6-калибровке");
    }
  }
  return Object.freeze({
    bundle: Object.freeze({ applied: bundle.draft, draft: bundle.draft }),
    change,
    resolved: calibration && change.kind !== "link-only" && change.kind !== "none"
      ? resolveDifficultyCalibration(calibration, bundle.draft)
      : null,
  });
}

export function cancelDifficultyDraft(bundleValue) {
  const bundle = validateDifficultyBundle(bundleValue);
  return Object.freeze({ applied: bundle.applied, draft: bundle.applied });
}

export function validateDifficultyCalibration(value) {
  record(value, "difficulty calibration");
  if (value.schema !== DIFFICULTY_CALIBRATION_SCHEMA) throw new Error("Неподдерживаемая rev6-калибровка");
  const calibrationId = text(value.calibrationId, "calibrationId");
  const packageId = text(value.packageId, "packageId");
  const packageVersion = text(value.packageVersion, "packageVersion");
  const frequencyLevels = exactLevels(value.frequencyLevels, "frequencyLevels").map((entry) => {
    const momentIds = uniqueTexts(entry.momentIds, `frequency ${entry.level} momentIds`);
    const momentsPerMinute = positive(entry.momentsPerMinute, `frequency ${entry.level} momentsPerMinute`);
    return Object.freeze({ level: entry.level, momentIds, momentsPerMinute });
  });
  for (let index = 1; index < frequencyLevels.length; index += 1) {
    if (frequencyLevels[index].momentsPerMinute <= frequencyLevels[index - 1].momentsPerMinute) {
      throw new Error("Частота реальных attack moments должна расти от уровня 1 к 10");
    }
    if (sameArray(frequencyLevels[index].momentIds, frequencyLevels[index - 1].momentIds)) {
      throw new Error("Соседние уровни частоты не могут иметь одинаковые attack moments");
    }
  }

  const fingerWorkLevels = exactLevels(value.fingerWorkLevels, "fingerWorkLevels").map((entry) => {
    if (!Array.isArray(entry.layouts) || entry.layouts.length !== 10) {
      throw new Error(`fingerWork ${entry.level} должен содержать 10 frequency layouts`);
    }
    const layouts = entry.layouts.map((layout, index) => validateFingerLayout(layout, frequencyLevels[index], entry.level));
    return Object.freeze({ level: entry.level, layouts: Object.freeze(layouts) });
  });
  for (let levelIndex = 1; levelIndex < fingerWorkLevels.length; levelIndex += 1) {
    const previous = fingerWorkSignature(fingerWorkLevels[levelIndex - 1]);
    const current = fingerWorkSignature(fingerWorkLevels[levelIndex]);
    if (previous === current) throw new Error("Соседние уровни работы пальцев должны менять руки, дорожки или пары");
  }

  const tempoLevels = exactLevels(value.tempoLevels, "tempoLevels").map((entry) => {
    const scale = positive(entry.authoredTempoScale, `tempo ${entry.level} authoredTempoScale`);
    if (entry.preservesPitch !== true || entry.preservesLayout !== true || entry.scalesAuthoredTempoMap !== true) {
      throw new Error("Темп должен сохранять pitch/layout и масштабировать authored tempo map");
    }
    return Object.freeze({
      level: entry.level,
      authoredTempoScale: scale,
      preservesPitch: true,
      preservesLayout: true,
      scalesAuthoredTempoMap: true,
    });
  });
  for (let index = 1; index < tempoLevels.length; index += 1) {
    if (tempoLevels[index].authoredTempoScale <= tempoLevels[index - 1].authoredTempoScale) {
      throw new Error("Темп должен расти от уровня 1 к 10");
    }
  }
  if (tempoLevels.filter((entry) => Math.abs(entry.authoredTempoScale - 1) < 1e-9).length !== 1) {
    throw new Error("Tempo calibration должна содержать ровно одну исходную ступень 100%");
  }
  return Object.freeze({
    schema: DIFFICULTY_CALIBRATION_SCHEMA,
    calibrationId,
    packageId,
    packageVersion,
    frequencyLevels: Object.freeze(frequencyLevels),
    fingerWorkLevels: Object.freeze(fingerWorkLevels),
    tempoLevels: Object.freeze(tempoLevels),
  });
}

export function resolveDifficultyCalibration(calibrationValue, stateValue) {
  const calibration = validateDifficultyCalibration(calibrationValue);
  const state = validateDifficultyState(stateValue);
  if (state.calibrationId !== calibration.calibrationId) throw new Error("Состояние относится к другой rev6-калибровке");
  const frequency = calibration.frequencyLevels[state.values.frequency - 1];
  const fingerWork = calibration.fingerWorkLevels[state.values.fingerWork - 1].layouts[state.values.frequency - 1];
  const tempo = calibration.tempoLevels[state.values.tempo - 1];
  return Object.freeze({
    packageId: calibration.packageId,
    packageVersion: calibration.packageVersion,
    calibrationId: calibration.calibrationId,
    values: state.values,
    frequency,
    fingerWork,
    tempo,
    identity: `${calibration.calibrationId}:${state.values.frequency}-${state.values.fingerWork}-${state.values.tempo}`,
  });
}

function validateFingerLayout(value, frequency, fingerLevel) {
  record(value, "finger layout");
  if (value.frequencyLevel !== frequency.level) throw new Error("finger layout frequencyLevel не совпадает");
  if (!Array.isArray(value.moments)) throw new Error("finger layout moments must be an array");
  const moments = value.moments.map((moment) => {
    record(moment, "finger moment");
    const momentId = text(moment.momentId, "momentId");
    if (!Array.isArray(moment.attacks) || moment.attacks.length < 1 || moment.attacks.length > 2) {
      throw new Error("В одном moment должно быть одно или два player attacks");
    }
    const attacks = moment.attacks.map((attack) => {
      record(attack, "finger attack");
      const hand = attack.hand === "left" || attack.hand === "right" ? attack.hand : null;
      const lane = Number(attack.lane);
      if (!hand || !Number.isInteger(lane) || lane < 1 || lane > 4) throw new Error("Attack требует hand и lane 1–4");
      if ((hand === "left" && lane > 2) || (hand === "right" && lane < 3)) throw new Error("Lane не соответствует руке");
      return Object.freeze({ sourceAttackId: text(attack.sourceAttackId, "sourceAttackId"), hand, lane });
    });
    if (attacks.length === 2 && attacks[0].hand === attacks[1].hand) throw new Error("Double moment должен быть двухручным");
    return Object.freeze({ momentId, attacks: Object.freeze(attacks) });
  });
  const momentIds = moments.map((moment) => moment.momentId);
  if (!sameArray(momentIds, frequency.momentIds)) {
    throw new Error(`fingerWork ${fingerLevel} меняет attack moments frequency ${frequency.level}`);
  }
  return Object.freeze({ frequencyLevel: frequency.level, moments: Object.freeze(moments) });
}

function fingerWorkSignature(levelValue) {
  return levelValue.layouts.map((layout) => layout.moments.map((moment) => (
    `${moment.momentId}:${moment.attacks.map((attack) => `${attack.sourceAttackId}/${attack.hand}/${attack.lane}`).join("+")}`
  )).join("|")).join(";");
}

function exactLevels(value, name) {
  if (!Array.isArray(value) || value.length !== 10) throw new Error(`${name} должен содержать уровни 1–10`);
  return value.map((entry, index) => {
    record(entry, `${name}[${index}]`);
    if (entry.level !== index + 1) throw new Error(`${name} должен быть упорядочен 1–10`);
    return entry;
  });
}

function uniqueTexts(value, name) {
  if (!Array.isArray(value) || !value.length) throw new Error(`${name} must be a non-empty array`);
  const result = value.map((item) => text(item, name));
  if (new Set(result).size !== result.length) throw new Error(`${name} contains duplicates`);
  return Object.freeze(result);
}

function sameArray(left, right) {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

function level(value, name) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 10) throw new Error(`${name} must be integer 1..10`);
  return number;
}

function positive(value, name) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error(`${name} must be positive`);
  return number;
}

function text(value, name) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} must be non-empty text`);
  return value.trim();
}

function record(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${name} must be an object`);
}
