import { DEFAULT_DIFFICULTY, DIFFICULTIES, isDifficulty, type Difficulty } from './difficulty';
import { ROUNDS_PER_GAME } from './gameState';

/** Rounds per game the player can choose from. */
export const ROUND_CHOICES = [3, 5, 10] as const;

/** How the next game plays, chosen on the settings screen. */
export interface GameSettings {
  rounds: number;
  /** Which spots the game picks from (#69). */
  difficulty: Difficulty;
}

export const DEFAULT_SETTINGS: GameSettings = {
  rounds: ROUNDS_PER_GAME,
  difficulty: DEFAULT_DIFFICULTY,
};

/** A choice of rounds per game, and how many it really plays with the locations there are. */
export interface RoundOption {
  rounds: number;
  plays: number;
  /** False when a smaller choice already plays every location, so this one would play the same. */
  available: boolean;
}

export function roundOptions(locationCount: number): RoundOption[] {
  return ROUND_CHOICES.map((rounds, i) => ({
    rounds,
    plays: Math.min(rounds, locationCount),
    available: i === 0 || ROUND_CHOICES[i - 1] < locationCount,
  }));
}

/** A difficulty, and whether it has any spots to play yet (Easy and Hard need playtests). */
export interface DifficultyOption {
  difficulty: Difficulty;
  spots: number;
  available: boolean;
}

export function difficultyOptions(
  poolSizes: Readonly<Record<Difficulty, number>>,
): DifficultyOption[] {
  return DIFFICULTIES.map((difficulty) => ({
    difficulty,
    spots: poolSizes[difficulty],
    available: difficulty === DEFAULT_DIFFICULTY || poolSizes[difficulty] > 0,
  }));
}

/**
 * Settings that can be played with the spots there are: a difficulty with no spots becomes Mixed,
 * and a round choice that isn't on offer for the difficulty becomes the largest one that is, which
 * plays every spot it has.
 */
export function playableSettings(
  settings: GameSettings,
  poolSizes: Readonly<Record<Difficulty, number>>,
): GameSettings {
  const difficulty =
    difficultyOptions(poolSizes).find((option) => option.difficulty === settings.difficulty)
      ?.available === true
      ? settings.difficulty
      : DEFAULT_DIFFICULTY;
  const options = roundOptions(poolSizes[difficulty]);
  const chosen = options.find((option) => option.rounds === settings.rounds);
  const rounds = chosen?.available
    ? settings.rounds
    : options.filter((option) => option.available).at(-1)!.rounds;
  return { rounds, difficulty };
}

/**
 * Settings from storage, falling back to the default for anything missing or invalid (an older
 * build, or a hand-edited value) so a bad field never costs the player the rest.
 */
export function parseSettings(saved: unknown): GameSettings {
  const { rounds, difficulty } = (saved ?? {}) as Partial<GameSettings>;
  const isChoice = ROUND_CHOICES.some((choice) => choice === rounds);
  return {
    rounds: isChoice ? rounds! : DEFAULT_SETTINGS.rounds,
    difficulty: isDifficulty(difficulty) ? difficulty : DEFAULT_SETTINGS.difficulty,
  };
}

const STORAGE_KEY = 'udelawhere-settings';

/** The player's settings, remembered across visits in localStorage. */
export function loadSettings(): GameSettings {
  // Storage can be unavailable (private browsing, blocked cookies); the defaults still play.
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return parseSettings(saved ? JSON.parse(saved) : null);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // The choice still applies to this game; it just won't be remembered.
  }
}
