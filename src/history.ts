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

const STORAGE_KEY = 'udelawhere-history';

/** This browser's games. Empty when storage is unavailable, such as in private browsing. */
export function loadHistory(): History {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return parseHistory(saved ? JSON.parse(saved) : null);
  } catch {
    return [];
  }
}

function saveHistory(history: History) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    // The game still counted; it just isn't remembered.
  }
}

/** Remembers a finished game. */
export function recordFinishedGame(game: Game, now = new Date()) {
  saveHistory(addGame(loadHistory(), gameRecord(game, now)));
}

export function clearHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing could have been saved either.
  }
}
