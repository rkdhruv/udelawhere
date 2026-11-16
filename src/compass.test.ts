import { describe, expect, it } from 'vitest';
import { bearingFacing, compassPoint, normalizeBearing, wholeDegrees, yawFacing } from './compass';

const degrees = (value: number) => (value * Math.PI) / 180;

describe('normalizeBearing', () => {
  it('wraps angles into 0 up to 360', () => {
    expect(normalizeBearing(0)).toBe(0);
    expect(normalizeBearing(360)).toBe(0);
    expect(normalizeBearing(370)).toBe(10);
    expect(normalizeBearing(-10)).toBe(350);
    expect(normalizeBearing(-730)).toBe(350);
  });
});

describe('bearingFacing', () => {
  it("faces the photo's heading at its centre", () => {
    expect(bearingFacing(162.8, 0)).toBeCloseTo(162.8);
  });

  it('adds turns to the right and wraps past north', () => {
    expect(bearingFacing(162.8, degrees(90))).toBeCloseTo(252.8);
    expect(bearingFacing(330, degrees(45))).toBeCloseTo(15);
  });

  it('handles yaws the viewer reports past half a turn', () => {
    expect(bearingFacing(90, degrees(350))).toBeCloseTo(80);
  });
});

describe('yawFacing', () => {
  it('finds the yaw that faces north', () => {
    expect(yawFacing(90, 0)).toBeCloseTo(degrees(270));
    expect(yawFacing(0, 0)).toBe(0);
  });

  it('undoes bearingFacing', () => {
    for (const heading of [0, 66, 162.8, 355.3]) {
      for (const bearing of [0, 45, 180, 359]) {
        expect(bearingFacing(heading, yawFacing(heading, bearing))).toBeCloseTo(bearing);
      }
    }
  });
});

describe('compassPoint', () => {
  it('names the nearest of the eight points', () => {
    expect(compassPoint(0).short).toBe('N');
    expect(compassPoint(22).short).toBe('N');
    expect(compassPoint(23).short).toBe('NE');
    expect(compassPoint(162.8).short).toBe('S');
    expect(compassPoint(270).long).toBe('west');
    expect(compassPoint(338).short).toBe('N');
  });
});

describe('wholeDegrees', () => {
  it('rounds to a whole degree without ever showing 360', () => {
    expect(wholeDegrees(162.8)).toBe(163);
    expect(wholeDegrees(359.6)).toBe(0);
  });
});
