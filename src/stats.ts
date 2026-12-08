import {
  addToTotals,
  bestGame,
  type DroppedTotals,
  type GameRecord,
  type History,
} from './history';

/** A player's numbers for one mode (rounds per game). */
export interface ModeStats {
  rounds: number;
  games: number;
  /** Mean game total, rounded to whole points. */
  averageTotal: number;
  bestTotal: number;
  /** Rounds that scored full points, and all rounds played, in this mode. */
  perfectRounds: number;
  roundsPlayed: number;
}

/** Every game the player has finished in this browser, summed up. */
export interface PlayerStats {
  games: number;
  /** Sum of every game's total. */
  points: number;
  roundsPlayed: number;
  perfectRounds: number;
  /** One entry per mode played, fewest rounds first. */
  modes: ModeStats[];
}

/**
 * Stats over every game: the kept `history` plus the `dropped` totals of games that history no
 * longer holds. Bests come from history alone, which never drops a mode's best.
 */
export function playerStats(history: History, dropped: DroppedTotals = {}): PlayerStats {
  const totals = addToTotals(dropped, history);
  const modes = Object.entries(totals)
    .map(([key, mode]) => {
      const rounds = Number(key);
      return {
        rounds,
        games: mode!.games,
        averageTotal: Math.round(mode!.points / mode!.games),
        bestTotal: bestGame(history, rounds)?.total ?? 0,
        perfectRounds: mode!.perfectRounds,
        roundsPlayed: mode!.games * rounds,
      };
    })
    .filter((mode) => mode.games > 0)
    .sort((a, b) => a.rounds - b.rounds);

  const sum = (pick: (mode: ModeStats) => number) => modes.reduce((n, mode) => n + pick(mode), 0);
  return {
    games: sum((mode) => mode.games),
    points: Object.values(totals).reduce((n, mode) => n + mode!.points, 0),
    roundsPlayed: sum((mode) => mode.roundsPlayed),
    perfectRounds: sum((mode) => mode.perfectRounds),
    modes,
  };
}

/** Share of `part` in `whole`, as a whole percentage. 0 when there is no whole. */
export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** One game on the trend chart. */
export interface TrendPoint {
  playedAt: string;
  rounds: number;
  total: number;
  /**
   * Mean points per round, rounded. The chart plots this rather than the total, so games of 3, 5,
   * and 10 rounds share one 0 to 5,000 scale.
   */
  perRound: number;
}

/** Games on the trend chart. */
export const TREND_GAMES = 20;

/** The latest `count` games, oldest first, for the trend chart. */
export function recentTrend(history: History, count = TREND_GAMES): TrendPoint[] {
  return history.slice(-count).map((game: GameRecord) => ({
    playedAt: game.playedAt,
    rounds: game.rounds,
    total: game.total,
    perRound: Math.round(game.total / game.rounds),
  }));
}

/** How the newer half of the trend compares with the older half, in points per round. */
export interface TrendChange {
  /** Games in each half. */
  games: number;
  recent: number;
  earlier: number;
}

/**
 * The mean points per round of the newer half of `points` against the older half, or undefined
 * with fewer than 4 games, too few to call a trend. With an odd count the middle game is left out.
 */
export function trendChange(points: readonly TrendPoint[]): TrendChange | undefined {
  const games = Math.floor(points.length / 2);
  if (games < 2) return undefined;
  const mean = (half: readonly TrendPoint[]) =>
    Math.round(half.reduce((sum, point) => sum + point.perRound, 0) / half.length);
  return {
    games,
    earlier: mean(points.slice(0, games)),
    recent: mean(points.slice(-games)),
  };
}
