import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Difficulty } from './difficulty';
import type { RoundRecord } from './game';
import {
  MAX_GAMES,
  addGame,
  bestGame,
  bestGames,
  bestStatus,
  gameKey,
  gameRecord,
  historyRow,
  isPerfect,
  loadHistory,
  mergeHistories,
  parseHistory,
  parseHistoryRows,
  perfectGames,
  recentGames,
  saveHistory,
  type GameRecord,
} from './history';

/** A game of `points.length` rounds, played on day `day` of October 2026. */
function game(points: number[], day = 1, difficulty: Difficulty = 'mixed'): GameRecord {
  return {
    playedAt: new Date(Date.UTC(2026, 9, day)).toISOString(),
    rounds: points.length,
    total: points.reduce((sum, p) => sum + p, 0),
    points,
    difficulty,
  };
}

/** The Mixed mode of `rounds` rounds. */
const mixed = (rounds: number) => ({ rounds, difficulty: 'mixed' as const });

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
    const finished = {
      id: 'game',
      photos: [],
      difficulty: 'hard' as const,
      rounds: [round(5000), round(1200), round(0)],
    };
    const record = gameRecord(finished, new Date('2026-10-29T15:00:00Z'));
    expect(record).toEqual({
      playedAt: '2026-10-29T15:00:00.000Z',
      rounds: 3,
      total: 6200,
      points: [5000, 1200, 0],
      difficulty: 'hard',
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
    expect(bestGame(history, mixed(3))).toBe(history[2]);
    expect(bestGame(history, mixed(5))).toBe(history[1]);
    expect(bestGame(history, mixed(10))).toBeUndefined();
  });

  it('lists one best per mode played, fewest rounds first', () => {
    expect(bestGames(history)).toEqual([history[2], history[1]]);
    expect(bestGames([])).toEqual([]);
  });
});

