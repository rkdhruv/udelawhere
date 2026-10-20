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

/**
 * URL of a file in public/, which also works when the app is hosted in a subpath. Vite keeps
 * BASE_URL exactly as configured, so it may lack the trailing slash (`/udelawhere-0f486a`).
 */
function publicUrl(path: string): string {
  return `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}${path}`;
}

/** URL of a location's photo. */
export function photoUrl(location: CampusLocation): string {
  return publicUrl(location.image);
}

/** URL of the small preview of a location's photo, shown while the full photo downloads. */
export function previewUrl(location: CampusLocation): string {
  return publicUrl(previewPath(location.image));
}
