import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from './account';
import type { RoundRecord } from './game';
import type { Game } from './gameState';
import {
  gameKey,
  loadHistory,
  mergeHistories,
  type GameHistoryStore,
  type GameRecord,
  type History,
} from './history';

/** The account module, with the account and its saved games under the test's control. */
const mock = vi.hoisted(() => ({
  account: { status: 'guest' } as Account,
  listeners: new Set<() => void>(),
  store: undefined as unknown as GameHistoryStore,
}));

vi.mock('./account', () => ({
  currentAccount: () => mock.account,
  onAccountChange: (listener: () => void) => {
    mock.listeners.add(listener);
    return () => mock.listeners.delete(listener);
  },
  accountGames: async () => mock.store,
}));

function setAccount(account: Account) {
  mock.account = account;
  mock.listeners.forEach((listener) => listener());
}

const signIn = (userId: string) => setAccount({ status: 'signed-in', userId });
const signOut = () => setAccount({ status: 'guest' });

/** The game_history table in memory, keyed like the real one, with a switch for being offline. */
function memoryStore() {
  const rows = new Map<string, Map<string, GameRecord>>();
  const state = { offline: false, adds: 0 };
  const table = (userId: string) => rows.get(userId) ?? rows.set(userId, new Map()).get(userId)!;
  const reach = async () => {
    if (state.offline) throw new Error('offline');
  };
  const store: GameHistoryStore = {
    async list(userId) {
      await reach();
      return mergeHistories([...table(userId).values()], []);
    },
    async add(userId, games) {
      await reach();
      state.adds++;
      for (const game of games) {
        if (!table(userId).has(gameKey(game))) table(userId).set(gameKey(game), game);
      }
    },
    async clear(userId) {
      await reach();
      table(userId).clear();
    },
  };
  /** A player's saved games, oldest first. */
  const saved = (userId: string) => mergeHistories([...table(userId).values()], []);
  return { store, state, saved };
}

/** A localStorage stand-in backed by a Map. */
function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

function finished(...points: number[]): Game {
  const spot = { lat: 39.68, lng: -75.75 };
  const rounds = points.map((p): RoundRecord => ({
    locationId: 'spot',
    locationName: 'Spot',
    guess: spot,
    actual: spot,
    distanceMeters: 0,
    points: p,
  }));
  return { id: 'game', photos: [], rounds, difficulty: 'mixed' };
}

/** Played on day `day` of November 2026. */
const day = (d: number) => new Date(Date.UTC(2026, 10, d));

/** Lets every pending sync finish: the in-memory store answers at once. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const totals = (history: History) => history.map((game) => game.total);

let db: ReturnType<typeof memoryStore>;
let storage: ReturnType<typeof memoryStorage>;
let history: typeof import('./playerHistory');

beforeEach(async () => {
  // A fresh module each time, as on a page load, with whatever the test left in storage.
  vi.resetModules();
  mock.listeners.clear();
  mock.account = { status: 'guest' };
  db = memoryStore();
  mock.store = db.store;
  storage = memoryStorage();
  vi.stubGlobal('localStorage', storage);
  history = await import('./playerHistory');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Loads the module again with the same storage and account, as when the page is reloaded. */
async function reload() {
  vi.resetModules();
  mock.listeners.clear();
  history = await import('./playerHistory');
}

describe('a guest', () => {
  it('keeps games in this browser only', async () => {
    history.recordFinishedGame(finished(100), day(1));
    await settle();
    expect(totals(history.currentHistory())).toEqual([100]);
    expect(totals(loadHistory())).toEqual([100]);
    expect(db.state.adds).toBe(0);
  });

  it('clears the games in this browser', async () => {
    history.recordFinishedGame(finished(100), day(1));
    expect(await history.clearHistory()).toBe(true);
    expect(history.currentHistory()).toEqual([]);
    expect(loadHistory()).toEqual([]);
  });
});

describe('signing in', () => {
  it("uploads this browser's games once and merges the account's games from other devices", async () => {
    history.recordFinishedGame(finished(100), day(2));
    history.recordFinishedGame(finished(200), day(4));
    await db.store.add('ana', [
      { playedAt: day(3).toISOString(), rounds: 1, total: 300, points: [300], difficulty: 'mixed' },
    ]);
    db.state.adds = 0;

    signIn('ana');
    await settle();
    expect(totals(history.currentHistory())).toEqual([100, 300, 200]);
    expect(totals(db.saved('ana'))).toEqual([100, 300, 200]);
    expect(db.state.adds).toBe(1);

    // They moved into the account: this browser has no guest games left to upload again.
    expect(loadHistory()).toEqual([]);
    signOut();
    signIn('ana');
    await settle();
    expect(db.state.adds).toBe(1);
    expect(totals(db.saved('ana'))).toEqual([100, 300, 200]);
  });

  it("never gives one player's games to another who signs in here later", async () => {
    history.recordFinishedGame(finished(100), day(1));
    signIn('ana');
    await settle();
    signOut();
    expect(history.currentHistory()).toEqual([]);

    history.recordFinishedGame(finished(50), day(2));
    signIn('ben');
    await settle();
    expect(totals(db.saved('ben'))).toEqual([50]);
    expect(totals(history.currentHistory())).toEqual([50]);
    expect(totals(db.saved('ana'))).toEqual([100]);
  });

  it('keeps the guest games here if the account can’t be reached, and tries again', async () => {
    history.recordFinishedGame(finished(100), day(1));
    db.state.offline = true;
    signIn('ana');
    await settle();
    expect(totals(loadHistory())).toEqual([100]);

    db.state.offline = false;
    signOut();
    signIn('ana');
    await settle();
    expect(totals(db.saved('ana'))).toEqual([100]);
    expect(loadHistory()).toEqual([]);
  });
});

