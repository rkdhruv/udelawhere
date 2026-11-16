import data from '../data/locations.json';
import tileData from '../data/tiles.json';
import { previewPath, tilePath, type TileLevel } from './photoPaths';

/**
 * The fields of a `data/locations.json` entry that the game uses. The full entry is `Location` in
 * scripts/locations.ts.
 */
export interface CampusLocation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /**
   * Compass bearing of the photo's centre, in degrees clockwise from true north, or null if
   * unknown. Bearings grow to the right across the photo, as the viewer's yaw does.
   */
  heading: number | null;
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

/** A photo cut into tiles, so the viewer can load just the part in view, at the zoom's detail. */
export interface PhotoTiles {
  /** Resolutions, smallest first. */
  levels: TileLevel[];
  /** URL of a tile; `level` indexes `levels`. */
  tileUrl: (col: number, row: number, level: number) => string;
}

/** Tile levels by location id, written by `npm run photos:web` for photos wider than 4096. */
const TILE_LEVELS: Record<string, TileLevel[] | undefined> = tileData;

// One object per location, so the viewer sees the same tiles on every render.
const tilesById = new Map<string, PhotoTiles>();
for (const location of LOCATIONS) {
  const levels = TILE_LEVELS[location.id];
  if (!levels) continue;
  tilesById.set(location.id, {
    levels,
    tileUrl: (col, row, level) =>
      publicUrl(tilePath(location.image, levels[level].width, col, row)),
  });
}

/** The tiles of a location's photo at full resolution, if it has any. */
export function photoTiles(location: CampusLocation): PhotoTiles | undefined {
  return tilesById.get(location.id);
}
