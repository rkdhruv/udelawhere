import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings, roundOptions } from './settings';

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
    expect(parseSettings({ rounds: 3 })).toEqual({ rounds: 3 });
    expect(parseSettings({ rounds: 10 })).toEqual({ rounds: 10 });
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
    expect(parseSettings({ rounds: 10, theme: 'dark' })).toEqual({ rounds: 10 });
  });
});
