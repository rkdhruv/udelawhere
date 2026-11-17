import { useSyncExternalStore } from 'react';
import type { RoundRecord } from './game';
import {
  parseGuesses,
  playtestFlag,
  playtestGuess,
  type PlaytestFile,
  type PlaytestGuess,
} from './playtest';

/**
 * Playtest recording (#59), outside React like the game. Kept in localStorage so a tester's guesses
 * add up across games and days until they download them.
 */
const PLAYER_KEY = 'udelawhere-playtest-player';
const GUESSES_KEY = 'udelawhere-playtest-guesses';

export interface Playtest {
  /** Who is testing, or null when recording is off. */
  player: string | null;
  /** Every guess recorded in this browser, oldest first, downloaded or not. */
  guesses: PlaytestGuess[];
}

let playtest: Playtest = restore();
const listeners = new Set<() => void>();

// Storage can be unavailable (private browsing, blocked cookies); recording then lasts the visit.
function restore(): Playtest {
  let player: string | null = null;
  let guesses: PlaytestGuess[] = [];
  try {
    player = localStorage.getItem(PLAYER_KEY);
    guesses = parseGuesses(JSON.parse(localStorage.getItem(GUESSES_KEY) ?? '[]'));
  } catch {
    // Start with nothing recorded.
  }
  const flag = playtestFlag(window.location.search);
  if (flag) player = flag === 'off' ? null : flag;
  const restored = { player, guesses };
  if (flag) save(restored);
  return restored;
}

function save({ player, guesses }: Playtest) {
  try {
    if (player) localStorage.setItem(PLAYER_KEY, player);
    else localStorage.removeItem(PLAYER_KEY);
    localStorage.setItem(GUESSES_KEY, JSON.stringify(guesses));
  } catch {
    // Recording still works until the page closes.
  }
}

function update(next: Playtest) {
  playtest = next;
  save(next);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Who is testing and what's been recorded. Re-renders when it changes. */
export function usePlaytest(): Playtest {
  return useSyncExternalStore(subscribe, () => playtest);
}

/** Records a round just played, if a playtest is on. */
export function recordPlaytestGuess(round: RoundRecord) {
  const { player, guesses } = playtest;
  if (player) update({ player, guesses: [...guesses, playtestGuess(player, round)] });
}

/** Turns recording off. Guesses already recorded stay, so they can still be downloaded. */
export function stopPlaytest() {
  update({ ...playtest, player: null });
}

/** Saves every recorded guess as a file to add to data/playtests/. */
export function downloadPlaytest() {
  const file: PlaytestFile = { guesses: playtest.guesses };
  const url = URL.createObjectURL(
    new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' }),
  );
  const player = playtest.player ?? playtest.guesses.at(-1)?.player ?? 'guesses';
  const link = document.createElement('a');
  link.href = url;
  link.download = `playtest-${player}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoking right away can cancel the download in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
