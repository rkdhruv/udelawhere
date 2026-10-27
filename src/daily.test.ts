import { describe, expect, it } from 'vitest';
import { DAILY_ROUNDS, dailyDate, dailyGame, seededRandom, todaysChallenge } from './daily';
import { isFinished, newGame, recordGuess, saveGame } from './gameState';
import { LOCATIONS, type CampusLocation } from './locations';

const spot = (n: number): CampusLocation => ({
  id: `spot-${String(n).padStart(2, '0')}`,
  name: `Spot ${n}`,
  lat: 39.68 + n / 1000,
  lng: -75.75,
  image: `photos/spot-${n}.jpg`,
});

const TWENTY_SPOTS = Array.from({ length: 20 }, (_, n) => spot(n));

const ids = (game: { locations: CampusLocation[] }) =>
  game.locations.map((location) => location.id);

/** `count` days in a row from `first`, as YYYY-MM-DD. */
function days(first: string, count: number): string[] {
  const start = Date.parse(`${first}T12:00:00Z`);
  return Array.from({ length: count }, (_, i) =>
    new Date(start + i * 86_400_000).toISOString().slice(0, 10),
  );
}

describe('dailyDate', () => {
  it('turns over at midnight in New York during daylight saving time', () => {
    expect(dailyDate(new Date('2026-10-27T03:59:59Z'))).toBe('2026-10-26');
    expect(dailyDate(new Date('2026-10-27T04:00:00Z'))).toBe('2026-10-27');
  });

  it('turns over at midnight in New York during standard time', () => {
    expect(dailyDate(new Date('2026-12-01T04:59:59Z'))).toBe('2026-11-30');
    expect(dailyDate(new Date('2026-12-01T05:00:00Z'))).toBe('2026-12-01');
  });

  it('pads the month and day', () => {
    expect(dailyDate(new Date('2027-01-05T15:00:00Z'))).toBe('2027-01-05');
  });
});

describe('seededRandom', () => {
  const draw = (random: () => number, count: number) => Array.from({ length: count }, random);

  it('gives the same numbers for the same seed', () => {
    expect(draw(seededRandom('2026-10-27'), 20)).toEqual(draw(seededRandom('2026-10-27'), 20));
  });

  it('gives different numbers for a different seed', () => {
    expect(draw(seededRandom('2026-10-27'), 20)).not.toEqual(draw(seededRandom('2026-10-28'), 20));
  });

  it('spreads its numbers evenly from 0 up to 1', () => {
    const counts = Array<number>(10).fill(0);
    for (const value of draw(seededRandom('spread'), 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      counts[Math.floor(value * 10)]++;
    }
    for (const count of counts) {
      expect(count).toBeGreaterThan(850);
      expect(count).toBeLessThan(1150);
    }
  });
});

describe('dailyGame', () => {
  it('gives the same locations in the same order for the same date', () => {
    expect(ids(dailyGame(TWENTY_SPOTS, '2026-10-27'))).toEqual(
      ids(dailyGame(TWENTY_SPOTS, '2026-10-27')),
    );
  });

  it('gives different locations on different dates', () => {
    expect(ids(dailyGame(TWENTY_SPOTS, '2026-10-27'))).not.toEqual(
      ids(dailyGame(TWENTY_SPOTS, '2026-10-28')),
    );
    const games = days('2026-10-01', 60).map((date) => ids(dailyGame(TWENTY_SPOTS, date)).join());
    expect(new Set(games).size).toBeGreaterThanOrEqual(58);
  });

  it(`plays ${DAILY_ROUNDS} different locations, marked with the day`, () => {
    const game = dailyGame(TWENTY_SPOTS, '2026-10-27');
    expect(game.locations).toHaveLength(DAILY_ROUNDS);
    expect(new Set(ids(game)).size).toBe(DAILY_ROUNDS);
    expect(game.rounds).toEqual([]);
    expect(game.daily).toBe('2026-10-27');
  });

  it('plays every location once when there are fewer, in an order that changes by day', () => {
    const three = TWENTY_SPOTS.slice(0, 3);
    const games = days('2026-10-01', 30).map((date) => ids(dailyGame(three, date)));
    for (const game of games) expect([...game].sort()).toEqual(ids({ locations: three }));
    expect(new Set(games.map((game) => game.join())).size).toBeGreaterThan(1);
  });

  it('caps at the locations there are today', () => {
    const plays = Math.min(DAILY_ROUNDS, LOCATIONS.length);
    expect(dailyGame(LOCATIONS, '2026-10-27').locations).toHaveLength(plays);
  });

  it('does not depend on the order the locations are listed in', () => {
    expect(ids(dailyGame([...TWENTY_SPOTS].reverse(), '2026-10-27'))).toEqual(
      ids(dailyGame(TWENTY_SPOTS, '2026-10-27')),
    );
  });
});

describe('todaysChallenge', () => {
  const today = '2026-10-27';
  const guess = { lat: 39.681, lng: -75.751 };
  const playRounds = (rounds: number, date = today) => {
    let game = dailyGame(TWENTY_SPOTS, date);
    for (let i = 0; i < rounds; i++) game = recordGuess(game, guess);
    return JSON.parse(JSON.stringify(saveGame(game)));
  };

  it("starts today's challenge when nothing is saved", () => {
    expect(todaysChallenge(null, TWENTY_SPOTS, today)).toEqual(dailyGame(TWENTY_SPOTS, today));
  });

  it("shows the earlier result once today's challenge is played", () => {
    const game = todaysChallenge(playRounds(DAILY_ROUNDS), TWENTY_SPOTS, today);
    expect(isFinished(game)).toBe(true);
    expect(game.rounds).toHaveLength(DAILY_ROUNDS);
    expect(ids(game)).toEqual(ids(dailyGame(TWENTY_SPOTS, today)));
  });

  it("picks up today's challenge where the player left it", () => {
    const game = todaysChallenge(playRounds(2), TWENTY_SPOTS, today);
    expect(game.rounds.map((round) => round.guess)).toEqual([guess, guess]);
    expect(game.daily).toBe(today);
  });

  it("starts a new challenge once yesterday's is over", () => {
    const game = todaysChallenge(playRounds(DAILY_ROUNDS, '2026-10-26'), TWENTY_SPOTS, today);
    expect(game).toEqual(dailyGame(TWENTY_SPOTS, today));
  });

  it('ignores a normal game, or anything it cannot read', () => {
    const normal = saveGame(recordGuess(newGame(TWENTY_SPOTS), guess));
    for (const saved of [normal, 'daily', { locationIds: ['gone'], guesses: [], daily: today }]) {
      expect(todaysChallenge(saved, TWENTY_SPOTS, today)).toEqual(dailyGame(TWENTY_SPOTS, today));
    }
  });
});
