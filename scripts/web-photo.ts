import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { TileLevel } from '../src/photoPaths.ts';

/**
 * Width of the served panoramas. 4096 x 2048 stays inside the WebGL texture limit of older phones
 * and comes out around 1-2 MB, against 3-5 MB for the 8192-wide originals.
 */
export const WEB_WIDTH = 4096;
export const WEB_QUALITY = 80;

/**
 * Width of the preview shown while the full photo downloads. At quality 70 our photos come out
 * around 80 KB, against 1.4-1.9 MB for the full ones.
 */
export const PREVIEW_WIDTH = 1024;
export const PREVIEW_QUALITY = 70;

/**
 * Largest side of a tile. Tiles let the viewer show a photo wider than the WebGL limit: it
 * downloads only the tiles in view, each its own small texture.
 */
export const TILE_SIZE = 512;

export interface WebPhotoResult {
  width: number;
  height: number;
  bytes: number;
}

/**
 * Writes a resized, compressed copy of a panorama with all metadata stripped. sharp drops EXIF and
 * XMP unless asked to keep them, so GPS can't leak to players through the served file.
 */
export async function makeWebPhoto(
  source: string,
  destination: string,
  width = WEB_WIDTH,
  quality = WEB_QUALITY,
): Promise<WebPhotoResult> {
  const info = await sharp(source)
    .rotate() // apply any EXIF orientation before it is stripped
    .resize({ width, withoutEnlargement: true })
    .jpeg({ quality, mozjpeg: true })
    .toFile(destination);
  return { width: info.width, height: info.height, bytes: info.size };
}

/**
 * The resolutions to tile a panorama `width` pixels wide at, smallest first: its full width, then
 * halves down to the first at or under the web copy's width, for small screens. None for a
 * panorama no wider than the web copy, which already has all its detail. The viewer needs
 * power-of-2 columns and rows, so each width is trimmed to a multiple of its columns.
 */
export function tileLevels(width: number): TileLevel[] {
  const levels: TileLevel[] = [];
  if (width <= WEB_WIDTH) return levels;
  for (let w = width; ; w = Math.floor(w / 2)) {
    let cols = 2;
    while (w / cols > TILE_SIZE) cols *= 2;
    levels.unshift({ width: w - (w % cols), cols, rows: cols / 2 });
    if (w <= WEB_WIDTH) return levels;
  }
}

/**
 * Cuts a panorama into square tiles at each level, written to `destination(width, col, row)`,
 * with all metadata stripped like the web copy. Writes the largest level's last tile last, so
 * its presence means the set is complete. Returns the total size in bytes.
 */
export async function makeTiles(
  source: string,
  levels: TileLevel[],
  destination: (width: number, col: number, row: number) => string,
  quality = WEB_QUALITY,
): Promise<number> {
  let bytes = 0;
  for (const { width, cols, rows } of levels) {
    const size = width / cols;
    const { data, info } = await sharp(source)
      .rotate()
      .resize({ width, height: width / 2, fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const raw = { width: info.width, height: info.height, channels: info.channels };
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const file = destination(width, col, row);
        await mkdir(path.dirname(file), { recursive: true });
        const tile = await sharp(data, { raw })
          .extract({ left: col * size, top: row * size, width: size, height: size })
          .jpeg({ quality, mozjpeg: true })
          .toFile(file);
        bytes += tile.size;
      }
    }
  }
  return bytes;
}
