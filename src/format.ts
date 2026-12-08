/** `3812` -> `3,812`. */
export function formatPoints(points: number): string {
  return points.toLocaleString('en-US');
}

/** `1` -> `1 round`, `5` -> `5 rounds`: a game's length. */
export function roundsLabel(rounds: number): string {
  return `${rounds} round${rounds === 1 ? '' : 's'}`;
}

/** An ISO timestamp as a short day in the player's time zone: `Nov 28`. */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** `173.4` -> `173 m`, and `1234` -> `1.2 km` from a kilometer up. */
export function formatDistance(meters: number): string {
  const rounded = Math.round(meters);
  if (rounded < 1000) return `${rounded} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}
