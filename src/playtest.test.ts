import { describe, expect, it } from 'vitest';
import type { RoundRecord } from './game';
import { parseGuesses, playtestFlag, playtestGuess, type PlaytestGuess } from './playtest';

const ROUND: RoundRecord = {
  locationId: 'laurel-hall',
  locationName: 'Laurel Hall',
  guess: { lat: 39.68, lng: -75.75 },
  actual: { lat: 39.681, lng: -75.751 },
  distanceMeters: 137.6,
  points: 1622,
};

const GUESS: PlaytestGuess = {
  player: 'dhruv',
  locationId: 'laurel-hall',
  points: 1622,
  distanceMeters: 138,
  at: '2026-11-10T15:04:05.000Z',
};

describe('playtestFlag', () => {
  it('turns recording on for a tester, as a tidy name', () => {
    expect(playtestFlag('?playtest=dhruv')).toBe('dhruv');
    expect(playtestFlag('?playtest=Dhruv%20Patel')).toBe('dhruv-patel');
    expect(playtestFlag('?foo=1&playtest=marcos')).toBe('marcos');
  });

  it('turns recording off', () => {
    expect(playtestFlag('?playtest=off')).toBe('off');
    expect(playtestFlag('?playtest=OFF')).toBe('off');
  });

  it('leaves recording alone without a usable name', () => {
    expect(playtestFlag('')).toBeNull();
    expect(playtestFlag('?other=1')).toBeNull();
    expect(playtestFlag('?playtest=')).toBeNull();
    expect(playtestFlag('?playtest=!!!')).toBeNull();
    expect(playtestFlag(`?playtest=${'a'.repeat(31)}`)).toBeNull();
  });
});

describe('playtestGuess', () => {
  it('keeps the spot and score, but not where it is or where the tester guessed', () => {
    const guess = playtestGuess('dhruv', ROUND, new Date('2026-11-10T15:04:05Z'));
    expect(guess).toEqual(GUESS);
  });
});

describe('parseGuesses', () => {
  it('reads a downloaded file or a stored list', () => {
    expect(parseGuesses({ guesses: [GUESS] })).toEqual([GUESS]);
    expect(parseGuesses([GUESS])).toEqual([GUESS]);
  });

  it('gives no guesses for anything else', () => {
    for (const saved of [null, undefined, 3, 'guesses', {}, { guesses: 'x' }]) {
      expect(parseGuesses(saved)).toEqual([]);
    }
  });

  it('skips malformed guesses but keeps the rest', () => {
    const bad = [
      { ...GUESS, player: '' },
      { ...GUESS, locationId: 7 },
      { ...GUESS, points: -1 },
      { ...GUESS, points: 12.5 },
      { ...GUESS, distanceMeters: '138' },
      { ...GUESS, at: 'yesterday' },
      null,
    ];
    expect(parseGuesses({ guesses: [...bad, GUESS] })).toEqual([GUESS]);
  });
});
