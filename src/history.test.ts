import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoundRecord } from './game';
import {
  MAX_GAMES,
  addGame,
  addToTotals,
  bestGame,
  bestGames,
  bestStatus,
  clearHistory,
  gameRecord,
  isPerfect,
  loadDroppedTotals,
  loadHistory,
  parseDroppedTotals,
  parseHistory,
  perfectGames,
  recentGames,
  recordFinishedGame,
  type GameRecord,
} from './history';

/** A game of `points.length` rounds, played on day `day` of October 2026. */
function game(points: number[], day = 1): GameRecord {
  return {
    playedAt: new Date(Date.UTC(2026, 9, day)).toISOString(),
    rounds: points.length,
    total: points.reduce((sum, p) => sum + p, 0),
    points,
  };
}

function round(points: number): RoundRecord {
  const spot = { lat: 39.68, lng: -75.75 };
  return {
    locationId: `spot-${points}`,
    locationName: 'Spot',
    guess: spot,
    actual: spot,
    distanceMeters: 0,
    points,
  };
}

/** A localStorage stand-in backed by a Map. */
function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('gameRecord', () => {
  it('keeps the date, mode, total, and points per round, and nothing about where', () => {
    const finished = { locations: [], rounds: [round(5000), round(1200), round(0)] };
    const record = gameRecord(finished, new Date('2026-10-29T15:00:00Z'));
    expect(record).toEqual({
      playedAt: '2026-10-29T15:00:00.000Z',
      rounds: 3,
      total: 6200,
      points: [5000, 1200, 0],
    });
  });
});

describe('parseHistory', () => {
  it('keeps valid games in order', () => {
    const history = [game([5000, 3000, 100], 1), game([4000, 4000, 4000, 4000, 4000], 2)];
    expect(parseHistory(JSON.parse(JSON.stringify(history)))).toEqual(history);
  });

  it('is empty for nothing saved or something that is not a list', () => {
    for (const saved of [null, undefined, 5, 'games', {}, { games: [game([1, 2, 3])] }]) {
      expect(parseHistory(saved)).toEqual([]);
    }
  });

  it('skips malformed games but keeps the rest', () => {
    const good = game([5000, 3000, 100]);
    const corrupted = [
      null,
      'game',
      [],
      {},
      { ...good, playedAt: 'not a date' },
      { ...good, playedAt: 12 },
      { ...good, rounds: 0, points: [] },
      { ...good, rounds: 4 },
      { ...good, total: 9999 },
      { ...good, total: '8100' },
      { ...good, points: [5000, 3000, -100], total: 7900 },
      { ...good, points: [5000, 3000, 5001], total: 13001 },
      { ...good, points: [5000, 3000, 100.5], total: 8100.5 },
      { ...good, points: [5000, 3000, null] },
    ];
    expect(parseHistory([...corrupted, good])).toEqual([good]);
  });
});

describe('bestGame and bestGames', () => {
  const history = [
    game([3000, 3000, 3000], 1),
    game([5000, 5000, 5000, 5000, 5000], 2),
    game([4000, 4000, 4000], 3),
    game([4000, 4000, 4000], 4),
  ];

  it('picks the highest total of the mode, the earliest on a tie', () => {
    expect(bestGame(history, 3)).toBe(history[2]);
    expect(bestGame(history, 5)).toBe(history[1]);
    expect(bestGame(history, 10)).toBeUndefined();
  });

  it('lists one best per mode played, fewest rounds first', () => {
    expect(bestGames(history)).toEqual([history[2], history[1]]);
    expect(bestGames([])).toEqual([]);
  });
});

describe('perfect games', () => {
  const perfect3 = game([5000, 5000, 5000], 1);
  const perfect5 = game([5000, 5000, 5000, 5000, 5000], 2);
  const almost3 = game([5000, 5000, 4999], 3);

  it('is perfect only when every round scored full points', () => {
    expect(isPerfect(perfect3)).toBe(true);
    expect(isPerfect(perfect5)).toBe(true);
    expect(isPerfect(almost3)).toBe(false);
  });

  it('counts perfect games per mode', () => {
    const history = [perfect3, almost3, perfect5, game([5000, 5000, 5000], 4)];
    expect(perfectGames(history, 3)).toBe(2);
    expect(perfectGames(history, 5)).toBe(1);
    expect(perfectGames(history, 10)).toBe(0);
    expect(perfectGames([], 3)).toBe(0);
  });

  it('keeps every perfect game when trimming, so the count never goes down', () => {
    let history = [perfect3, game([5000, 5000, 5000], 2), game([5000, 5000, 5000], 3)];
    for (let i = 0; i < MAX_GAMES + 10; i++) history = addGame(history, game([10, 10, 10], 4));
    expect(history).toHaveLength(MAX_GAMES);
    expect(perfectGames(history, 3)).toBe(3);
  });
});

describe('recentGames', () => {
  it('gives the latest five, newest first', () => {
    const history = Array.from({ length: 8 }, (_, i) => game([i, i, i], i + 1));
    expect(recentGames(history).map((g) => g.points[0])).toEqual([7, 6, 5, 4, 3]);
    expect(recentGames(history.slice(0, 2))).toEqual([history[1], history[0]]);
  });
});

