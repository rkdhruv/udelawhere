import { describe, expect, it } from 'vitest';
import { formatDay, formatDistance, formatPoints } from './format';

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

describe('formatDay', () => {
  it('gives the month and day', () => {
    expect(formatDay('2026-10-27')).toBe('October 27');
    expect(formatDay('2027-01-05')).toBe('January 5');
  });

  it('keeps the first and last days of a month', () => {
    expect(formatDay('2026-11-01')).toBe('November 1');
    expect(formatDay('2026-12-31')).toBe('December 31');
  });
});
