import { describe, expect, it } from 'vitest';
import { formatDistance, formatPoints } from './format';

describe('formatPoints', () => {
  it('groups thousands', () => {
    expect(formatPoints(5000)).toBe('5,000');
    expect(formatPoints(0)).toBe('0');
  });
});

describe('formatDistance', () => {
  it('shows whole meters under a kilometer', () => {
    expect(formatDistance(0)).toBe('0 m');
    expect(formatDistance(12.4)).toBe('12 m');
    expect(formatDistance(999.4)).toBe('999 m');
  });

  it('switches to kilometers once meters would round to 1000', () => {
    expect(formatDistance(999.6)).toBe('1.0 km');
    expect(formatDistance(1234)).toBe('1.2 km');
  });
});
