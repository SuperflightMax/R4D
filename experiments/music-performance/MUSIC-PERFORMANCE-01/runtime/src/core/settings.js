export const VISUAL_SPEED_OPTIONS = Object.freeze([
  Object.freeze({ id: "readable", label: "Больше времени", leadBeats: 5 }),
  Object.freeze({ id: "compact", label: "Быстрее", leadBeats: 3.5 }),
]);

export function resolveRuntimeSettings({ visualSpeedId, spatialFx }) {
  const visualSpeed = VISUAL_SPEED_OPTIONS.find((option) => option.id === visualSpeedId);
  if (!visualSpeed) throw new Error(`unknown visual speed ${visualSpeedId}`);
  return Object.freeze({ visualSpeed, spatialFx: Boolean(spatialFx) });
}
