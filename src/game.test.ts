import { describe, expect, it } from 'vitest';
import { totalPoints, type RoundRecord } from './game';

function round(points: number): RoundRecord {
  const spot = { lat: 39.68, lng: -75.75 };
  return {
    locationId: 'spot',
    locationName: 'Spot',
    guess: spot,
    actual: spot,
    distanceMeters: 0,
    points,
  };
}

describe('totalPoints', () => {
  it('is zero with no rounds', () => {
    expect(totalPoints([])).toBe(0);
  });

  it('adds up every round', () => {
    expect(totalPoints([round(5000), round(3826), round(0)])).toBe(8826);
  });
});