describe('a signed-in player', () => {
  beforeEach(async () => {
    signIn('ana');
    await settle();
  });

  it('sees a finished game at once, and it is saved to the account', async () => {
    history.recordFinishedGame(finished(5000, 5000), day(1));
    expect(totals(history.currentHistory())).toEqual([10000]);
    await settle();
    expect(totals(db.saved('ana'))).toEqual([10000]);
    // Not left in this browser's guest history, where the next player to sign in would get it.
    expect(loadHistory()).toEqual([]);
  });

  it('finishes games offline, and saves them with the next game once back online', async () => {
    db.state.offline = true;
    history.recordFinishedGame(finished(100), day(1));
    await settle();
    expect(totals(history.currentHistory())).toEqual([100]);
    expect(db.saved('ana')).toEqual([]);

    db.state.offline = false;
    history.recordFinishedGame(finished(200), day(2));
    await settle();
    expect(totals(db.saved('ana'))).toEqual([100, 200]);
  });

  it('saves a waiting game the next time the page loads', async () => {
    db.state.offline = true;
    history.recordFinishedGame(finished(100), day(1));
    await settle();

    db.state.offline = false;
    mock.account = { status: 'loading' };
    await reload();
    expect(history.currentHistory()).toEqual([]); // Not signed in yet.
    signIn('ana');
    await settle();
    expect(totals(db.saved('ana'))).toEqual([100]);
    expect(totals(history.currentHistory())).toEqual([100]);
  });

  it("takes the account's games off this device on sign-out, unless some still wait", async () => {
    history.recordFinishedGame(finished(100), day(1));
    await settle();
    signOut();
    expect([...storage.items.keys()].filter((key) => key.includes('ana'))).toEqual([]);

    signIn('ana');
    await settle();
    db.state.offline = true;
    history.recordFinishedGame(finished(200), day(2));
    await settle();
    signOut();
    expect([...storage.items.keys()].filter((key) => key.includes('ana'))).toHaveLength(1);

    db.state.offline = false;
    signIn('ana');
    await settle();
    expect(totals(db.saved('ana'))).toEqual([100, 200]);
  });

  it('clears the games on the account, or says it could not', async () => {
    history.recordFinishedGame(finished(100), day(1));
    await settle();

    db.state.offline = true;
    expect(await history.clearHistory()).toBe(false);
    expect(totals(history.currentHistory())).toEqual([100]);

    db.state.offline = false;
    expect(await history.clearHistory()).toBe(true);
    expect(history.currentHistory()).toEqual([]);
    expect(db.saved('ana')).toEqual([]);
  });

  it('still saves a game to the account when storage is unavailable', async () => {
    const blocked = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    history.recordFinishedGame(finished(100), day(1));
    await settle();
    expect(totals(db.saved('ana'))).toEqual([100]);
  });
});

describe('guest games from before this change', () => {
  it('are uploaded on the first sign-in like any others, as Mixed games', async () => {
    // Saved by a build from before difficulties, so without one.
    storage.setItem(
      'udelawhere-history',
      JSON.stringify([{ playedAt: day(1).toISOString(), rounds: 1, total: 7, points: [7] }]),
    );
    await reload();
    signIn('ana');
    await settle();
    expect(db.saved('ana')).toEqual([
      { playedAt: day(1).toISOString(), rounds: 1, total: 7, points: [7], difficulty: 'mixed' },
    ]);
  });
});

describe('a deleted account', () => {
  beforeEach(async () => {
    history.recordFinishedGame(finished(100), day(1));
    signIn('ana');
    await settle();
    db.state.offline = true;
    history.recordFinishedGame(finished(200), day(2)); // Still waiting to be saved.
    await settle();
  });

  it("is taken off this device, waiting games and all, so they're never uploaded", async () => {
    await history.forgetAccount('ana', false);
    signOut();
    expect(history.currentHistory()).toEqual([]);
    expect(loadHistory()).toEqual([]);
    expect([...storage.items.keys()].filter((key) => key.includes('ana'))).toEqual([]);
  });

  it("becomes this browser's guest games when the player keeps them", async () => {
    await history.forgetAccount('ana', true);
    signOut();
    expect(totals(history.currentHistory())).toEqual([100, 200]);
    expect([...storage.items.keys()].filter((key) => key.includes('ana'))).toEqual([]);
  });
});
