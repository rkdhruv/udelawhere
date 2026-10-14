/** `3812` -> `3,812`. */
export function formatPoints(points: number): string {
  return points.toLocaleString('en-US');
}

/** `173.4` -> `173 m`, and `1234` -> `1.2 km` from a kilometer up. */
export function formatDistance(meters: number): string {
  const rounded = Math.round(meters);
  if (rounded < 1000) return `${rounded} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}
