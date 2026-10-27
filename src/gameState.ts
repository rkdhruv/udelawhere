import type { RoundRecord } from './game';
import type { CampusLocation } from './locations';
import { scoreGuess, type LatLng } from './scoring';

/** Rounds in a game, or fewer if there are not that many locations to pick from. */
export const ROUNDS_PER_GAME = 5;

/** A game in progress, or one that has just finished. */
export interface Game {
  /** One location per round, in play order, with no repeats. */
  locations: CampusLocation[];
  /** Finished rounds, in play order. The round being played is the next one. */
  rounds: RoundRecord[];
  /** For a daily challenge, its day as YYYY-MM-DD (see `src/daily.ts`). */
  daily?: string;
}

/** What is saved across a page refresh: enough to replay the game, and nothing derived. */
export interface SavedGame {
  locationIds: string[];
  guesses: LatLng[];
  daily?: string;
}

/** Starts a game on `rounds` different locations, picked at random. */
export function newGame(
  from: readonly CampusLocation[],
  rounds = ROUNDS_PER_GAME,
  random = Math.random,
): Game {
  // The first steps of a Fisher-Yates shuffle: each pick is uniform over the locations left.
  const pool = [...from];
  const count = Math.min(rounds, pool.length);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return { locations: pool.slice(0, count), rounds: [] };
}

/** Where the round being played was taken, or undefined once every round is played. */
export function currentLocation(game: Game): CampusLocation | undefined {
  return game.locations[game.rounds.length];
}

export function isFinished(game: Game): boolean {
  return game.rounds.length >= game.locations.length;
}

/** Scores a guess at the current location and moves on to the next round. */
export function recordGuess(game: Game, guess: LatLng): Game {
  const location = currentLocation(game);
  if (!location) return game;
  const actual = { lat: location.lat, lng: location.lng };
  const round: RoundRecord = {
    locationId: location.id,
    locationName: location.name,
    guess,
    actual,
    ...scoreGuess(guess, actual),
  };
  return { ...game, rounds: [...game.rounds, round] };
}

export function saveGame(game: Game): SavedGame {
  return {
    locationIds: game.locations.map((location) => location.id),
    guesses: game.rounds.map((round) => round.guess),
    ...(game.daily !== undefined && { daily: game.daily }),
  };
}

const isLatLng = (value: unknown): value is LatLng =>
  typeof value === 'object' &&
  value !== null &&
  Number.isFinite((value as LatLng).lat) &&
  Number.isFinite((value as LatLng).lng);

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * Rebuilds a saved game by replaying its guesses against today's locations and scoring. Returns
 * null if it is malformed or names a location that no longer exists.
 */
export function loadGame(saved: unknown, from: readonly CampusLocation[]): Game | null {
  if (typeof saved !== 'object' || saved === null) return null;
  const { locationIds, guesses, daily } = saved as Partial<SavedGame>;
  if (!Array.isArray(locationIds) || locationIds.length === 0) return null;
  if (new Set(locationIds).size !== locationIds.length) return null;
  if (!Array.isArray(guesses) || guesses.length > locationIds.length) return null;
  if (!guesses.every(isLatLng)) return null;
  if (daily !== undefined && !isDay(daily)) return null;

  const locations = locationIds.map((id) => from.find((location) => location.id === id));
  if (locations.some((location) => location === undefined)) return null;

  const start: Game = {
    locations: locations as CampusLocation[],
    rounds: [],
    ...(daily !== undefined && { daily }),
  };
  return guesses.reduce(recordGuess, start);
}
