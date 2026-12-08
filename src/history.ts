import { totalPoints } from './game';
import type { Game } from './gameState';
import { MAX_POINTS } from './scoring';

/** One finished game, as remembered in this browser. */
export interface GameRecord {
  /** When the last guess was made, as an ISO timestamp. */
  playedAt: string;
  /** Rounds played, which is the game's mode: bests are kept per mode. */
  rounds: number;
  total: number;
  /** Points per round, in play order. */
  points: number[];
}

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
  };
}

const isPoints = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_POINTS;

function isGameRecord(value: unknown): value is GameRecord {
  if (typeof value !== 'object' || value === null) return false;
  const { playedAt, rounds, total, points } = value as Partial<GameRecord>;
  return (
    typeof playedAt === 'string' &&
    !Number.isNaN(Date.parse(playedAt)) &&
    Number.isInteger(rounds) &&
    rounds! > 0 &&
    Array.isArray(points) &&
    points.length === rounds &&
    points.every(isPoints) &&
    total === points.reduce((sum, p) => sum + p, 0)
  );
}

/**
 * History from storage. Anything that isn't a list gives an empty history, and a malformed game (an
 * older build, or a hand-edited value) is skipped so it never costs the player the rest.
 */
export function parseHistory(saved: unknown): History {
  return Array.isArray(saved) ? saved.filter(isGameRecord) : [];
}

/** The best game of a mode, or undefined if none has been played. Ties go to the earliest. */
export function bestGame(history: History, rounds: number): GameRecord | undefined {
  return history
    .filter((game) => game.rounds === rounds)
    .reduce<GameRecord | undefined>(
      (best, game) => (best && best.total >= game.total ? best : game),
      undefined,
    );
}

/** The best game of each mode played, fewest rounds first. */
export function bestGames(history: History): GameRecord[] {
  const modes = [...new Set(history.map((game) => game.rounds))].sort((a, b) => a - b);
  return modes.map((rounds) => bestGame(history, rounds)!);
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
export function perfectGames(history: History, rounds: number): number {
  return history.filter((game) => game.rounds === rounds && isPerfect(game)).length;
}

/**
 * Adds a game, dropping the oldest past MAX_GAMES. Never drops a mode's best, or a perfect game,
 * so neither the bests nor the perfect-game counts ever go down.
 */
export function addGame(history: History, game: GameRecord): History {
  const next = [...history, game];
  const keep = new Set([...bestGames(next), ...next.filter(isPerfect)]);
  while (next.length > MAX_GAMES) {
    const oldest = next.findIndex((record) => !keep.has(record));
    if (oldest === -1) break;
    next.splice(oldest, 1);
  }
  return next;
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
  const previousBest = bestGame(history.slice(0, -1), latest.rounds)?.total;
  return {
    isNewBest: previousBest !== undefined && latest.total > previousBest,
    previousBest,
  };
}

/**
 * What the games dropped from history (past MAX_GAMES) added up to, per mode, so stats can still
 * count every game: lifetime stats are the kept history plus these. Keyed by rounds per game.
 */
export type DroppedTotals = Partial<Record<number, ModeTotals>>;

/** Sums over a mode's games. */
export interface ModeTotals {
  games: number;
  /** Sum of the games' totals. */
  points: number;
  /** Rounds that scored full points. */
  perfectRounds: number;
}

/** `totals` with `games` added in. */
export function addToTotals(totals: DroppedTotals, games: readonly GameRecord[]): DroppedTotals {
  const next = { ...totals };
  for (const game of games) {
    const mode = next[game.rounds] ?? { games: 0, points: 0, perfectRounds: 0 };
    next[game.rounds] = {
      games: mode.games + 1,
      points: mode.points + game.total,
      perfectRounds:
        mode.perfectRounds + game.points.filter((points) => points === MAX_POINTS).length,
    };
  }
  return next;
}

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;

function isModeTotals(value: unknown, rounds: number): value is ModeTotals {
  if (typeof value !== 'object' || value === null) return false;
  const { games, points, perfectRounds } = value as Partial<ModeTotals>;
  return (
    isCount(games) &&
    isCount(points) &&
    points <= games * rounds * MAX_POINTS &&
    isCount(perfectRounds) &&
    perfectRounds <= games * rounds
  );
}

/** Dropped totals from storage, skipping any mode that doesn't add up. */
export function parseDroppedTotals(saved: unknown): DroppedTotals {
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return {};
  const totals: DroppedTotals = {};
  for (const [key, value] of Object.entries(saved)) {
    const rounds = Number(key);
    if (Number.isInteger(rounds) && rounds > 0 && isModeTotals(value, rounds)) {
      totals[rounds] = {
        games: value.games,
        points: value.points,
        perfectRounds: value.perfectRounds,
      };
    }
  }
  return totals;
}

const STORAGE_KEY = 'udelawhere-history';
const DROPPED_KEY = 'udelawhere-history-dropped';

/** This browser's games. Empty when storage is unavailable, such as in private browsing. */
export function loadHistory(): History {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return parseHistory(saved ? JSON.parse(saved) : null);
  } catch {
    return [];
  }
}

/** What this browser's dropped games added up to. Empty when none were dropped, or no storage. */
export function loadDroppedTotals(): DroppedTotals {
  try {
    const saved = localStorage.getItem(DROPPED_KEY);
    return parseDroppedTotals(saved ? JSON.parse(saved) : null);
  } catch {
    return {};
  }
}

function saveDroppedTotals(totals: DroppedTotals) {
  try {
    localStorage.setItem(DROPPED_KEY, JSON.stringify(totals));
  } catch {
    // Stats will undercount the dropped games; nothing else depends on them.
  }
}

function saveHistory(history: History) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    // The game still counted; it just isn't remembered.
  }
}

/**
 * Remembers a finished game. Any games that drop out of history to make room are added to the
 * dropped totals first, so stats keep counting them. Only games finished here go through this; a
 * history merged in from elsewhere (#67) should not, or its drops would be counted twice.
 */
export function recordFinishedGame(game: Game, now = new Date()) {
  const history = loadHistory();
  const record = gameRecord(game, now);
  const next = addGame(history, record);
  const dropped = [...history, record].filter((kept) => !next.includes(kept));
  if (dropped.length > 0) saveDroppedTotals(addToTotals(loadDroppedTotals(), dropped));
  saveHistory(next);
}

/** Forgets every game, and the totals of the ones already dropped. */
export function clearHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(DROPPED_KEY);
  } catch {
    // Nothing could have been saved either.
  }
}
