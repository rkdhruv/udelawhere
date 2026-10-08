/** `3826` -> `3,826`. */
export const formatPoints = (points: number) => points.toLocaleString('en-US');

/** Whole meters under a kilometer (`42 m`), one decimal of a kilometer beyond (`1.2 km`). */
export function formatDistance(meters: number): string {
  const rounded = Math.round(meters);
  if (rounded < 1000) return `${rounded} m`;
  const km = (meters / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 });
  return `${km} km`;
}
