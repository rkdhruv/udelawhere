/** Bearings are degrees clockwise from true north. This turns any angle into one in [0, 360). */
export function normalizeBearing(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/**
 * The bearing the player faces. `heading` is the bearing of the photo's centre, and the viewer's
 * `yaw` (radians) is how far right of the centre they have turned. Both grow to the right: across
 * an Orb panorama, and in the viewer.
 */
export function bearingFacing(heading: number, yaw: number): number {
  return normalizeBearing(heading + (yaw * 180) / Math.PI);
}

/** The viewer yaw, in radians, that faces `bearing` in a photo whose centre faces `heading`. */
export function yawFacing(heading: number, bearing: number): number {
  return (normalizeBearing(bearing - heading) * Math.PI) / 180;
}

/** The eight compass points, clockwise from north, 45° apart. */
export const COMPASS_POINTS = [
  { short: 'N', long: 'north' },
  { short: 'NE', long: 'northeast' },
  { short: 'E', long: 'east' },
  { short: 'SE', long: 'southeast' },
  { short: 'S', long: 'south' },
  { short: 'SW', long: 'southwest' },
  { short: 'W', long: 'west' },
  { short: 'NW', long: 'northwest' },
] as const;

/** The compass point nearest a bearing. */
export function compassPoint(bearing: number): (typeof COMPASS_POINTS)[number] {
  return COMPASS_POINTS[Math.round(normalizeBearing(bearing) / 45) % 8];
}

/** A bearing to the whole degree, as shown to the player: 0 to 359, never 360. */
export function wholeDegrees(bearing: number): number {
  return normalizeBearing(Math.round(bearing));
}
