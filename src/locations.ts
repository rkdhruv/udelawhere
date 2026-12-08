import type { RoundPhoto } from './gameState';
import { previewPath, tilePath, type TileLevel } from './photoPaths';

/**
 * The fields of a `data/locations.json` entry that the game uses. The full entry is `Location` in
 * scripts/locations.ts. Only a build without Supabase has these in the browser (see gameServer.ts);
 * otherwise the player only ever gets a round's photo.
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

/**
 * URL of a file in public/, which also works when the app is hosted in a subpath. Vite keeps
 * BASE_URL exactly as configured, so it may lack the trailing slash (`/udelawhere-0f486a`).
 */
function publicUrl(path: string): string {
  return `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}${path}`;
}

/** URL of a photo. */
export function photoUrl({ image }: { image: string }): string {
  return publicUrl(image);
}

/** URL of the small preview of a photo, shown while the full photo downloads. */
export function previewUrl({ image }: { image: string }): string {
  return publicUrl(previewPath(image));
}

/** A photo cut into tiles, so the viewer can load just the part in view, at the zoom's detail. */
export interface PhotoTiles {
  /** Resolutions, smallest first. */
  levels: TileLevel[];
  /** URL of a tile; `level` indexes `levels`. */
  tileUrl: (col: number, row: number, level: number) => string;
}

// One object per photo, so the viewer sees the same tiles on every render.
const tilesByImage = new Map<string, PhotoTiles>();

/** The tiles of a round's photo at full resolution, if it has any. */
export function photoTiles({ image, tiles: levels }: RoundPhoto): PhotoTiles | undefined {
  if (!levels) return undefined;
  let tiles = tilesByImage.get(image);
  if (!tiles) {
    tiles = {
      levels,
      tileUrl: (col, row, level) => publicUrl(tilePath(image, levels[level].width, col, row)),
    };
    tilesByImage.set(image, tiles);
  }
  return tiles;
}
