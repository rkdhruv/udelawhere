import { DIFFICULTY_NAMES, type Difficulty } from './difficulty';

/** `3812` -> `3,812`. */
export function formatPoints(points: number): string {
  return points.toLocaleString('en-US');
}

/** `1` -> `1 round`, `5` -> `5 rounds`: a game's length. */
export function roundsLabel(rounds: number): string {
  return `${rounds} round${rounds === 1 ? '' : 's'}`;
}

/** "5 rounds", or "5 rounds, Easy" for a game that wasn't Mixed, so Mixed games read as before. */
export function modeLabel({
  rounds,
  difficulty,
}: {
  rounds: number;
  difficulty: Difficulty;
}): string {
  return difficulty === 'mixed'
    ? roundsLabel(rounds)
    : `${roundsLabel(rounds)}, ${DIFFICULTY_NAMES[difficulty]}`;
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
