import { describe, expect, it } from 'vitest';
import type { RoundRecord } from './game';
import { currentPhoto, isFinished, parseGame, type Game, type RoundPhoto } from './gameState';

const photo = (n: number): RoundPhoto => ({
  image: `photos/000000000000000${n}.jpg`,
  heading: n === 0 ? null : 90,
  tiles: n === 0 ? [{ width: 4096, cols: 8, rows: 4 }] : null,
});

const ROUND: RoundRecord = {
  locationId: 'laurel-hall',
  locationName: 'Laurel Hall',
  guess: { lat: 39.681, lng: -75.751 },
  actual: { lat: 39.68, lng: -75.753 },
  distanceMeters: 207.4,
  points: 1342,
};

const GAME: Game = {
  id: 'game-1',
  photos: [photo(0), photo(1)],
  rounds: [ROUND],
  difficulty: 'mixed',
};

describe('currentPhoto and isFinished', () => {
  it('play the photos in order', () => {
    expect(currentPhoto({ ...GAME, rounds: [] })).toEqual(photo(0));
    expect(currentPhoto(GAME)).toEqual(photo(1));
    expect(isFinished(GAME)).toBe(false);
  });

  it('end after the last photo', () => {
    const done = { ...GAME, rounds: [ROUND, ROUND] };
    expect(currentPhoto(done)).toBeUndefined();
    expect(isFinished(done)).toBe(true);
  });
});

describe('parseGame', () => {
  it('round-trips a game through JSON', () => {
    expect(parseGame(JSON.parse(JSON.stringify(GAME)))).toEqual(GAME);
  });

  it.each([
    ['nothing', null],
    ['a string', 'game'],
    ['a game from before #31, by location ids', { locationIds: ['spot-1'], guesses: [] }],
    ['no id', { ...GAME, id: '' }],
    ['no photos', { ...GAME, photos: [], rounds: [] }],
    ['a photo without an image', { ...GAME, photos: [{ ...photo(0), image: '' }] }],
    ['a photo with broken tiles', { ...GAME, photos: [{ ...photo(0), tiles: [{ width: 0 }] }] }],
    ['more rounds than photos', { ...GAME, rounds: [ROUND, ROUND, ROUND] }],
    ['a round without points', { ...GAME, rounds: [{ ...ROUND, points: undefined }] }],
    ['a guess that is not a point', { ...GAME, rounds: [{ ...ROUND, guess: { lat: '39' } }] }],
  ])('rejects %s', (_, saved) => {
    expect(parseGame(saved)).toBeNull();
  });
});