describe('addGame', () => {
  it('adds the game at the end', () => {
    const first = game([1, 1, 1], 1);
    const second = game([2, 2, 2], 2);
    expect(addGame([first], second)).toEqual([first, second]);
  });

  it('drops the oldest games past the limit, but never a best', () => {
    const best3 = game([5000, 5000, 5000], 1);
    const best5 = game([5000, 5000, 5000, 5000, 5000], 2);
    let history = [best3, best5];
    for (let i = 0; i < MAX_GAMES + 10; i++) history = addGame(history, game([10, 10, 10], 3));

    expect(history).toHaveLength(MAX_GAMES);
    expect(history[0]).toBe(best3);
    expect(history[1]).toBe(best5);
    expect(bestGame(history, 3)).toBe(best3);
  });
});

describe('addToTotals', () => {
  it('sums games, points, and perfect rounds per mode', () => {
    const totals = addToTotals({}, [
      game([5000, 100, 0]),
      game([5000, 5000, 5000]),
      game([10, 10, 10, 10, 10]),
    ]);
    expect(totals).toEqual({
      3: { games: 2, points: 20100, perfectRounds: 4 },
      5: { games: 1, points: 50, perfectRounds: 0 },
    });
  });

  it('adds to what is already there without changing it', () => {
    const before = { 3: { games: 1, points: 300, perfectRounds: 0 } };
    expect(addToTotals(before, [game([100, 100, 100])])[3]).toEqual({
      games: 2,
      points: 600,
      perfectRounds: 0,
    });
    expect(before[3]).toEqual({ games: 1, points: 300, perfectRounds: 0 });
  });
});

describe('parseDroppedTotals', () => {
  it('keeps modes that add up', () => {
    const saved = { 3: { games: 2, points: 20100, perfectRounds: 4 } };
    expect(parseDroppedTotals(saved)).toEqual(saved);
  });

  it('skips modes that could not have been played', () => {
    expect(
      parseDroppedTotals({
        0: { games: 1, points: 0, perfectRounds: 0 },
        x: { games: 1, points: 0, perfectRounds: 0 },
        3: { games: 1, points: 15001, perfectRounds: 0 },
        5: { games: 1, points: 0, perfectRounds: 6 },
        10: { games: -1, points: 0, perfectRounds: 0 },
      }),
    ).toEqual({});
  });

  it('reads anything that is not an object as no totals', () => {
    expect(parseDroppedTotals(null)).toEqual({});
    expect(parseDroppedTotals([1, 2])).toEqual({});
    expect(parseDroppedTotals('3')).toEqual({});
  });
});

describe('bestStatus', () => {
  it('is a new best when the latest game beats every earlier game of its mode', () => {
    const history = [game([3000, 3000, 3000]), game([4000, 4000, 4000])];
    expect(bestStatus(history)).toEqual({ isNewBest: true, previousBest: 9000 });
  });

  it('is not a new best on a tie or a lower score', () => {
    expect(bestStatus([game([3000, 3000, 3000]), game([3000, 3000, 3000])])).toEqual({
      isNewBest: false,
      previousBest: 9000,
    });
    expect(bestStatus([game([3000, 3000, 3000]), game([1, 1, 1])]).isNewBest).toBe(false);
  });

  it('is not a new best for the first game of a mode', () => {
    expect(bestStatus([game([5000, 5000, 5000])])).toEqual({ isNewBest: false });
    // A 5-round game doesn't compete with 3-round ones.
    expect(bestStatus([game([1, 1, 1]), game([5000, 5000, 5000, 5000, 5000])])).toEqual({
      isNewBest: false,
    });
  });

  it('is not a new best with no history', () => {
    expect(bestStatus([])).toEqual({ isNewBest: false });
  });
});

describe('storage', () => {
  it('saves finished games and reads them back', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const finished = { locations: [], rounds: [round(5000), round(100), round(0)] };
    recordFinishedGame(finished, new Date('2026-10-28T12:00:00Z'));
    recordFinishedGame(finished, new Date('2026-10-29T12:00:00Z'));

    const history = loadHistory();
    expect(history.map((g) => g.playedAt)).toEqual([
      '2026-10-28T12:00:00.000Z',
      '2026-10-29T12:00:00.000Z',
    ]);
    expect(history[1]).toMatchObject({ rounds: 3, total: 5100, points: [5000, 100, 0] });
  });

  it('reads corrupted storage as an empty history, and recovers on the next game', () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    storage.setItem('udelawhere-history', '{not json');
    expect(loadHistory()).toEqual([]);

    recordFinishedGame({ locations: [], rounds: [round(42)] });
    expect(loadHistory()).toHaveLength(1);
  });

  it('totals the games dropped past the limit, so none goes uncounted', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    for (let i = 0; i < MAX_GAMES + 3; i++) {
      recordFinishedGame({ locations: [], rounds: [round(100), round(i === 0 ? 5000 : 200)] });
    }

    expect(loadHistory()).toHaveLength(MAX_GAMES);
    // The first game (5100) is the best, so it stays; the next three oldest (300 each) drop.
    expect(loadDroppedTotals()).toEqual({ 2: { games: 3, points: 900, perfectRounds: 0 } });
  });

  it('clears the history and the dropped totals', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    for (let i = 0; i < MAX_GAMES + 1; i++)
      recordFinishedGame({ locations: [], rounds: [round(42)] });
    expect(loadDroppedTotals()).not.toEqual({});

    clearHistory();
    expect(loadHistory()).toEqual([]);
    expect(loadDroppedTotals()).toEqual({});
  });

  it('never throws when storage is unavailable, as in private browsing', () => {
    const blocked = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(loadHistory()).toEqual([]);
    expect(loadDroppedTotals()).toEqual({});
    expect(() => recordFinishedGame({ locations: [], rounds: [round(42)] })).not.toThrow();
    expect(() => clearHistory()).not.toThrow();
  });
});
