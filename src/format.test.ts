import { describe, expect, it } from 'vitest';
import { formatDistance, formatPoints } from './format';

describe('formatPoints', () => {
  it('groups thousands', () => {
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
  });

  it('switches to kilometers once it rounds to 1000 m', () => {
    expect(formatDistance(999.4)).toBe('999 m');
    expect(formatDistance(999.6)).toBe('1 km');
    expect(formatDistance(1000)).toBe('1 km');
  });

  it('shows one decimal of a kilometer', () => {
    expect(formatDistance(1234)).toBe('1.2 km');
    expect(formatDistance(12_960)).toBe('13 km');
    expect(formatDistance(155_000)).toBe('155 km');
  });
});
