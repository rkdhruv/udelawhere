import type { RoundRecord } from './game';

/**
 * Playtest guesses: the team's plays, recorded to measure how hard each photo is (#59). Recording is
 * off unless a tester opens the game with `?playtest=<their name>`. Shared by the app, which records
 * and downloads them, and `npm run playtests`, which turns the downloaded files into expected
 * scores, so it imports nothing at runtime.
 */

/** One playtest guess: who made it, at which spot, and how it scored. */
export interface PlaytestGuess {
  player: string;
  locationId: string;
  points: number;
  distanceMeters: number;
  /** When it was made, as an ISO timestamp. With the player and spot, it tells duplicates apart. */
  at: string;
}

/** A downloaded playtest file, as committed to data/playtests/. */
export interface PlaytestFile {
  guesses: PlaytestGuess[];
}

/**
 * What `?playtest=...` asks for: a tester's name (`Dhruv Patel` -> `dhruv-patel`) turns recording
 * on, `off` turns it off, and anything else, or no flag, leaves it as it was.
 */
export function playtestFlag(search: string): string | 'off' | null {
  const value = new URLSearchParams(search).get('playtest');
  if (value === null) return null;
  const name = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name === 'off') return 'off';
  return name.length > 0 && name.length <= 30 ? name : null;
}

/** The playtest guess for a round just played. */
export function playtestGuess(player: string, round: RoundRecord, now = new Date()): PlaytestGuess {
  return {
    player,
    locationId: round.locationId,
    points: round.points,
    distanceMeters: Math.round(round.distanceMeters),
    at: now.toISOString(),
  };
}

const isWhole = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;

function isPlaytestGuess(value: unknown): value is PlaytestGuess {
  if (typeof value !== 'object' || value === null) return false;
  const { player, locationId, points, distanceMeters, at } = value as Partial<PlaytestGuess>;
  return (
    typeof player === 'string' &&
    player !== '' &&
    typeof locationId === 'string' &&
    locationId !== '' &&
    isWhole(points) &&
    isWhole(distanceMeters) &&
    typeof at === 'string' &&
    !Number.isNaN(Date.parse(at))
  );
}

/**
 * Guesses from storage or a playtest file (a list, or `{ guesses: [...] }`). Anything else gives
 * none, and a malformed guess is skipped so it never costs the rest.
 */
export function parseGuesses(saved: unknown): PlaytestGuess[] {
  const list = Array.isArray(saved) ? saved : (saved as Partial<PlaytestFile> | null)?.guesses;
  return Array.isArray(list) ? list.filter(isPlaytestGuess) : [];
}
