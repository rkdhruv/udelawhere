import { describe, expect, it } from 'vitest';
import {
  difficultyPool,
  MIN_PLAYS,
  poolSizes,
  spotDifficulties,
  type MeasuredSpot,
} from './difficulty';

/** A spot the playtests measured `plays` times, scoring `expectedScore` on average. */
const spot = (id: string, expectedScore: number | null, plays = MIN_PLAYS): MeasuredSpot => ({
  id,
  expectedScore,
  plays,
});

/** Nine measured spots, a (easiest) to i (hardest). */
const NINE = 'abcdefghi'.split('').map((id, i) => spot(id, 4500 - i * 500));

const ids = (spots: readonly MeasuredSpot[]) => spots.map((s) => s.id);

describe('spotDifficulties', () => {
  it('makes the top third easy and the bottom third hard, leaving the middle to Mixed', () => {
    const tiers = spotDifficulties(NINE);
    expect([...tiers].sort()).toEqual([
      ['a', 'easy'],
      ['b', 'easy'],
      ['c', 'easy'],
      ['g', 'hard'],
      ['h', 'hard'],
      ['i', 'hard'],
    ]);
  });

  it('rounds the thirds down, so a spot is never both', () => {
    const tiers = spotDifficulties(NINE.slice(0, 5)); // Thirds of 1 each.
    expect([...tiers]).toEqual([
      ['a', 'easy'],
      ['e', 'hard'],
    ]);
  });

  it('makes no thirds with fewer than three measured spots', () => {
    expect(spotDifficulties(NINE.slice(0, 2)).size).toBe(0);
    expect(spotDifficulties([]).size).toBe(0);
  });

  it('leaves spots without a score, or without enough plays, to Mixed only', () => {
    const spots = [
      ...NINE.slice(0, 3),
      spot('unplayed', null, 0),
      spot('barely-played', 5000, MIN_PLAYS - 1),
      spot('scoreless', null, MIN_PLAYS),
    ];
    const tiers = spotDifficulties(spots);
    expect([...tiers.keys()].sort()).toEqual(['a', 'c']);
  });

  it('splits equal scores the same way whatever order the spots come in', () => {
    const tied = ['d', 'a', 'f', 'c', 'b', 'e'].map((id) => spot(id, 3000));
    const tiers = spotDifficulties(tied);
    expect([...tiers].sort()).toEqual([
      ['a', 'easy'],
      ['b', 'easy'],
      ['e', 'hard'],
      ['f', 'hard'],
    ]);
    expect(spotDifficulties([...tied].reverse())).toEqual(tiers);
  });
});

describe('difficultyPool and poolSizes', () => {
  const spots = [...NINE, spot('unplayed', null, 0)];

  it('plays every spot in Mixed, measured or not', () => {
    expect(ids(difficultyPool(spots, 'mixed'))).toEqual(ids(spots));
  });

  it('plays only the easy or hard spots otherwise', () => {
    expect(ids(difficultyPool(spots, 'easy'))).toEqual(['a', 'b', 'c']);
    expect(ids(difficultyPool(spots, 'hard'))).toEqual(['g', 'h', 'i']);
  });

  it('has nothing for Easy or Hard before any playtests', () => {
    const unmeasured = NINE.map((s) => ({ ...s, expectedScore: null, plays: 0 }));
    expect(difficultyPool(unmeasured, 'easy')).toEqual([]);
    expect(poolSizes(unmeasured)).toEqual({ easy: 0, mixed: 9, hard: 0 });
  });

  it('counts the spots of each difficulty', () => {
    expect(poolSizes(spots)).toEqual({ easy: 3, mixed: 10, hard: 3 });
  });
});