describe('bests per difficulty', () => {
  const easy = game([4000, 4000, 4000], 1, 'easy');
  const mixed3 = game([3000, 3000, 3000], 2);
  const hard = game([1000, 1000, 1000], 3, 'hard');
  const history = [hard, easy, mixed3];

  it('never compares games of different difficulties', () => {
    expect(bestGame(history, { rounds: 3, difficulty: 'mixed' })).toBe(mixed3);
    expect(bestGame(history, { rounds: 3, difficulty: 'easy' })).toBe(easy);
    expect(bestGame(history, { rounds: 3, difficulty: 'hard' })).toBe(hard);
  });

  it('lists the bests by rounds, then Easy, Mixed, Hard', () => {
    const ten = game(Array(10).fill(1), 4, 'easy');
    expect(bestGames([...history, ten])).toEqual([easy, mixed3, hard, ten]);
  });

  it('is a new best only against earlier games of the same difficulty', () => {
    // Beats the Hard best, though not the Easy one.
    expect(bestStatus([...history, game([2000, 2000, 2000], 5, 'hard')])).toEqual({
      isNewBest: true,
      previousBest: 3000,
    });
    // The first Easy game of 5 rounds has nothing to beat, even with Mixed ones there.
    const mixed5 = game([10, 10, 10, 10, 10], 6);
    expect(bestStatus([mixed5, game([1, 1, 1, 1, 1], 7, 'easy')])).toEqual({ isNewBest: false });
  });

  it('counts perfect games per difficulty', () => {
    const perfectEasy = game([5000, 5000, 5000], 8, 'easy');
    expect(perfectGames([perfectEasy], { rounds: 3, difficulty: 'easy' })).toBe(1);
    expect(perfectGames([perfectEasy], { rounds: 3, difficulty: 'mixed' })).toBe(0);
  });

  it('reads a game saved before difficulties as Mixed, and skips an unknown difficulty', () => {
    const old: Partial<GameRecord> = { ...mixed3 };
    delete old.difficulty;
    expect(parseHistory([old, { ...easy, difficulty: 'expert' }])).toEqual([mixed3]);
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
    expect(perfectGames(history, mixed(3))).toBe(2);
    expect(perfectGames(history, mixed(5))).toBe(1);
    expect(perfectGames(history, mixed(10))).toBe(0);
    expect(perfectGames([], mixed(3))).toBe(0);
  });

  it('keeps every perfect game when trimming, so the count never goes down', () => {
    let history = [perfect3, game([5000, 5000, 5000], 2), game([5000, 5000, 5000], 3)];
    for (let i = 0; i < MAX_GAMES + 10; i++) history = addGame(history, game([10, 10, 10], 4));
    expect(history).toHaveLength(MAX_GAMES);
    expect(perfectGames(history, mixed(3))).toBe(3);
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
    expect(bestGame(history, mixed(3))).toBe(best3);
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

describe('mergeHistories', () => {
  it('keeps each game once, oldest first, whichever side it came from', () => {
    const [a, b, c] = [game([1], 1), game([2], 2), game([3], 3)];
    expect(mergeHistories([a, c], [b, c])).toEqual([a, b, c]);
    expect(mergeHistories([c], [a, b])).toEqual([a, b, c]);
  });

  it('matches a game written by Supabase with the same game written here', () => {
    const here = game([4000], 5);
    const fromSupabase = { ...here, playedAt: '2026-10-05T00:00:00+00:00' };
    expect(mergeHistories([here], [fromSupabase])).toEqual([here]);
  });

  it('trims by the same rules as addGame, never dropping a best or a perfect game', () => {
    const best = game([4999], 1);
    const perfect = game([5000, 5000, 5000], 2);
    const rest = Array.from({ length: MAX_GAMES }, (_, i) => game([1], 3 + i));
    const merged = mergeHistories([best, ...rest.slice(0, 20)], [perfect, ...rest.slice(20)]);
    expect(merged).toHaveLength(MAX_GAMES);
    expect(merged).toContainEqual(best);
    expect(merged).toContainEqual(perfect);
    expect(merged.at(-1)).toEqual(rest.at(-1));
  });
});

describe('rows of game_history', () => {
  it('saves a game without its total, and reads it back the same', () => {
    const played = game([5000, 120, 0], 7, 'easy');
    const row = historyRow(played);
    expect(row).toEqual({
      played_at: played.playedAt,
      rounds: 3,
      points: [5000, 120, 0],
      difficulty: 'easy',
    });
    expect(parseHistoryRows([{ ...row, played_at: '2026-10-07T00:00:00+00:00' }])).toEqual([
      played,
    ]);
  });

  it('skips rows that are not valid games, and sorts the rest', () => {
    const rows = [
      historyRow(game([2], 2)),
      { played_at: 'yesterday', rounds: 1, points: [1], difficulty: 'mixed' },
      { played_at: '2026-10-01T00:00:00Z', rounds: 2, points: [1], difficulty: 'mixed' },
      { played_at: '2026-10-01T00:00:00Z', rounds: 1, points: [5001], difficulty: 'mixed' },
      { played_at: '2026-10-01T00:00:00Z', rounds: 1, points: [1], difficulty: 'expert' },
      historyRow(game([1], 1)),
    ];
    expect(parseHistoryRows(rows).map(gameKey)).toEqual([game([1], 1), game([2], 2)].map(gameKey));
  });
});

describe('storage', () => {
  it('saves games and reads them back', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const finished = {
      id: 'game',
      photos: [],
      difficulty: 'mixed' as const,
      rounds: [round(5000), round(100), round(0)],
    };
    saveHistory([
      gameRecord(finished, new Date('2026-10-28T12:00:00Z')),
      gameRecord(finished, new Date('2026-10-29T12:00:00Z')),
    ]);

    const history = loadHistory();
    expect(history.map((g) => g.playedAt)).toEqual([
      '2026-10-28T12:00:00.000Z',
      '2026-10-29T12:00:00.000Z',
    ]);
    expect(history[1]).toMatchObject({ rounds: 3, total: 5100, points: [5000, 100, 0] });
  });

  it('reads corrupted storage as an empty history, and recovers on the next save', () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    storage.setItem('udelawhere-history', '{not json');
    expect(loadHistory()).toEqual([]);

    saveHistory([game([42])]);
    expect(loadHistory()).toHaveLength(1);
  });

  it('removes the key when the history is empty', () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    saveHistory([game([42])]);
    saveHistory([]);
    expect(storage.getItem('udelawhere-history')).toBeNull();
  });

  it('never throws when storage is unavailable, as in private browsing', () => {
    const blocked = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(loadHistory()).toEqual([]);
    expect(() => saveHistory([game([42])])).not.toThrow();
    expect(() => saveHistory([])).not.toThrow();
  });
});
