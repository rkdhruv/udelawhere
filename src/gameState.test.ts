import { describe, expect, it } from 'vitest';
import {
  ROUNDS_PER_GAME,
  currentLocation,
  isFinished,
  loadGame,
  newGame,
  recordGuess,
  saveGame,
} from './gameState';
import type { CampusLocation } from './locations';
import { scoreGuess } from './scoring';

const spot = (n: number): CampusLocation => ({
  id: `spot-${n}`,
  name: `Spot ${n}`,
  lat: 39.68 + n / 1000,
  lng: -75.75,
  image: `photos/spot-${n}.jpg`,
});

const EIGHT_SPOTS = Array.from({ length: 8 }, (_, n) => spot(n));

/** A stand-in for Math.random that returns `values` in turn. */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

const ids = (locations: CampusLocation[]) => locations.map((location) => location.id);

describe('newGame', () => {
  it(`picks ${ROUNDS_PER_GAME} different locations by default`, () => {
    for (let trial = 0; trial < 50; trial++) {
      const game = newGame(EIGHT_SPOTS);
      expect(game.locations).toHaveLength(ROUNDS_PER_GAME);
      expect(new Set(ids(game.locations)).size).toBe(ROUNDS_PER_GAME);
      expect(game.rounds).toEqual([]);
    }
  });

  it('plays every location once when there are fewer than the rounds asked for', () => {
    const game = newGame(EIGHT_SPOTS.slice(0, 3), 5);
    expect(ids(game.locations).sort()).toEqual(['spot-0', 'spot-1', 'spot-2']);
  });

  it('picks each location uniformly from those left', () => {
    // 0 takes the first location left, and just under 1 takes the last. A pick swaps places with
    // the location it replaces, so taking spot-7 first moves spot-0 to the end.
    expect(ids(newGame(EIGHT_SPOTS, 3, sequence(0)).locations)).toEqual([
      'spot-0',
      'spot-1',
      'spot-2',
    ]);
    expect(ids(newGame(EIGHT_SPOTS, 3, sequence(0.999)).locations)).toEqual([
      'spot-7',
      'spot-0',
      'spot-1',
    ]);
  });

  it('leaves the list it picks from alone', () => {
    const before = ids(EIGHT_SPOTS);
    newGame(EIGHT_SPOTS, 5, sequence(0.999));
    expect(ids(EIGHT_SPOTS)).toEqual(before);
  });
});

describe('recordGuess', () => {
  const game = newGame(EIGHT_SPOTS, 2, sequence(0));
  const guess = { lat: 39.6801, lng: -75.7501 };

  it('scores the guess against the current location and moves to the next round', () => {
    expect(currentLocation(game)?.id).toBe('spot-0');

    const next = recordGuess(game, guess);
    const actual = { lat: spot(0).lat, lng: spot(0).lng };
    expect(next.rounds).toEqual([
      {
        locationId: 'spot-0',
        locationName: 'Spot 0',
        guess,
        actual,
        ...scoreGuess(guess, actual),
      },
    ]);
    expect(currentLocation(next)?.id).toBe('spot-1');
    expect(game.rounds).toEqual([]);
  });

  it('finishes after the last round and ignores guesses after that', () => {
    const done = recordGuess(recordGuess(game, guess), guess);
    expect(isFinished(done)).toBe(true);
    expect(currentLocation(done)).toBeUndefined();
    expect(recordGuess(done, guess)).toBe(done);
  });
});

describe('saveGame and loadGame', () => {
  const game = recordGuess(newGame(EIGHT_SPOTS, 3), { lat: 39.681, lng: -75.751 });

  it('round-trip a game through JSON', () => {
    const saved = JSON.parse(JSON.stringify(saveGame(game)));
    expect(loadGame(saved, EIGHT_SPOTS)).toEqual(game);
  });

  it('save only the location ids and the guesses', () => {
    expect(saveGame(game)).toEqual({
      locationIds: ids(game.locations),
      guesses: [{ lat: 39.681, lng: -75.751 }],
    });
  });

  it("keep a daily challenge's day", () => {
    const daily = { ...game, daily: '2026-10-27' };
    const saved = JSON.parse(JSON.stringify(saveGame(daily)));
    expect(saved.daily).toBe('2026-10-27');
    expect(loadGame(saved, EIGHT_SPOTS)).toEqual(daily);
    expect(recordGuess(daily, { lat: 39.68, lng: -75.75 }).daily).toBe('2026-10-27');
  });

  it.each([
    ['nothing', null],
    ['a string', 'game'],
    ['no locations', { locationIds: [], guesses: [] }],
    ['a repeated location', { locationIds: ['spot-1', 'spot-1'], guesses: [] }],
    ['a location that no longer exists', { locationIds: ['spot-1', 'gone'], guesses: [] }],
    [
      'more guesses than rounds',
      { locationIds: ['spot-1'], guesses: [game.rounds[0].guess, game.rounds[0].guess] },
    ],
    [
      'a guess that is not a point',
      { locationIds: ['spot-1'], guesses: [{ lat: '39.68', lng: -75.75 }] },
    ],
    ['no guesses list', { locationIds: ['spot-1'] }],
    ['a daily day that is not a date', { locationIds: ['spot-1'], guesses: [], daily: 'today' }],
  ])('reject %s', (_, saved) => {
    expect(loadGame(saved, EIGHT_SPOTS)).toBeNull();
  });
});
