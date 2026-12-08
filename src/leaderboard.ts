import { accessToken } from './account';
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
