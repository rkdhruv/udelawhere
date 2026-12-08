import { useSyncExternalStore } from 'react';
import { loadGameServer } from './gameServer';
import { isFinished, parseGame, type Game } from './gameState';
import { recordFinishedGame } from './playerHistory';
import type { LatLng } from './scoring';
import { loadSettings, type GameSettings } from './settings';
import { recordPlaytestGuess } from './usePlaytest';

/**
 * The game lives outside React so every screen reads the same one, and in sessionStorage so a
 * refresh mid-game picks up where it left off. Each tab plays its own game. The game server
 * (gameServer.ts) hands out its photos and scores its guesses.
 */
const STORAGE_KEY = 'udelawhere-game';

export interface GameState {
  /** The current game, or null before the first one starts. */
  game: Game | null;
  /** What's waiting on the game server, if anything. */
  pending: 'start' | 'guess' | null;
  /** Why the last request to the game server failed, to show the player. */
  problem: string | null;
}

let state: GameState = { game: restore(), pending: null, problem: null };
const listeners = new Set<() => void>();

// Storage can be unavailable (private browsing, blocked cookies) or hold a game from an older
// build; either way the player just starts fresh.
function restore(): Game | null {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    return saved ? parseGame(JSON.parse(saved)) : null;
  } catch {
    return null;
  }
}

function update(next: Partial<GameState>) {
  state = { ...state, ...next };
  if ('game' in next && next.game) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next.game));
    } catch {
      // The game still plays; it just won't survive a refresh.
    }
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current game, with what's waiting on the game server. Re-renders when it changes. */
export function useGameState(): GameState {
  return useSyncExternalStore(subscribe, () => state);
}

/** The current game, or null before the first one starts. Re-renders when it changes. */
export function useGame(): Game | null {
  return useGameState().game;
}

/** Starts a new game with these settings, dropping any game in progress. */
export async function startGame(settings: GameSettings) {
  if (state.pending === 'start') return;
  // Drop the old game now, so its photo can't be guessed at while the new one is on its way.
  update({ game: null, pending: 'start', problem: null });
  try {
    const { difficulty } = settings;
    const { id, photos } = await (await loadGameServer()).start(settings.rounds, difficulty);
    update({ game: { id, photos, rounds: [], difficulty }, pending: null });
  } catch {
    update({
      pending: null,
      problem: "Couldn't start a game. Check your connection and try again.",
    });
  }
}

/**
 * Keeps the game in progress, or starts a new one with the remembered settings if there is none or
 * the last one is over.
 */
export function resumeOrStartGame() {
  if (!state.game || isFinished(state.game)) void startGame(loadSettings());
}

/**
 * Has the game server score the player's guess for the current round, remembers the game once it's
 * over, and adds the round to the playtest if one is on. Resolves to whether the guess was scored.
 */
export async function submitGuess(guess: LatLng): Promise<boolean> {
  const { game } = state;
  if (!game || isFinished(game) || state.pending) return false;
  update({ pending: 'guess', problem: null });
  try {
    const round = await (await loadGameServer()).guess(game.id, game.rounds.length + 1, guess);
    const next = { ...game, rounds: [...game.rounds, round] };
    // Only on the guess that finishes the game, so a refresh of the summary never saves it twice.
    if (isFinished(next)) recordFinishedGame(next);
    recordPlaytestGuess(round);
    update({ game: next, pending: null });
    return true;
  } catch {
    update({
      pending: null,
      problem: "Couldn't score that guess. Check your connection and try again.",
    });
    return false;
  }
}
