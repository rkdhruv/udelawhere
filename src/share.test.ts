import { describe, expect, it, vi } from 'vitest';
import type { RoundRecord } from './game';
import { scoreForDistance } from './scoring';
import {
  GREEN_MIN_POINTS,
  YELLOW_MIN_POINTS,
  roundEmoji,
  shareResult,
  shareText,
  type ShareNavigator,
} from './share';

const URL = 'https://pages.eecis.udel.edu/udelawhere-0f486a/';

function round(locationName: string, lat: number, lng: number, points: number): RoundRecord {
  return {
    locationId: locationName.toLowerCase().replace(/\W+/g, '-'),
    locationName,
    guess: { lat: lat + 0.001, lng: lng - 0.001 },
    actual: { lat, lng },
    distanceMeters: 120,
    points,
  };
}

const ROUNDS = [
  round('Gore Hall crosswalk', 39.6801, -75.75369, 5000),
  round('North Green, middle', 39.68029, -75.75237, 2500),
  round('In front of Evans Hall', 39.68014, -75.7518, 300),
];

describe('roundEmoji', () => {
  it('is green within 50 m, yellow within 200 m, and red beyond', () => {
    expect(roundEmoji(scoreForDistance(0))).toBe('🟩');
    expect(roundEmoji(scoreForDistance(50))).toBe('🟩');
    expect(roundEmoji(scoreForDistance(51))).toBe('🟨');
    expect(roundEmoji(scoreForDistance(200))).toBe('🟨');
    expect(roundEmoji(scoreForDistance(201))).toBe('🟥');
    expect(roundEmoji(0)).toBe('🟥');
  });

  it('switches exactly at the band edges', () => {
    expect(roundEmoji(GREEN_MIN_POINTS)).toBe('🟩');
    expect(roundEmoji(GREEN_MIN_POINTS - 1)).toBe('🟨');
    expect(roundEmoji(YELLOW_MIN_POINTS)).toBe('🟨');
    expect(roundEmoji(YELLOW_MIN_POINTS - 1)).toBe('🟥');
  });
});

describe('shareText', () => {
  it('gives the total, a square per round in order, and the link', () => {
    expect(shareText(ROUNDS, URL)).toBe(`UDelaWhere 7,800 / 15,000\n🟩🟨🟥\n${URL}`);
  });

  it("names the daily challenge's day", () => {
    expect(shareText(ROUNDS, URL, '2026-10-27')).toBe(
      `UDelaWhere Daily, October 27: 7,800 / 15,000\n🟩🟨🟥\n${URL}`,
    );
  });

  it.each([
    ['', undefined],
    [' from a daily challenge', '2026-10-27'],
  ])('never gives away a location%s', (_, daily) => {
    const text = shareText(ROUNDS, URL, daily);
    for (const { locationId, locationName, guess, actual } of ROUNDS) {
      expect(text).not.toContain(locationName);
      expect(text).not.toContain(locationId);
      for (const { lat, lng } of [guess, actual]) {
        expect(text).not.toContain(String(lat));
        expect(text).not.toContain(String(lng));
      }
    }
    // Nothing that looks like a coordinate, such as 39.68 or -75.75.
    expect(text).not.toMatch(/-?\d+\.\d{2,}/);
  });
});

describe('shareResult', () => {
  const clipboard = () => ({ writeText: vi.fn().mockResolvedValue(undefined) });

  it('uses the share sheet when there is one', async () => {
    const nav = { share: vi.fn().mockResolvedValue(undefined), clipboard: clipboard() };
    expect(await shareResult('hi', nav as unknown as ShareNavigator)).toBe('shared');
    expect(nav.share).toHaveBeenCalledWith({ text: 'hi' });
    expect(nav.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('does nothing more when the player closes the share sheet', async () => {
    const closed = new DOMException('Share canceled', 'AbortError');
    const nav = { share: vi.fn().mockRejectedValue(closed), clipboard: clipboard() };
    expect(await shareResult('hi', nav as unknown as ShareNavigator)).toBe('cancelled');
    expect(nav.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('copies instead when the share sheet fails', async () => {
    const blocked = new DOMException('Not allowed', 'NotAllowedError');
    const nav = { share: vi.fn().mockRejectedValue(blocked), clipboard: clipboard() };
    expect(await shareResult('hi', nav as unknown as ShareNavigator)).toBe('copied');
    expect(nav.clipboard.writeText).toHaveBeenCalledWith('hi');
  });

  it('copies when there is no share sheet', async () => {
    const nav = { clipboard: clipboard() };
    expect(await shareResult('hi', nav as unknown as ShareNavigator)).toBe('copied');
    expect(nav.clipboard.writeText).toHaveBeenCalledWith('hi');
  });

  it('fails when it can neither share nor copy', async () => {
    expect(await shareResult('hi', {})).toBe('failed');
    const denied = { writeText: vi.fn().mockRejectedValue(new Error('denied')) };
    expect(await shareResult('hi', { clipboard: denied } as unknown as ShareNavigator)).toBe(
      'failed',
    );
  });
});
