import type { LatLng } from './scoring';

/** One finished round: where the photo was, where the player guessed, and how it scored. */
export interface RoundRecord {
  locationId: string;
  locationName: string;
  guess: LatLng;
  actual: LatLng;
  distanceMeters: number;
  points: number;
}

/** Sum of points across all rounds. */
export function totalPoints(rounds: readonly RoundRecord[]): number {
  return rounds.reduce((sum, round) => sum + round.points, 0);
}
