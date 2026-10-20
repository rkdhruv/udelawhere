import data from '../data/locations.json';
import { previewPath } from './photoPaths';

/**
 * The fields of a `data/locations.json` entry that the game uses. The full entry is `Location` in
 * scripts/locations.ts.
 */
export interface CampusLocation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Photo path relative to the app root, such as `photos/north-green-mid.jpg`. */
  image: string;
}

/** Every spot a round can be played at. */
export const LOCATIONS: readonly CampusLocation[] = data;

/** URL of a location's photo, which also works when the app is hosted in a subpath. */
export function photoUrl(location: CampusLocation): string {
  return `${import.meta.env.BASE_URL}${location.image}`;
}

/** URL of the small preview of a location's photo, shown while the full photo downloads. */
export function previewUrl(location: CampusLocation): string {
  return `${import.meta.env.BASE_URL}${previewPath(location.image)}`;
}
