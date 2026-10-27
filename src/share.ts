import { formatDay, formatPoints } from './format';
import { totalPoints, type RoundRecord } from './game';
import { MAX_POINTS, scoreForDistance } from './scoring';

/**
 * Score bands for the share squares, matching the rings on Home: green within 50 m, yellow within
 * 200 m, red beyond. Derived from the scoring so they stay true if it is retuned.
 */
export const GREEN_MIN_POINTS = scoreForDistance(50);
export const YELLOW_MIN_POINTS = scoreForDistance(200);

/** One square per round, by how many points it scored. */
export function roundEmoji(points: number): string {
  if (points >= GREEN_MIN_POINTS) return '🟩';
  if (points >= YELLOW_MIN_POINTS) return '🟨';
  return '🟥';
}

/**
 * The text players share, like Wordle's: the total, one square per round, and a link to play.
 * Never names a location or gives coordinates, so it can't spoil a round for anyone else. A daily
 * challenge (`daily` is its day) says so, so friends know they can play the same one.
 */
export function shareText(rounds: readonly RoundRecord[], url: string, daily?: string): string {
  const total = formatPoints(totalPoints(rounds));
  const possible = formatPoints(rounds.length * MAX_POINTS);
  return [
    `UDelaWhere ${daily ? `Daily, ${formatDay(daily)}: ` : ''}${total} / ${possible}`,
    rounds.map((round) => roundEmoji(round.points)).join(''),
    url,
  ].join('\n');
}

/** The game's home page wherever it is hosted: the live site, or localhost in development. */
export function siteUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href;
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** The parts of `navigator` that sharing uses, so tests can stand in for it. */
export type ShareNavigator = Partial<Pick<Navigator, 'share' | 'clipboard'>>;

/**
 * Opens the device's share sheet where there is one, and otherwise copies `text` to the
 * clipboard. A share sheet that fails for any reason other than the player closing it also falls
 * back to copying.
 */
export async function shareResult(
  text: string,
  nav: ShareNavigator = navigator,
): Promise<ShareOutcome> {
  if (nav.share) {
    try {
      await nav.share({ text });
      return 'shared';
    } catch (error) {
      // Closing the share sheet rejects with an AbortError: the player changed their mind.
      if ((error as Error | undefined)?.name === 'AbortError') return 'cancelled';
    }
  }
  // The clipboard is missing outside secure contexts (plain http other than localhost).
  if (!nav.clipboard) return 'failed';
  try {
    await nav.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
