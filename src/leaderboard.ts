import { accessToken } from './account';
import type { Difficulty } from './difficulty';
import { DEFAULT_SETTINGS, ROUND_CHOICES } from './settings';
import { callFunction } from './supabaseFunctions';

/**
 * The leaderboard (#58): each signed-in player's best game for 3, 5, or 10 rounds, as ranked by
 * leaderboard() in supabase/migrations/20261117000001_leaderboard.sql. For the Leaderboard screen
 * (#60).
 */

export interface LeaderboardEntry {
  /** 1 for the best; players with equal totals share a rank. */
  rank: number;
  displayName: string;
  total: number;
  /** When the player first reached this total, as an ISO timestamp. */
  finishedAt: string;
  /** Whether this is the signed-in player viewing the board. */
  isYou: boolean;
}

/** Whether this build has a leaderboard to show: only with a Supabase project. */
export const hasLeaderboard = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

interface Row {
  rank: number;
  display_name: string;
  total: number;
  finished_at: string;
  is_you: boolean;
}

function isRow(value: unknown): value is Row {
  const row = (value ?? {}) as Partial<Row>;
  return (
    Number.isInteger(row.rank) &&
    typeof row.display_name === 'string' &&
    Number.isInteger(row.total) &&
    typeof row.finished_at === 'string' &&
    typeof row.is_you === 'boolean'
  );
}

/** The top `limit` (up to 100) players for games of `rounds` rounds, best first. */
export async function fetchLeaderboard(rounds: number, limit = 20): Promise<LeaderboardEntry[]> {
  const rows = await callFunction(
    'leaderboard',
    { round_count: rounds, max_rows: limit },
    await accessToken(),
  );
  if (!Array.isArray(rows) || !rows.every(isRow)) {
    throw new Error('leaderboard gave an unexpected reply');
  }
  return rows.map((row) => ({
    rank: row.rank,
    displayName: row.display_name,
    total: row.total,
    finishedAt: row.finished_at,
    isYou: row.is_you,
  }));
}

/** How many players the Leaderboard screen lists for each round count. */
export const LEADERBOARD_SIZE = 50;

/**
 * How often an open Leaderboard screen fetches again, so a board left up on a screen (such as at
 * the showcase) picks up new scores without anyone touching it.
 */
export const LEADERBOARD_REFRESH_MS = 30_000;

/** Round counts with a board: the settings screen's choices. */
export const LEADERBOARD_ROUNDS: readonly number[] = ROUND_CHOICES;

/**
 * The board to open: `?rounds=` in the link if it names one (the summary links to its own game's),
 * else the rounds the player last chose, else 5.
 */
export function boardRounds(search: string, remembered: number): number {
  const asked = Number(new URLSearchParams(search).get('rounds'));
  if (LEADERBOARD_ROUNDS.includes(asked)) return asked;
  return LEADERBOARD_ROUNDS.includes(remembered) ? remembered : DEFAULT_SETTINGS.rounds;
}

/** What the screen shows for one round count. */
export type Board =
  | { status: 'loading' }
  | { status: 'ready'; entries: LeaderboardEntry[] }
  /** `entries` are from the last fetch that worked, kept on screen when a refresh fails. */
  | { status: 'failed'; entries?: LeaderboardEntry[] };

export type BoardAction =
  /** Fetching again by hand, after a failure. Background refreshes keep what's shown. */
  { type: 'retry' } | { type: 'loaded'; entries: LeaderboardEntry[] } | { type: 'failed' };

export const LOADING: Board = { status: 'loading' };

export function boardStep(board: Board, action: BoardAction): Board {
  switch (action.type) {
    case 'retry':
      return LOADING;
    case 'loaded':
      return { status: 'ready', entries: action.entries };
    case 'failed':
      return {
        status: 'failed',
        entries: board.status === 'loading' ? undefined : board.entries,
      };
  }
}

/** The medal class for the top three ranks, for their color on the board. */
export function medal(rank: number): 'gold' | 'silver' | 'bronze' | undefined {
  return (['gold', 'silver', 'bronze'] as const)[rank - 1];
}

/**
 * What the summary tells a player whose game won't go on the leaderboard, or undefined if it will
 * (a signed-in player's Mixed game of 3, 5, or 10 rounds).
 */
export function boardNote(
  rounds: number,
  difficulty: Difficulty,
  signedIn: boolean,
): string | undefined {
  if (difficulty !== 'mixed') return 'Only Mixed games go on the leaderboard.';
  if (!LEADERBOARD_ROUNDS.includes(rounds)) return undefined;
  if (!signedIn)
    return 'Sign in on the home screen before your next game to get on the leaderboard.';
  return undefined;
}
