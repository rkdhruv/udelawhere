import { useSyncExternalStore } from 'react';
import { dailyDate, todaysChallenge } from './daily';
import { isFinished, loadGame, newGame, recordGuess, saveGame, type Game } from './gameState';
import { LOCATIONS } from './locations';
import type { LatLng } from './scoring';
import { loadSettings, type GameSettings } from './settings';

/**
 * The game lives outside React so every screen reads the same one, and in sessionStorage so a
 * refresh mid-game picks up where it left off. Each tab plays its own game.
 */
const STORAGE_KEY = 'udelawhere-game';

/**
 * Today's daily challenge also goes in localStorage, after every guess, so that starting it again
 * picks it up where it was left, or shows the result once it is played, even in another tab or on
 * another visit.
 */
const DAILY_KEY = 'udelawhere-daily';

let game: Game | null = restore();
const listeners = new Set<() => void>();

// Storage can be unavailable (private browsing, blocked cookies) or hold a game from an older
// build; either way the player just starts fresh.
function restore(): Game | null {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    return saved ? loadGame(JSON.parse(saved), LOCATIONS) : null;
  } catch {
    return null;
  }
}

function update(next: Game) {
  game = next;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saveGame(next)));
  } catch {
    // The game still plays; it just won't survive a refresh.
  }
  // Only today's: finishing yesterday's after midnight mustn't replace today's result.
  if (next.daily === dailyDate()) {
    try {
      localStorage.setItem(DAILY_KEY, JSON.stringify(saveGame(next)));
    } catch {
      // The challenge still plays; it just won't be remembered, so it could be played again.
    }
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current game, or null before the first one starts. Re-renders when it changes. */
export function useGame(): Game | null {
  return useSyncExternalStore(subscribe, () => game);
}

/** Starts a new game with these settings, dropping any game in progress. */
export function startGame(settings: GameSettings) {
  update(newGame(LOCATIONS, settings.rounds));
}

/**
 * Keeps the game in progress, or starts a new one with the remembered settings if there is none or
 * the last one is over.
 */
export function resumeOrStartGame() {
  if (!game || isFinished(game)) startGame(loadSettings());
}

/** Today's daily challenge as far as the player has got: not started, part played, or finished. */
export function todaysDaily(): Game {
  let saved: unknown = null;
  try {
    const json = localStorage.getItem(DAILY_KEY);
    saved = json ? JSON.parse(json) : null;
  } catch {
    // Storage unavailable or unreadable: only this tab's game can say how far the player got.
  }
  const today = dailyDate();
  if (saved === null && game?.daily === today) return game;
  return todaysChallenge(saved, LOCATIONS, today);
}

/**
 * Makes today's daily challenge the game, dropping any game in progress. It is a new game only if
 * the player hasn't started today's yet; the caller shows the result if it is already finished.
 */
export function startDaily(): Game {
  const daily = todaysDaily();
  update(daily);
  return daily;
}

/** Records the player's guess for the current round. */
export function submitGuess(guess: LatLng) {
  if (game) update(recordGuess(game, guess));
}
