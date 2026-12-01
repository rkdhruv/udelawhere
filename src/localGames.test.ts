import { describe, expect, it } from 'vitest';
import type { CampusLocation } from './locations';
import { LOCATIONS, localGames, pickLocations, roundPhoto } from './localGames';
import { scoreGuess } from './scoring';

const spot = (n: number): CampusLocation => ({
  id: `spot-${n}`,
  name: `Spot ${n}`,
  lat: 39.68 + n / 1000,
  lng: -75.75,
  heading: null,
  image: `photos/spot-${n}.jpg`,
});

const EIGHT_SPOTS = Array.from({ length: 8 }, (_, n) => spot(n));

/** A stand-in for Math.random that returns `values` in turn. */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

const ids = (locations: CampusLocation[]) => locations.map((location) => location.id);

describe('pickLocations', () => {
  it('picks different locations', () => {
    for (let trial = 0; trial < 50; trial++) {
      const picked = pickLocations(EIGHT_SPOTS, 5);
      expect(new Set(ids(picked)).size).toBe(5);
    }
  });

  it('plays every location once when there are fewer than the rounds asked for', () => {
    expect(ids(pickLocations(EIGHT_SPOTS.slice(0, 3), 5)).sort()).toEqual([
      'spot-0',
      'spot-1',
      'spot-2',
    ]);
  });

  it('picks each location uniformly from those left', () => {
    expect(ids(pickLocations(EIGHT_SPOTS, 3, sequence(0)))).toEqual(['spot-0', 'spot-1', 'spot-2']);
    expect(ids(pickLocations(EIGHT_SPOTS, 3, sequence(0.999)))).toEqual([
      'spot-7',
      'spot-0',
      'spot-1',
    ]);
  });

  it('leaves the list it picks from alone', () => {
    const copy = [...EIGHT_SPOTS];
    pickLocations(EIGHT_SPOTS, 5, sequence(0.999));
    expect(EIGHT_SPOTS).toEqual(copy);
  });
});

describe('localGames', () => {
  it('hands out photos only, and scores each guess against its location', async () => {
    const { id, photos } = await localGames.start(3);
    expect(photos).toHaveLength(3);
    for (const photo of photos)
      expect(Object.keys(photo).sort()).toEqual(['heading', 'image', 'tiles']);

    const location = LOCATIONS.find((l) => l.image === photos[1].image)!;
    expect(photos[1]).toEqual(roundPhoto(location));
    const guess = { lat: 39.68, lng: -75.75 };
    const actual = { lat: location.lat, lng: location.lng };
    expect(await localGames.guess(id, 2, guess)).toEqual({
      locationId: location.id,
      locationName: location.name,
      guess,
      actual,
      ...scoreGuess(guess, actual),
    });
  });

  it("refuses a game or round it doesn't have", async () => {
    const { id } = await localGames.start(3);
    await expect(localGames.guess(id, 4, { lat: 0, lng: 0 })).rejects.toThrow();
    await expect(localGames.guess('nope', 1, { lat: 0, lng: 0 })).rejects.toThrow();
  });
});
