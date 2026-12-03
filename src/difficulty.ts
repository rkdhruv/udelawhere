/**
 * Easy, Mixed, and Hard games (#69). Mixed plays every spot, as games always have. Easy and Hard
 * play the spots the team's playtests (#59) found easiest and hardest to place.
 *
 * Which spots those are is worked out here, once, for every place that needs it: the browser's own
 * game server (localGames.ts), the Settings screen's counts (vite.config.ts), and the `difficulty`
 * column of Supabase's locations table (scripts/supabase-seed.ts), so they always agree.
 */

export const DIFFICULTIES = ['easy', 'mixed', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Today's game, and the one the leaderboard ranks. */
export const DEFAULT_DIFFICULTY: Difficulty = 'mixed';

export const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  easy: 'Easy',
  mixed: 'Mixed',
  hard: 'Hard',
};

export function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.some((difficulty) => difficulty === value);
}

/**
 * Playtest guesses a spot needs before its expected score is trusted, the same bar
 * `npm run playtests` warns below (scripts/playtests.ts). Spots with fewer play only in Mixed.
 */
export const MIN_PLAYS = 5;

/** What the playtests measured of a spot (`expectedScore` and `plays` in data/locations.json). */
export interface MeasuredSpot {
  id: string;
  /** Average points the playtests scored there, or null before any. Lower is harder. */
  expectedScore: number | null;
  plays: number;
}

/**
 * Whether each spot is one of the easy or hard ones, by id; spots in neither are left out. The
 * spots with enough plays are ranked by expected score, and the top third are easy and the bottom
 * third hard, so the middle third, and every spot not measured well enough, play only in Mixed.
 * Fewer than three measured spots make no thirds at all.
 */
export function spotDifficulties(
  spots: readonly MeasuredSpot[],
): Map<string, Exclude<Difficulty, 'mixed'>> {
  const measured = spots
    .filter((spot) => spot.expectedScore !== null && spot.plays >= MIN_PLAYS)
    // Equal scores in id order (not the locale's), so every build splits them the same way.
    .sort((a, b) => b.expectedScore! - a.expectedScore! || (a.id < b.id ? -1 : 1));
  const third = Math.floor(measured.length / 3);
  const tiers = new Map<string, Exclude<Difficulty, 'mixed'>>();
  measured.slice(0, third).forEach((spot) => tiers.set(spot.id, 'easy'));
  measured.slice(measured.length - third).forEach((spot) => tiers.set(spot.id, 'hard'));
  return tiers;
}

/** The spots a game of `difficulty` picks from. */
export function difficultyPool<Spot extends MeasuredSpot>(
  spots: readonly Spot[],
  difficulty: Difficulty,
): Spot[] {
  if (difficulty === 'mixed') return [...spots];
  const tiers = spotDifficulties(spots);
  return spots.filter((spot) => tiers.get(spot.id) === difficulty);
}

/** How many spots each difficulty picks from. */
export function poolSizes(spots: readonly MeasuredSpot[]): Record<Difficulty, number> {
  const tiers = [...spotDifficulties(spots).values()];
  return {
    easy: tiers.filter((tier) => tier === 'easy').length,
    mixed: spots.length,
    hard: tiers.filter((tier) => tier === 'hard').length,
  };
}
