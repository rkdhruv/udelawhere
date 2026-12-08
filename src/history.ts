import { DEFAULT_DIFFICULTY, DIFFICULTIES, isDifficulty, type Difficulty } from './difficulty';
import { totalPoints } from './game';
import type { Game } from './gameState';
import { MAX_POINTS } from './scoring';

/** One finished game, as remembered in this browser. */
export interface GameRecord {
  /** When the last guess was made, as an ISO timestamp. */
  playedAt: string;
  /** Rounds played. With the difficulty, the game's mode: bests are kept per mode. */
  rounds: number;
  total: number;
  /** Points per round, in play order. */
  points: number[];
  /** Which spots it picked from (#69). Games from before difficulties were Mixed. */
  difficulty: Difficulty;
}

/** What bests are kept per: a game of 5 Easy rounds is never compared with 5 Mixed ones. */
export type Mode = Pick<GameRecord, 'rounds' | 'difficulty'>;

const inMode = (mode: Mode) => (game: GameRecord) =>
  game.rounds === mode.rounds && game.difficulty === mode.difficulty;

/** Every remembered game, oldest first. */
export type History = GameRecord[];

/** Games kept. Past this the oldest go, except a mode's best and perfect games, always kept. */
export const MAX_GAMES = 50;

/** The record of a finished game. */
export function gameRecord(game: Game, now = new Date()): GameRecord {
  return {
    playedAt: now.toISOString(),
    rounds: game.rounds.length,
    total: totalPoints(game.rounds),
    points: game.rounds.map((round) => round.points),
    difficulty: game.difficulty,
  };
}

const isPoints = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_POINTS;

/** A game record, or null if it isn't one. A game saved before difficulties existed was Mixed. */
function parseGameRecord(value: unknown): GameRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const { playedAt, rounds, total, points, difficulty } = value as Partial<GameRecord>;
  if (difficulty !== undefined && !isDifficulty(difficulty)) return null;
  const valid =
    typeof playedAt === 'string' &&
    !Number.isNaN(Date.parse(playedAt)) &&
    Number.isInteger(rounds) &&
    rounds! > 0 &&
    Array.isArray(points) &&
    points.length === rounds &&
    points.every(isPoints) &&
    total === points.reduce((sum, p) => sum + p, 0);
  return valid
    ? { playedAt, rounds: rounds!, total, points, difficulty: difficulty ?? DEFAULT_DIFFICULTY }
    : null;
}

/**
 * History from storage. Anything that isn't a list gives an empty history, and a malformed game (an
 * older build, or a hand-edited value) is skipped so it never costs the player the rest.
 */
export function parseHistory(saved: unknown): History {
  if (!Array.isArray(saved)) return [];
  return saved.map(parseGameRecord).filter((game): game is GameRecord => game !== null);
}

/** The best game of a mode, or undefined if none has been played. Ties go to the earliest. */
export function bestGame(history: History, mode: Mode): GameRecord | undefined {
  return history
    .filter(inMode(mode))
    .reduce<GameRecord | undefined>(
      (best, game) => (best && best.total >= game.total ? best : game),
      undefined,
    );
}

/** The best game of each mode played: fewest rounds first, then Easy, Mixed, Hard. */
export function bestGames(history: History): GameRecord[] {
  const modeKey = (game: Mode) =>
    game.rounds * DIFFICULTIES.length + DIFFICULTIES.indexOf(game.difficulty);
  const modes = new Map(history.map((game) => [modeKey(game), game]));
  return [...modes.keys()].sort((a, b) => a - b).map((key) => bestGame(history, modes.get(key)!)!);
}

/** The latest games, newest first. */
export function recentGames(history: History, count = 5): GameRecord[] {
  return history.slice(-count).reverse();
}

/** A game where every round scored full points. */
export function isPerfect(game: GameRecord): boolean {
  return game.points.every((points) => points === MAX_POINTS);
}

/** How many perfect games the player has had in a mode. */
export function perfectGames(history: History, mode: Mode): number {
  return history.filter((game) => inMode(mode)(game) && isPerfect(game)).length;
}

/**
 * Adds a game, dropping the oldest past MAX_GAMES. Never drops a mode's best, or a perfect game,
 * so neither the bests nor the perfect-game counts ever go down.
 */
