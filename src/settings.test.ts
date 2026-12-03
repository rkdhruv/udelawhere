import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  difficultyOptions,
  parseSettings,
  playableSettings,
  roundOptions,
} from './settings';

describe('roundOptions', () => {
  it('offers every choice when there are enough locations', () => {
    expect(roundOptions(20)).toEqual([
      { rounds: 3, plays: 3, available: true },
      { rounds: 5, plays: 5, available: true },
      { rounds: 10, plays: 10, available: true },
    ]);
  });

  it('caps a choice at the number of locations', () => {
    expect(roundOptions(7)).toEqual([
      { rounds: 3, plays: 3, available: true },
      { rounds: 5, plays: 5, available: true },
      { rounds: 10, plays: 7, available: true },
    ]);
  });

  it('turns off choices a smaller one already covers', () => {
    expect(roundOptions(5).map((option) => option.available)).toEqual([true, true, false]);
    expect(roundOptions(3).map((option) => option.available)).toEqual([true, false, false]);
  });

  it('always leaves the smallest choice, even with fewer locations than it', () => {
    expect(roundOptions(2)[0]).toEqual({ rounds: 3, plays: 2, available: true });
    expect(roundOptions(2).filter((option) => option.available)).toHaveLength(1);
  });
});

describe('parseSettings', () => {
  it('keeps a valid choice', () => {
    expect(parseSettings({ rounds: 3, difficulty: 'easy' })).toEqual({
      rounds: 3,
      difficulty: 'easy',
    });
    expect(parseSettings({ rounds: 10, difficulty: 'hard' })).toEqual({
      rounds: 10,
      difficulty: 'hard',
    });
  });

  it('plays Mixed for settings saved before difficulties, or an unknown one', () => {
    expect(parseSettings({ rounds: 3 })).toEqual({ rounds: 3, difficulty: 'mixed' });
    expect(parseSettings({ rounds: 3, difficulty: 'expert' })).toEqual({
      rounds: 3,
      difficulty: 'mixed',
    });
  });

  it('falls back to the default for nothing saved or the wrong shape', () => {
    for (const saved of [null, undefined, 5, 'rounds', [], {}]) {
      expect(parseSettings(saved)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('falls back to the default for rounds that are not a choice', () => {
    for (const rounds of [4, 0, -3, 1e9, '5', null]) {
      expect(parseSettings({ rounds })).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('ignores fields it does not know', () => {
    expect(parseSettings({ rounds: 10, theme: 'dark' })).toEqual({
      rounds: 10,
      difficulty: 'mixed',
    });
  });
});

describe('difficultyOptions', () => {
  it('offers Easy and Hard only once they have spots, and Mixed always', () => {
    expect(difficultyOptions({ easy: 0, mixed: 10, hard: 0 })).toEqual([
      { difficulty: 'easy', spots: 0, available: false },
      { difficulty: 'mixed', spots: 10, available: true },
      { difficulty: 'hard', spots: 0, available: false },
    ]);
    expect(difficultyOptions({ easy: 4, mixed: 12, hard: 4 }).every((o) => o.available)).toBe(true);
  });
});

describe('playableSettings', () => {
  const sizes = { easy: 4, mixed: 30, hard: 4 };

  it('keeps settings that can be played', () => {
    expect(playableSettings({ rounds: 10, difficulty: 'mixed' }, sizes)).toEqual({
      rounds: 10,
      difficulty: 'mixed',
    });
    expect(playableSettings({ rounds: 3, difficulty: 'hard' }, sizes)).toEqual({
      rounds: 3,
      difficulty: 'hard',
    });
  });

  it("moves to the most rounds a difficulty can fill when the choice isn't on offer", () => {
    // 4 easy spots: 3 rounds, or 5 rounds playing all 4; 10 would play the same as 5.
    expect(playableSettings({ rounds: 10, difficulty: 'easy' }, sizes)).toEqual({
      rounds: 5,
      difficulty: 'easy',
    });
  });

  it('plays Mixed when a difficulty has no spots yet', () => {
    expect(
      playableSettings({ rounds: 10, difficulty: 'hard' }, { easy: 0, mixed: 10, hard: 0 }),
    ).toEqual({ rounds: 10, difficulty: 'mixed' });
  });
});
