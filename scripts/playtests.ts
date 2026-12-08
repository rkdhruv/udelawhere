import type { PlaytestGuess } from '../src/playtest.ts';

/** How well a location is measured: enough plays, from enough different testers (#59). */
export { MIN_PLAYS } from '../src/difficulty.ts';
export const MIN_PLAYERS = 3;

/** What the playtests say about one location. */
export interface LocationScore {
  /** Average points per play, rounded, or null with no plays yet. */
  expectedScore: number | null;
  plays: number;
  /** Different testers who played it. */
  players: number;
}

export interface ScoreResult {
  scores: Map<string, LocationScore>;
  /** Guesses at a location id that isn't in data/locations.json, such as a renamed spot. */
  unknown: string[];
}

/**
 * Drops repeats of the same guess (same tester, spot and time), which come from downloading twice
 * without clearing, keeping the first.
 */
export function uniqueGuesses(guesses: readonly PlaytestGuess[]): PlaytestGuess[] {
  const seen = new Set<string>();
  return guesses.filter((guess) => {
    const key = `${guess.player}|${guess.locationId}|${guess.at}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Expected score, plays and testers for each location in `ids`, from the playtest guesses. */
export function expectedScores(
  ids: readonly string[],
  guesses: readonly PlaytestGuess[],
): ScoreResult {
  const byLocation = new Map(ids.map((id) => [id, [] as PlaytestGuess[]]));
  const unknown = new Set<string>();
  for (const guess of uniqueGuesses(guesses)) {
    const plays = byLocation.get(guess.locationId);
    if (plays) plays.push(guess);
    else unknown.add(guess.locationId);
  }

  const scores = new Map<string, LocationScore>();
  for (const [id, plays] of byLocation) {
    const total = plays.reduce((sum, guess) => sum + guess.points, 0);
    scores.set(id, {
      expectedScore: plays.length > 0 ? Math.round(total / plays.length) : null,
      plays: plays.length,
      players: new Set(plays.map((guess) => guess.player)).size,
    });
  }
  return { scores, unknown: [...unknown].sort() };
}
