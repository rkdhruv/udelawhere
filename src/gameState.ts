import { DEFAULT_DIFFICULTY, isDifficulty, type Difficulty } from './difficulty';
import type { RoundRecord } from './game';
import type { TileLevel } from './photoPaths';

/** Rounds in a game, or fewer if there are not that many locations to pick from. */
export const ROUNDS_PER_GAME = 5;

/**
 * What a player gets of a round before guessing: the photo to look around, and nothing that says
 * where it was taken (#31).
 */
export interface RoundPhoto {
  /** Photo path relative to the app root, a random name such as `photos/1f86e5b3627f5b11.jpg`. */
  image: string;
  /** Compass bearing of the photo's centre, in degrees clockwise from true north, or null. */
  heading: number | null;
  /** Tile levels for photos wider than the web copy, from data/tiles.json, or null. */
  tiles: TileLevel[] | null;
}

/** A game in progress, or one that has just finished. */
export interface Game {
  /** The game server's id for it, which scores its guesses (see gameServer.ts). */
  id: string;
  /** One photo per round, in play order. */
  photos: RoundPhoto[];
  /** Finished rounds, in play order, each with its answer. The round being played is the next. */
  rounds: RoundRecord[];
  /** Which spots it picked from (#69). */
  difficulty: Difficulty;
}

/** The photo of the round being played, or undefined once every round is played. */
export function currentPhoto(game: Game): RoundPhoto | undefined {
  return game.photos[game.rounds.length];
}

export function isFinished(game: Game): boolean {
  return game.rounds.length >= game.photos.length;
}

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isLatLng = (value: unknown) =>
  typeof value === 'object' &&
  value !== null &&
  isNumber((value as { lat?: unknown }).lat) &&
  isNumber((value as { lng?: unknown }).lng);

function isTileLevel(value: unknown): value is TileLevel {
  const { width, cols, rows } = (value ?? {}) as Partial<TileLevel>;
  return [width, cols, rows].every((n) => Number.isInteger(n) && (n as number) > 0);
}

/** Whether `value` is a round photo, as the game server or storage gives one. */
export function isRoundPhoto(value: unknown): value is RoundPhoto {
  if (typeof value !== 'object' || value === null) return false;
  const { image, heading, tiles } = value as Partial<RoundPhoto>;
  return (
    typeof image === 'string' &&
    image !== '' &&
    (heading === null || isNumber(heading)) &&
    (tiles === null || (Array.isArray(tiles) && tiles.length > 0 && tiles.every(isTileLevel)))
  );
}

/** Whether `value` is a played round, as the game server or storage gives one. */
export function isRoundRecord(value: unknown): value is RoundRecord {
  if (typeof value !== 'object' || value === null) return false;
  const round = value as Partial<RoundRecord>;
  return (
    typeof round.locationId === 'string' &&
    typeof round.locationName === 'string' &&
    isLatLng(round.guess) &&
    isLatLng(round.actual) &&
    isNumber(round.distanceMeters) &&
    round.distanceMeters >= 0 &&
    Number.isInteger(round.points) &&
    round.points! >= 0
  );
}

/**
 * A game saved for a page refresh, or null if it is malformed, such as one from an older build.
 * Saved whole, since the browser can't rebuild the answers from anything else.
 */
export function parseGame(saved: unknown): Game | null {
  if (typeof saved !== 'object' || saved === null) return null;
  const { id, photos, rounds, difficulty } = saved as Partial<Game>;
  const valid =
    typeof id === 'string' &&
    id !== '' &&
    Array.isArray(photos) &&
    photos.length > 0 &&
    photos.every(isRoundPhoto) &&
    Array.isArray(rounds) &&
    rounds.length <= photos.length &&
    rounds.every(isRoundRecord);
  // A game saved before difficulties existed was Mixed.
  return valid
    ? { id, photos, rounds, difficulty: isDifficulty(difficulty) ? difficulty : DEFAULT_DIFFICULTY }
    : null;
}
