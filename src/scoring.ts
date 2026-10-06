/** A point on the map, in decimal degrees. */
export interface LatLng {
  lat: number;
  lng: number;
}

/** Mean Earth radius in meters (IUGG). */
const EARTH_RADIUS_M = 6_371_008.8;

/** Points for a perfect guess. */
export const MAX_POINTS = 5000;

/**
 * Guesses this close count as exact. Phone and 360 camera GPS is usually off by 5-10 m, so a
 * smaller radius would punish players for our own tagging error.
 */
export const PERFECT_RADIUS_M = 10;

/**
 * Distance over which points drop by a factor of e. Tuned to the Newark campus: about 3800 points
 * at 50 m, 1400 at 200 m, 190 at 500 m, and 0 beyond roughly 1.4 km.
 */
export const DECAY_M = 150;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle (haversine) distance between two points, in meters. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  // Clamp so floating-point error near antipodal points can't push asin out of its domain.
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Whole points (0 to MAX_POINTS) for a guess that landed `meters` from the true location. */
export function scoreForDistance(meters: number): number {
  if (!(meters >= 0)) {
    throw new RangeError(`Distance must be a non-negative number, got ${meters}`);
  }
  if (meters <= PERFECT_RADIUS_M) return MAX_POINTS;
  return Math.round(MAX_POINTS * Math.exp(-(meters - PERFECT_RADIUS_M) / DECAY_M));
}

export interface GuessResult {
  distanceMeters: number;
  points: number;
}

/** Distance and points for one round. */
export function scoreGuess(guess: LatLng, actual: LatLng): GuessResult {
  const meters = distanceMeters(guess, actual);
  return { distanceMeters: meters, points: scoreForDistance(meters) };
}
