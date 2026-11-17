import { describe, expect, it } from 'vitest';
import type { PlaytestGuess } from '../src/playtest.ts';
import { expectedScores, uniqueGuesses } from './playtests.ts';

let clock = 0;

/** A guess at `locationId`, each at a new time unless `at` is given. */
function guess(locationId: string, points: number, player = 'dhruv', at?: string): PlaytestGuess {
  clock += 1;
  return {
    player,
    locationId,
    points,
    distanceMeters: 100,
    at: at ?? new Date(Date.UTC(2026, 10, 10, 12, 0, clock)).toISOString(),
  };
}

describe('uniqueGuesses', () => {
  it('drops the same guess downloaded twice', () => {
    const first = guess('laurel-hall', 4000);
    const second = guess('laurel-hall', 2000);
    expect(uniqueGuesses([first, second, { ...first }, { ...second }])).toEqual([first, second]);
  });

  it('keeps guesses that differ only in tester or spot', () => {
    const at = '2026-11-10T12:00:00.000Z';
    const guesses = [
      guess('laurel-hall', 4000, 'dhruv', at),
      guess('laurel-hall', 4000, 'marcos', at),
      guess('ud-fountain', 4000, 'dhruv', at),
    ];
    expect(uniqueGuesses(guesses)).toEqual(guesses);
  });
});

describe('expectedScores', () => {
  it('averages the points per location, rounded', () => {
    const { scores } = expectedScores(
      ['laurel-hall', 'ud-fountain'],
      [
        guess('laurel-hall', 5000),
        guess('laurel-hall', 2000, 'marcos'),
        guess('laurel-hall', 1001, 'felix'),
        guess('ud-fountain', 0),
      ],
    );
    expect(scores.get('laurel-hall')).toEqual({ expectedScore: 2667, plays: 3, players: 3 });
    expect(scores.get('ud-fountain')).toEqual({ expectedScore: 0, plays: 1, players: 1 });
  });

  it('gives a location with no plays no expected score', () => {
    const { scores } = expectedScores(
      ['laurel-hall', 'perkins-lounge'],
      [guess('laurel-hall', 10)],
    );
    expect(scores.get('perkins-lounge')).toEqual({ expectedScore: null, plays: 0, players: 0 });
  });

  it('counts each tester once however often they played', () => {
    const { scores } = expectedScores(
      ['laurel-hall'],
      [guess('laurel-hall', 100), guess('laurel-hall', 200), guess('laurel-hall', 300, 'justin')],
    );
    expect(scores.get('laurel-hall')).toEqual({ expectedScore: 200, plays: 3, players: 2 });
  });

  it('counts a guess downloaded twice once', () => {
    const once = guess('laurel-hall', 5000);
    const { scores } = expectedScores(
      ['laurel-hall'],
      [once, { ...once }, guess('laurel-hall', 0)],
    );
    expect(scores.get('laurel-hall')).toEqual({ expectedScore: 2500, plays: 2, players: 1 });
  });

  it('reports guesses at locations it does not know, once each', () => {
    const { scores, unknown } = expectedScores(
      ['laurel-hall'],
      [guess('old-main', 100), guess('gone', 100), guess('old-main', 100)],
    );
    expect(unknown).toEqual(['gone', 'old-main']);
    expect(scores.get('laurel-hall')!.plays).toBe(0);
  });
});
