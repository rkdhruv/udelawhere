import { describe, expect, it } from 'vitest';
import {
  MAX_POINTS,
  PERFECT_RADIUS_M,
  distanceMeters,
  scoreForDistance,
  scoreGuess,
  type LatLng,
} from './scoring';

// Half and 1/180th of a great circle on a sphere of the IUGG mean radius.
const HALF_EARTH_M = Math.PI * 6_371_008.8;
const ONE_DEGREE_M = HALF_EARTH_M / 180;

const memorialHall: LatLng = { lat: 39.6795, lng: -75.7525 };
const philadelphia: LatLng = { lat: 39.9526, lng: -75.1652 };

describe('distanceMeters', () => {
  it('is zero for the same point', () => {
    expect(distanceMeters(memorialHall, memorialHall)).toBe(0);
  });

  it('measures one degree of latitude', () => {
    expect(distanceMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(ONE_DEGREE_M, 0);
  });

  it('measures campus-scale distances', () => {
    const north = { lat: memorialHall.lat + 0.001, lng: memorialHall.lng };
    expect(distanceMeters(memorialHall, north)).toBeCloseTo(ONE_DEGREE_M / 1000, 1);
  });

  it('is symmetric', () => {
    expect(distanceMeters(memorialHall, philadelphia)).toBe(
      distanceMeters(philadelphia, memorialHall),
    );
  });

  it('takes the short way across the antimeridian', () => {
    const west = { lat: 0, lng: 179.5 };
    const east = { lat: 0, lng: -179.5 };
    expect(distanceMeters(west, east)).toBeCloseTo(ONE_DEGREE_M, 0);
  });

  it('handles antipodal points', () => {
    const antipode = { lat: -memorialHall.lat, lng: memorialHall.lng + 180 };
    expect(distanceMeters(memorialHall, antipode)).toBeCloseTo(HALF_EARTH_M, 0);
  });
});

describe('scoreForDistance', () => {
  it('gives max points for an exact hit', () => {
    expect(scoreForDistance(0)).toBe(MAX_POINTS);
  });

  it('gives max points anywhere inside the perfect radius', () => {
    expect(scoreForDistance(PERFECT_RADIUS_M / 2)).toBe(MAX_POINTS);
    expect(scoreForDistance(PERFECT_RADIUS_M)).toBe(MAX_POINTS);
  });

  it('follows the tuned campus curve', () => {
    expect(scoreForDistance(50)).toBe(3830);
    expect(scoreForDistance(100)).toBe(2744);
    expect(scoreForDistance(200)).toBe(1409);
    expect(scoreForDistance(500)).toBe(191);
  });

  it('never increases as the guess gets farther away', () => {
    let previous = MAX_POINTS;
    for (let meters = 0; meters <= 3000; meters += 1) {
      const points = scoreForDistance(meters);
      expect(points).toBeLessThanOrEqual(previous);
      previous = points;
    }
  });

  it('returns whole points', () => {
    for (const meters of [11, 37.5, 123.4, 999]) {
      expect(Number.isInteger(scoreForDistance(meters))).toBe(true);
    }
  });

  it('gives zero for guesses far off campus', () => {
    expect(scoreForDistance(1500)).toBe(0);
    expect(scoreForDistance(HALF_EARTH_M)).toBe(0);
  });

  it('rejects negative and non-numeric distances', () => {
    expect(() => scoreForDistance(-1)).toThrow(RangeError);
    expect(() => scoreForDistance(Number.NaN)).toThrow(RangeError);
  });
});

describe('scoreGuess', () => {
  it('scores an exact hit', () => {
    expect(scoreGuess(memorialHall, memorialHall)).toEqual({
      distanceMeters: 0,
      points: MAX_POINTS,
    });
  });

  it('scores a guess in another city as zero', () => {
    const result = scoreGuess(philadelphia, memorialHall);
    expect(result.distanceMeters).toBeGreaterThan(50_000);
    expect(result.points).toBe(0);
  });

  it('rejects coordinates that are not numbers', () => {
    expect(() => scoreGuess({ lat: Number.NaN, lng: 0 }, memorialHall)).toThrow(RangeError);
  });
});
