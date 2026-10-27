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

const DAY = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

/** `2026-10-27` -> `October 27`. Read as a UTC date, so the viewer's own time zone can't shift it. */
export function formatDay(date: string): string {
  return DAY.format(new Date(`${date}T00:00:00Z`));
}
