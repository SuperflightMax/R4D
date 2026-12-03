const AUTHORED_EASY_HINTS = Object.freeze({
  "r4d-music-mountain-king-rev1": Object.freeze({
    explicitHoldIds: Object.freeze(["solo-026", "solo-052", "solo-076"]),
  }),
  "r4d-music-rondo-alla-turca-rev1": Object.freeze({
    explicitHoldIds: Object.freeze(["solo-038", "solo-076", "solo-114"]),
  }),
  "r4d-music-wellerman-rev1": Object.freeze({
    explicitHoldIds: Object.freeze(["solo-035", "solo-036", "solo-042", "solo-051"]),
  }),
});

export function rev2EasyAuthoringFor(packageId) {
  return AUTHORED_EASY_HINTS[packageId] ?? Object.freeze({ explicitHoldIds: Object.freeze([]) });
}
