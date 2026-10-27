/**
 * The daily challenge: the same locations, in the same order, for everyone on a given day. They
 * are picked from the date alone, so no server is needed to agree on them.
 */
import { loadGame, newGame, type Game } from './gameState';
import type { CampusLocation } from './locations';

/**
 * Rounds in the daily challenge, whatever the player's own setting, so scores compare. Fewer if
 * there are not that many locations.
 */
export const DAILY_ROUNDS = 5;

/** The challenge changes at midnight campus time. */
export const DAILY_TIME_ZONE = 'America/New_York';

const CAMPUS_DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: DAILY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The date on campus at `now`, as YYYY-MM-DD: the day whose challenge is on. */
export function dailyDate(now = new Date()): string {
  const parts = Object.fromEntries(
    CAMPUS_DATE.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * A stand-in for Math.random that gives the same numbers for the same seed in every browser:
 * mulberry32, started from an FNV-1a hash of the seed.
 */
export function seededRandom(seed: string): () => number {
  let state = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    state = Math.imul(state ^ seed.charCodeAt(i), 0x01000193);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** The daily challenge for `date` (YYYY-MM-DD), not yet played. */
export function dailyGame(from: readonly CampusLocation[], date: string): Game {
  // Sorted, so the pick depends on which locations there are, not on their order in the file. By
  // code unit rather than localeCompare, whose order can differ between browsers.
  const pool = [...from].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { ...newGame(pool, DAILY_ROUNDS, seededRandom(`udelawhere daily ${date}`)), daily: date };
}

/**
 * Today's challenge for this player: the one in `saved` if they already started it today, finished
 * or not, so it can't be replayed for a better score; otherwise a new one.
 */
export function todaysChallenge(
  saved: unknown,
  from: readonly CampusLocation[],
  today: string,
): Game {
  const game = loadGame(saved, from);
  return game?.daily === today ? game : dailyGame(from, today);
}
