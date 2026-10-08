import { describe, expect, it } from 'vitest';
import { easeOutCubic, stepProgress } from './animation';

describe('easeOutCubic', () => {
  it('runs from 0 to 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
  });

  it('is past halfway at the midpoint', () => {
    expect(easeOutCubic(0.5)).toBe(0.875);
  });
});

describe('stepProgress', () => {
  it('is 0 before the step starts', () => {
    expect(stepProgress(0, 500, 1000)).toBe(0);
    expect(stepProgress(500, 500, 1000)).toBe(0);
  });

  it('is 1 once the step ends, and stays there', () => {
    expect(stepProgress(1500, 500, 1000)).toBe(1);
    expect(stepProgress(9000, 500, 1000)).toBe(1);
  });

  it('eases in between', () => {
    expect(stepProgress(1000, 500, 1000)).toBe(0.875);
  });
});
