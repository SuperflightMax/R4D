export const MANUAL_TEMPO_AUDIO_STRATEGIES = Object.freeze([
  "event-timeline",
  "pitch-preserving-stretch",
]);

export function resolveTempoControl(manifest, selectedFixedTempo) {
  if (!manifest.manualTempo) {
    return Object.freeze({
      manualAvailable: false,
      reason: "rev2-music-handoff-required",
      bpm: selectedFixedTempo.tempoBpm,
      fixedTempoId: selectedFixedTempo.id,
    });
  }

  const capability = validateManualTempoCapability(manifest.manualTempo);
  return Object.freeze({
    manualAvailable: true,
    reason: null,
    bpm: snapManualBpm(selectedFixedTempo?.tempoBpm ?? capability.defaultBpm, capability),
    fixedTempoId: null,
    ...capability,
  });
}

export function validateManualTempoCapability(capability) {
  if (!capability || typeof capability !== "object" || Array.isArray(capability)) {
    throw new TypeError("manual tempo capability must be an object");
  }
  if (!MANUAL_TEMPO_AUDIO_STRATEGIES.includes(capability.audioStrategy)) {
    throw new RangeError("manual tempo requires a real event timeline or pitch-preserving stretch strategy");
  }
  if (capability.preservesPitch !== true) throw new RangeError("manual tempo must preserve pitch");
  if (capability.accompanimentFollowsBpm !== true || capability.soloFollowsBpm !== true) {
    throw new RangeError("accompaniment and solo events must follow the same manual BPM");
  }
  for (const key of ["minBpm", "maxBpm", "stepBpm", "defaultBpm"]) {
    if (!Number.isFinite(capability[key]) || capability[key] <= 0) {
      throw new RangeError(`${key} must be positive`);
    }
  }
  if (capability.lockedToAuthoredMap === true) {
    if (capability.minBpm !== capability.maxBpm || capability.defaultBpm !== capability.minBpm) {
      throw new RangeError("locked authored tempo must expose exactly its reference BPM");
    }
  } else if (capability.minBpm >= capability.maxBpm) throw new RangeError("manual BPM range is empty");
  if (capability.defaultBpm < capability.minBpm || capability.defaultBpm > capability.maxBpm) {
    throw new RangeError("default BPM must be inside the manual range");
  }
  return Object.freeze({ ...capability });
}

export function snapManualBpm(value, capability) {
  const valid = validateManualTempoCapability(capability);
  const clamped = Math.min(valid.maxBpm, Math.max(valid.minBpm, Number(value)));
  const steps = Math.round((clamped - valid.minBpm) / valid.stepBpm);
  return Math.min(valid.maxBpm, valid.minBpm + steps * valid.stepBpm);
}
