// Writes a web-sized, metadata-free copy and a small preview of each location's photo to public/,
// where the app serves them from. Photos wider than the web copy are also cut into tiles at their
// full resolution, listed in data/tiles.json, so the viewer can show every pixel. Skips files that
// are already up to date unless run with --force.
// Usage: npm run photos:web [-- --force]

import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { previewPath, tileFolder, tilePath, type TileLevel } from '../src/photoPaths.ts';
import { PHOTO_EXTENSIONS, idFromFilename, type Location } from './locations.ts';
import {
  PREVIEW_QUALITY,
  PREVIEW_WIDTH,
  WEB_QUALITY,
  WEB_WIDTH,
  makeTiles,
  makeWebPhoto,
  tileLevels,
} from './web-photo.ts';

const root = path.join(import.meta.dirname, '..');
const photosDir = path.join(root, 'photos');
const publicDir = path.join(root, 'public');
const force = process.argv.includes('--force');

/** Previews over this size defeat their purpose on a slow connection. */
const PREVIEW_MAX_BYTES = 100_000;

const locations = JSON.parse(
  await readFile(path.join(root, 'data', 'locations.json'), 'utf8'),
) as Location[];

const tilesFile = path.join(root, 'data', 'tiles.json');
const previousTiles = JSON.parse(await readFile(tilesFile, 'utf8').catch(() => '{}')) as Record<
  string,
  TileLevel[]
>;

const originals = new Map<string, string>();
for (const file of await readdir(photosDir)) {
  if (PHOTO_EXTENSIONS.test(file)) originals.set(idFromFilename(file), path.join(photosDir, file));
}

const modifiedAt = (file: string) =>
  stat(file).then(
    (stats) => stats.mtimeMs,
    () => null,
  );

let built = 0;
let upToDate = 0;
let tileSets = 0;

/** Writes `destination` from `source` unless it is newer than the source already. */
async function build(
  id: string,
  source: string | undefined,
  image: string,
  width: number,
  quality: number,
  { maxBytes = Infinity } = {},
): Promise<void> {
  const destination = path.join(publicDir, image);
  const sourceTime = source ? await modifiedAt(source) : null;
  const destinationTime = await modifiedAt(destination);

  if (!source || sourceTime === null) {
    if (destinationTime === null) {
      console.warn(`warning: ${id}: no photo in photos/ to build public/${image} from`);
    } else {
      upToDate += 1;
    }
    return;
  }
  if (!force && destinationTime !== null && destinationTime >= sourceTime) {
    upToDate += 1;
    return;
  }

  await mkdir(path.dirname(destination), { recursive: true });
  const result = await makeWebPhoto(source, destination, width, quality);
  if (result.width !== result.height * 2) {
    console.warn(
      `warning: ${id}: ${result.width}x${result.height} is not 2:1; the 360 viewer expects an equirectangular panorama`,
    );
  }
  if (result.bytes > maxBytes) {
    console.warn(`warning: ${id}: public/${image} is over ${maxBytes / 1e3} KB; lower its quality`);
  }
  console.log(`${image}: ${result.width}x${result.height}, ${(result.bytes / 1e3).toFixed(0)} KB`);
  built += 1;
}

/**
 * Cuts the original into tiles at its full resolution unless they're newer than it already, and
 * returns their levels. Without the original, keeps tiles built earlier; with an original no
 * wider than the web copy, there are none.
 */
async function buildTiles(
  { id, image }: Location,
  source: string | undefined,
): Promise<TileLevel[] | undefined> {
  const lastTile = (levels: TileLevel[]) => {
    const top = levels[levels.length - 1];
    return path.join(publicDir, tilePath(image, top.width, top.cols - 1, top.rows - 1));
  };
  const previous = previousTiles[id];
  if (!source) {
    return previous && (await modifiedAt(lastTile(previous))) !== null ? previous : undefined;
  }

  const levels = tileLevels((await sharp(source).metadata()).width);
  const folder = path.join(publicDir, tileFolder(image));
  if (levels.length === 0) {
    await rm(folder, { recursive: true, force: true });
    return undefined;
  }
  const lastTileTime = await modifiedAt(lastTile(levels));
  const unchanged = JSON.stringify(previous) === JSON.stringify(levels);
  if (!force && unchanged && lastTileTime !== null && lastTileTime >= (await modifiedAt(source))!) {
    return levels;
  }

  await rm(folder, { recursive: true, force: true });
  const bytes = await makeTiles(source, levels, (width, col, row) =>
    path.join(publicDir, tilePath(image, width, col, row)),
  );
  const sizes = levels.map((level) => `${level.width}x${level.width / 2}`).join(', ');
  console.log(`${tileFolder(image)}/: ${sizes} tiles, ${(bytes / 1e6).toFixed(1)} MB`);
  tileSets += 1;
  return levels;
}

const tiles: Record<string, TileLevel[]> = {};
for (const location of locations) {
  const original = originals.get(location.id);
  await build(location.id, original, location.image, WEB_WIDTH, WEB_QUALITY);

  // Without the original, the committed full-size copy is a fine source for the preview.
  const fullCopy = path.join(publicDir, location.image);
  const preview = previewPath(location.image);
  await build(location.id, original ?? fullCopy, preview, PREVIEW_WIDTH, PREVIEW_QUALITY, {
    maxBytes: PREVIEW_MAX_BYTES,
  });

  const levels = await buildTiles(location, original);
  if (levels) tiles[location.id] = levels;
}

await writeFile(tilesFile, `${JSON.stringify(tiles, null, 2)}\n`);

console.log(
  `Built ${built} photo(s) and ${tileSets} tile set(s); ${upToDate} photo(s) already up to date`,
);
