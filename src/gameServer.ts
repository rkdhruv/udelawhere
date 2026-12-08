import type { Difficulty } from './difficulty';
import type { RoundRecord } from './game';
import type { RoundPhoto } from './gameState';
import type { LatLng } from './scoring';

/** Whatever knows the answers: it hands out a game's photos, and scores each guess (#31). */
export interface GameServer {
  /**
   * Starts a game of `rounds` rounds from the spots of `difficulty`, or fewer rounds if there
   * aren't that many spots.
   */
  start(rounds: number, difficulty: Difficulty): Promise<{ id: string; photos: RoundPhoto[] }>;
  /**
   * Scores the guess for round `round` (1 for the first) and reveals where it was. Retrying a
   * round with the same guess, such as after a dropped connection, gives the same result.
   */
  guess(gameId: string, round: number, guess: LatLng): Promise<RoundRecord>;
}

/**
 * Supabase scores the games when this build has a project, so the answers never reach the
 * browser. A build without one (local dev, CI checks, forks) scores them here from
 * data/locations.json instead. The choice is made at build time: Vite replaces the condition with
 * a constant and drops the other branch, so a Supabase build doesn't contain the locations at all.
 */
export function loadGameServer(): Promise<GameServer> {
  return import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    ? import('./supabaseGames').then((module) => module.supabaseGames)
    : import('./localGames').then((module) => module.localGames);
}