export function addGame(history: History, game: GameRecord): History {
  return trimHistory([...history, game]);
}

/** Drops the oldest games past MAX_GAMES, keeping every mode's best and every perfect game. */
function trimHistory(history: History): History {
  const next = [...history];
  const keep = new Set([...bestGames(next), ...next.filter(isPerfect)]);
  while (next.length > MAX_GAMES) {
    const oldest = next.findIndex((record) => !keep.has(record));
    if (oldest === -1) break;
    next.splice(oldest, 1);
  }
  return next;
}

/**
 * What tells one game from another: when it ended, to the millisecond, written the same way
 * whether it came from this browser or back from Supabase. One player can't finish two games at
 * the same moment.
 */
export function gameKey({ playedAt }: Pick<GameRecord, 'playedAt'>): string {
  return new Date(playedAt).toISOString();
}

/**
 * Two histories as one, such as this browser's and the account's: each game once, oldest first,
 * trimmed by the same rules as addGame.
 */
export function mergeHistories(a: History, b: History): History {
  const byKey = new Map<string, GameRecord>();
  for (const game of [...a, ...b]) {
    if (!byKey.has(gameKey(game))) byKey.set(gameKey(game), { ...game, playedAt: gameKey(game) });
  }
  const merged = [...byKey.values()].sort((x, y) => x.playedAt.localeCompare(y.playedAt));
  return trimHistory(merged);
}

/** A row of the `game_history` table, as Supabase returns it (the player aside). */
export interface GameHistoryRow {
  played_at: string;
  rounds: number;
  points: number[];
  difficulty: string;
}

/** The row a game is saved as. The total isn't stored: it's always the sum of the points. */
export function historyRow({ playedAt, rounds, points, difficulty }: GameRecord): GameHistoryRow {
  return { played_at: gameKey({ playedAt }), rounds, points, difficulty };
}

/** Games from their rows, oldest first, skipping any that aren't valid in this build. */
export function parseHistoryRows(rows: readonly GameHistoryRow[]): History {
  return mergeHistories(
    parseHistory(
      rows.map((row) => ({
        playedAt: typeof row.played_at === 'string' ? row.played_at : '',
        rounds: row.rounds,
        total: Array.isArray(row.points) ? row.points.reduce((sum, p) => sum + p, 0) : NaN,
        points: row.points,
        difficulty: row.difficulty,
      })),
    ),
    [],
  );
}

/**
 * Where a signed-in player's games are kept (#67): Supabase's `game_history` table in the app, an
 * in-memory stand-in in tests. Only the player can read or change their own games, and none of
 * them count on the leaderboard, since the browser reported them.
 */
export interface GameHistoryStore {
  /** Every game saved to the account. */
  list(userId: string): Promise<History>;
  /** Saves games, skipping any already saved, so sending one twice is harmless. */
  add(userId: string, games: History): Promise<void>;
  /** Deletes every game saved to the account. */
  clear(userId: string): Promise<void>;
}

/** What the summary says about the score, comparing the latest game with earlier ones. */
export interface BestStatus {
  /** It beat every earlier game of its mode, and there was at least one. */
  isNewBest: boolean;
  /** The best of its mode before it, if any. */
  previousBest?: number;
}

/** Whether the newest game in `history` set a personal best for its mode. */
export function bestStatus(history: History): BestStatus {
  const latest = history.at(-1);
  if (!latest) return { isNewBest: false };
  const previousBest = bestGame(history.slice(0, -1), latest)?.total;
  return {
    isNewBest: previousBest !== undefined && latest.total > previousBest,
    previousBest,
  };
}

/** Where a guest's games are kept in this browser. */
export const GUEST_HISTORY_KEY = 'udelawhere-history';

/** Reads a value saved with writeStored. Null when nothing is there or storage is unavailable. */
export function readStored(key: string): unknown {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

/** Saves a value in localStorage, or removes it if null. Never throws. */
export function writeStored(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The game still counted; it just isn't remembered here.
  }
}

/** A guest's games in this browser. Empty when storage is unavailable, as in private browsing. */
export function loadHistory(): History {
  return parseHistory(readStored(GUEST_HISTORY_KEY));
}

export function saveHistory(history: History) {
  writeStored(GUEST_HISTORY_KEY, history.length > 0 ? history : null);
}
