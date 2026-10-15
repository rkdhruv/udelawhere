import locations from '../data/locations.json';
import type { RoundRecord } from './game';
import { scoreGuess } from './scoring';

/**
 * How far each sample guess is off from the true location, in degrees. Roughly 6 m, 60 m, and
 * 300 m on campus, so the summary shows a bullseye, a near miss, and a far miss.
 */
const GUESS_OFFSETS = [
  { lat: 0.00004, lng: -0.00004 },
  { lat: -0.0004, lng: 0.0005 },
  { lat: 0.0021, lng: -0.0025 },
];

/**
 * Placeholder rounds for the summary screen until game state (#11) records real ones. Built from
 * the real locations and scoring, so names and points stay true to the data.
 */
export const SAMPLE_ROUNDS: RoundRecord[] = locations.map((location, i) => {
  const actual = { lat: location.lat, lng: location.lng };
  const offset = GUESS_OFFSETS[i % GUESS_OFFSETS.length];
  const guess = { lat: actual.lat + offset.lat, lng: actual.lng + offset.lng };
  return {
    locationId: location.id,
    locationName: location.name,
    guess,
    actual,
    ...scoreGuess(guess, actual),
  };
});
