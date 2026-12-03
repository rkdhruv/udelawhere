import { useSyncExternalStore } from 'react';
import { accountGames, currentAccount, onAccountChange } from './account';
import type { Game } from './gameState';
import {
  addGame,
  gameKey,
  gameRecord,
  loadHistory,
  mergeHistories,
  parseHistory,
  readStored,
  saveHistory,
  writeStored,
  type History,
} from './history';

/**
 * Whose games Home and the summary show, and keeping a signed-in player's games on their account
 * (#67), so their bests are the same on every device they sign in on.
 *
 * - A guest's games stay in this browser (history.ts), as they always have.
 * - When a player signs in, the guest games in this browser are saved to their account and move
 *   into it, so they're uploaded once and never to a second player who signs in here later. The
 *   account's games from other devices are merged in.
 * - A game finished while signed in is kept on this device first, then saved to the account. If
 *   that fails (offline, Supabase down), it stays waiting here and goes with the next sync: the
 *   next game, or the next time the page loads.
 * - Signing out takes the account's games off this device, unless some still wait to be saved.
 *
 * Games saved to an account never count on the leaderboard: the browser reported them, so they
 * live apart from the games Supabase scored (see docs/backend.md).
 */

/** A signed-in player's games as kept on this device: all of them, and those not saved yet. */
interface AccountCopy {
  games: History;
  unsaved: History;
}

const accountKey = (userId: string) => `udelawhere-history-${userId}`;

function loadAccountCopy(userId: string): AccountCopy {
  const saved = readStored(accountKey(userId)) as Partial<AccountCopy> | null;
  return { games: parseHistory(saved?.games), unsaved: parseHistory(saved?.unsaved) };
}

function saveAccountCopy(userId: string, copy: AccountCopy) {
  const empty = copy.games.length === 0 && copy.unsaved.length === 0;
  writeStored(accountKey(userId), empty ? null : copy);
}

/** Takes a player's games off this device once they're all on their account. */
function forgetIfSaved(userId: string) {
  if (loadAccountCopy(userId).unsaved.length === 0) writeStored(accountKey(userId), null);
}

/** The signed-in player's id, or null for a guest. Still checking a sign-in counts as a guest. */
function playerNow(): string | null {
  const account = currentAccount();
  return account.status === 'signed-in' ? account.userId : null;
}

const historyOf = (player: string | null) =>
  player ? loadAccountCopy(player).games : loadHistory();

let player = playerNow();
let history = historyOf(player);
const listeners = new Set<() => void>();

/** Reads the shown history again from storage. */
function refresh() {
  history = historyOf(player);
  listeners.forEach((listener) => listener());
}

const without = (games: History, keys: Set<string>) =>
  games.filter((game) => !keys.has(gameKey(game)));

/** Syncs and clears run one at a time, so none of them reads what another is halfway through. */
let queue = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const done = queue.then(task);
  queue = done.then(
    () => undefined,
    () => undefined,
  );
  return done;
}

/**
 * Saves the guest games in this browser and the account's waiting games to the account, plus
 * `extra` (a game just finished, in case storage is unavailable and it couldn't wait here). With
 * `download`, then merges in the account's games from other devices. Rejects if Supabase can't be
 * reached; nothing waiting is lost, and the next sync tries again.
 */
function sync(userId: string, { download = false, extra = [] as History } = {}) {
  return enqueue(async () => {
    const store = await accountGames();
    // Each game once, and not trimmed to MAX_GAMES: everything waiting goes.
    const waiting = [...loadHistory(), ...loadAccountCopy(userId).unsaved, ...extra];
    const toSave = [...new Map(waiting.map((game) => [gameKey(game), game])).values()];
    if (toSave.length > 0) {
      await store.add(userId, toSave);
      const saved = new Set(toSave.map(gameKey));
      // The guest games are the account's now. Re-read both: a game may have finished meanwhile.
      saveHistory(without(loadHistory(), saved));
      const copy = loadAccountCopy(userId);
      saveAccountCopy(userId, {
        games: mergeHistories(copy.games, toSave),
        unsaved: without(copy.unsaved, saved),
      });
    }
    if (download) {
      const fromAccount = await store.list(userId);
      const copy = loadAccountCopy(userId);
      saveAccountCopy(userId, { ...copy, games: mergeHistories(copy.games, fromAccount) });
    }
    // The player may have signed out while this ran.
    if (player !== userId) forgetIfSaved(userId);
    refresh();
  });
}

onAccountChange(() => {
  const next = playerNow();
  if (next === player) return; // The same player, such as when their profile loads.
  const previous = player;
  player = next;
  if (previous) forgetIfSaved(previous);
  refresh();
  if (next) sync(next, { download: true }).catch(() => {});
});

/** The current player's games, oldest first: the account's if signed in, else this browser's. */
export function currentHistory(): History {
  return history;
}

/** The current player's games. Re-renders when they change, sign in, or sign out. */
export function usePlayerHistory(): History {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => history,
  );
}

/**
 * Remembers a finished game for whoever played it: in this browser for a guest, on the account
 * for a signed-in player. Never waits on Supabase, so finishing a game works offline too.
 */
export function recordFinishedGame(game: Game, now = new Date()) {
  const record = gameRecord(game, now);
  const userId = player;
  if (!userId) {
    saveHistory(addGame(loadHistory(), record));
    refresh();
    return;
  }
  const copy = loadAccountCopy(userId);
  saveAccountCopy(userId, {
    games: addGame(copy.games, record),
    unsaved: [...copy.unsaved, record],
  });
  refresh();
  sync(userId, { extra: [record] }).catch(() => {});
}

/**
 * Clears the current player's games: from this browser for a guest, and from their account on
 * every device for a signed-in player. Resolves to false if the account couldn't be reached.
 */
export function clearHistory(): Promise<boolean> {
  const userId = player;
  return enqueue(async () => {
    if (userId) {
      try {
        await (await accountGames()).clear(userId);
      } catch {
        return false;
      }
      writeStored(accountKey(userId), null);
    } else {
      saveHistory([]);
    }
    refresh();
    return true;
  });
}

/**
 * Takes a deleted account's games off this device (#68). With `keepHere`, they become this
 * browser's guest games first, so the player keeps their bests as a guest.
 */
export function forgetAccount(userId: string, keepHere: boolean): Promise<void> {
  return enqueue(async () => {
    if (keepHere) saveHistory(mergeHistories(loadHistory(), loadAccountCopy(userId).games));
    writeStored(accountKey(userId), null);
    refresh();
  });
}
