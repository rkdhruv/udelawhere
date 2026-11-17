import { useSyncExternalStore } from 'react';
import { isFinished, loadGame, newGame, recordGuess, saveGame, type Game } from './gameState';
import { recordFinishedGame } from './history';
import { LOCATIONS } from './locations';
import type { LatLng } from './scoring';
import { loadSettings, type GameSettings } from './settings';
import { recordPlaytestGuess } from './usePlaytest';

/**
 * The game lives outside React so every screen reads the same one, and in sessionStorage so a
 * refresh mid-game picks up where it left off. Each tab plays its own game.
 */
const STORAGE_KEY = 'udelawhere-game';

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

/**
 * Records the player's guess for the current round, remembers the game once it's over, and adds the
 * round to the playtest if one is on.
 */
export function submitGuess(guess: LatLng) {
  if (!game) return;
  const next = recordGuess(game, guess);
  const played = next.rounds.length > game.rounds.length;
  // Only on the guess that finishes the game, so a refresh of the summary never saves it twice.
  if (isFinished(next) && played) recordFinishedGame(next);
  if (played) recordPlaytestGuess(next.rounds[next.rounds.length - 1]);
  update(next);
}
