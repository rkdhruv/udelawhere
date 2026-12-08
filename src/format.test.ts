import { describe, expect, it } from 'vitest';
import { formatDay, formatDistance, formatPoints, modeLabel, roundsLabel } from './format';

describe('formatPoints', () => {
  it('groups thousands', () => {
    expect(formatPoints(5000)).toBe('5,000');
    expect(formatPoints(25000)).toBe('25,000');
  });

  it('leaves small numbers alone', () => {
    expect(formatPoints(0)).toBe('0');
    expect(formatPoints(190)).toBe('190');
  });
});

describe('formatDistance', () => {
  it('shows whole meters under a kilometer', () => {
    expect(formatDistance(0)).toBe('0 m');
    expect(formatDistance(8.4)).toBe('8 m');
    expect(formatDistance(342.6)).toBe('343 m');
    expect(formatDistance(999.4)).toBe('999 m');
  });

  it('switches to kilometers once meters would round to 1000', () => {
    expect(formatDistance(999.6)).toBe('1.0 km');
    expect(formatDistance(1000)).toBe('1.0 km');
  });

  it('shows one decimal of a kilometer', () => {
    expect(formatDistance(1234)).toBe('1.2 km');
    expect(formatDistance(12_960)).toBe('13.0 km');
  });
});

describe('roundsLabel', () => {
  it('says round for one and rounds for more', () => {
    expect(roundsLabel(1)).toBe('1 round');
    expect(roundsLabel(5)).toBe('5 rounds');
  });
});

describe('modeLabel', () => {
  it('names the difficulty unless it is Mixed', () => {
    expect(modeLabel({ rounds: 5, difficulty: 'mixed' })).toBe('5 rounds');
    expect(modeLabel({ rounds: 3, difficulty: 'easy' })).toBe('3 rounds, Easy');
    expect(modeLabel({ rounds: 10, difficulty: 'hard' })).toBe('10 rounds, Hard');
  });
});

describe('formatDay', () => {
  it('gives the month and day', () => {
    // Midday UTC, so it is the same day in every time zone from UTC-11 to UTC+11.
    expect(formatDay('2026-11-28T12:00:00.000Z')).toBe('Nov 28');
  });
});
