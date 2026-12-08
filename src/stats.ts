import { DIFFICULTIES } from './difficulty';
import { MAX_GAMES, bestGame, type GameRecord, type History, type Mode } from './history';
import { MAX_POINTS } from './scoring';

/** A player's numbers for one mode: a number of rounds at a difficulty. */
export interface ModeStats extends Mode {
  games: number;
  /** Mean game total, rounded to whole points. */
  averageTotal: number;
  bestTotal: number;
  /** Rounds that scored full points, and all rounds played, in this mode. */
  perfectRounds: number;
  roundsPlayed: number;
}

/** A player's games, summed up. */
export interface PlayerStats {
  games: number;
  /** Sum of every game's total. */
  points: number;
  roundsPlayed: number;
  perfectRounds: number;
  /** One entry per mode played: fewest rounds first, then Easy, Mixed, Hard, as on Home. */
  modes: ModeStats[];
  /**
   * Whether history is full, so older games have dropped out of these numbers. History keeps the
   * latest MAX_GAMES games, plus every mode's best and every perfect game.
   */
  capped: boolean;
}

const perfectIn = (game: GameRecord) => game.points.filter((p) => p === MAX_POINTS).length;

/** Stats over the games in `history`, the same games Home shows. */
export function playerStats(history: History): PlayerStats {
  const byMode = new Map<string, GameRecord[]>();
  for (const game of history) {
    const key = `${game.rounds}-${game.difficulty}`;
    byMode.set(key, [...(byMode.get(key) ?? []), game]);
  }
  const order = (mode: Mode) =>
    mode.rounds * DIFFICULTIES.length + DIFFICULTIES.indexOf(mode.difficulty);
  const modes = [...byMode.values()]
    .map((games): ModeStats => {
      const { rounds, difficulty } = games[0];
      const points = games.reduce((sum, game) => sum + game.total, 0);
      return {
        rounds,
        difficulty,
        games: games.length,
        averageTotal: Math.round(points / games.length),
        bestTotal: bestGame(games, { rounds, difficulty })!.total,
        perfectRounds: games.reduce((sum, game) => sum + perfectIn(game), 0),
        roundsPlayed: games.length * rounds,
      };
    })
    .sort((a, b) => order(a) - order(b));

  const sum = (pick: (mode: ModeStats) => number) => modes.reduce((n, mode) => n + pick(mode), 0);
  return {
    games: history.length,
    points: history.reduce((n, game) => n + game.total, 0),
    roundsPlayed: sum((mode) => mode.roundsPlayed),
    perfectRounds: sum((mode) => mode.perfectRounds),
    modes,
    capped: history.length >= MAX_GAMES,
  };
}

/** Share of `part` in `whole`, as a whole percentage. 0 when there is no whole. */
export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** One game on the trend chart. */
export interface TrendPoint extends Mode {
  playedAt: string;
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
  return history.slice(-count).map((game) => ({
    playedAt: game.playedAt,
    rounds: game.rounds,
    difficulty: game.difficulty,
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
