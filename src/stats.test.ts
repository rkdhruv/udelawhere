import { describe, expect, it } from 'vitest';
import type { GameRecord } from './history';
import { percent, playerStats, recentTrend, trendChange, type TrendPoint } from './stats';

/** A game of `points.length` rounds, played on day `day` of November 2026. */
function game(points: number[], day = 1): GameRecord {
  return {
    playedAt: new Date(Date.UTC(2026, 10, day)).toISOString(),
    rounds: points.length,
    total: points.reduce((sum, p) => sum + p, 0),
    points,
  };
}

const point = (perRound: number): TrendPoint => ({
  playedAt: '2026-11-01T00:00:00.000Z',
  rounds: 3,
  total: perRound * 3,
  perRound,
});

describe('playerStats', () => {
  it('is empty with no games', () => {
    expect(playerStats([])).toEqual({
      games: 0,
      points: 0,
      roundsPlayed: 0,
      perfectRounds: 0,
      modes: [],
    });
  });

  it('sums each mode, fewest rounds first', () => {
    const stats = playerStats([
      game([1000, 2000, 3000, 4000, 5000]),
      game([5000, 5000, 0]),
      game([1000, 1000, 1000]),
    ]);

    expect(stats.modes).toEqual([
      {
        rounds: 3,
        games: 2,
        averageTotal: 6500,
        bestTotal: 10000,
        perfectRounds: 2,
        roundsPlayed: 6,
      },
      {
        rounds: 5,
        games: 1,
        averageTotal: 15000,
        bestTotal: 15000,
        perfectRounds: 1,
        roundsPlayed: 5,
      },
    ]);
    expect(stats).toMatchObject({ games: 3, points: 28000, roundsPlayed: 11, perfectRounds: 3 });
  });

  it('counts games dropped from history, keeping the best from history', () => {
    const stats = playerStats([game([5000, 5000, 5000])], {
      3: { games: 3, points: 3000, perfectRounds: 0 },
    });

    expect(stats.modes).toEqual([
      {
        rounds: 3,
        games: 4,
        averageTotal: 4500,
        bestTotal: 15000,
        perfectRounds: 3,
        roundsPlayed: 12,
      },
    ]);
  });

  it('rounds the average to whole points', () => {
    const stats = playerStats([game([1, 0, 0]), game([1, 1, 0])]);
    expect(stats.modes[0].averageTotal).toBe(2);
  });
});

describe('percent', () => {
  it('rounds to a whole percentage', () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(2, 3)).toBe(67);
  });

  it('is 0 when there is nothing to divide by', () => {
    expect(percent(0, 0)).toBe(0);
  });
});

describe('recentTrend', () => {
  it('takes the latest games, oldest first, as points per round', () => {
    const history = [game([100, 100, 100], 1), game([300, 300, 300, 300, 301], 2)];
    expect(recentTrend(history)).toEqual([
      { playedAt: history[0].playedAt, rounds: 3, total: 300, perRound: 100 },
      { playedAt: history[1].playedAt, rounds: 5, total: 1501, perRound: 300 },
    ]);
  });

  it('stops at the count', () => {
    const history = Array.from({ length: 25 }, (_, i) => game([i, i, i], i + 1));
    const trend = recentTrend(history);
    expect(trend).toHaveLength(20);
    expect(trend[0].perRound).toBe(5);
    expect(trend.at(-1)!.perRound).toBe(24);
  });
});

describe('trendChange', () => {
  it('compares the newer half with the older half', () => {
    expect(trendChange([100, 200, 300, 400].map(point))).toEqual({
      games: 2,
      earlier: 150,
      recent: 350,
    });
  });

  it('leaves out the middle game of an odd count', () => {
    expect(trendChange([100, 200, 9999, 300, 400].map(point))).toEqual({
      games: 2,
      earlier: 150,
      recent: 350,
    });
  });

  it('needs at least 4 games', () => {
    expect(trendChange([100, 200, 300].map(point))).toBeUndefined();
  });
});
