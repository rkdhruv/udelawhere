import sharp from 'sharp';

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
