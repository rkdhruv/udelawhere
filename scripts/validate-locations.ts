// Checks data/locations.json and the photos in public/photos/ for mistakes that would break rounds:
// missing or mistyped fields, duplicate ids, missing or non-2:1 photos or previews, off-campus
// coordinates, and tiles in data/tiles.json that are missing or the viewer can't show.
// Exits with an error if any are found. Usage: npm run validate

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PHOTO_EXTENSIONS } from './locations.ts';
import { validateLocations, validateTiles, type PhotoFile } from './validate.ts';

const root = path.join(import.meta.dirname, '..');
const publicDir = path.join(root, 'public');

let data: unknown;
try {
  data = JSON.parse(await readFile(path.join(root, 'data', 'locations.json'), 'utf8'));
} catch (error) {
  console.error(`error: data/locations.json: ${(error as Error).message}`);
  process.exit(1);
}

// The full photos and their previews; any other subfolder is ignored.
const photos: PhotoFile[] = [];
for (const dir of ['photos', 'photos/preview']) {
  const files = (await readdir(path.join(publicDir, dir)).catch(() => []))
    .filter((file) => PHOTO_EXTENSIONS.test(file))
    .sort();
  for (const file of files) {
    const { width, height } = await sharp(path.join(publicDir, dir, file)).metadata();
    photos.push({ path: `${dir}/${file}`, width, height });
  }
}

let tiles: unknown;
try {
  tiles = JSON.parse(await readFile(path.join(root, 'data', 'tiles.json'), 'utf8'));
} catch (error) {
  console.error(`error: data/tiles.json: ${(error as Error).message}`);
  process.exit(1);
}
const images = new Map<string, string>();
for (const entry of Array.isArray(data) ? data : []) {
  const { id, image } = (entry ?? {}) as Record<string, unknown>;
  if (typeof id === 'string' && typeof image === 'string') images.set(id, image);
}
const tileFiles = new Set(
  (await readdir(path.join(publicDir, 'photos', 'tiles'), { recursive: true }).catch(() => [])).map(
    (file) => `photos/tiles/${file.split(path.sep).join('/')}`,
  ),
);

const locationResult = validateLocations(data, photos);
const tileResult = validateTiles(tiles, images, tileFiles);
const errors = [...locationResult.errors, ...tileResult.errors];
const warnings = [...locationResult.warnings, ...tileResult.warnings];
for (const warning of warnings) console.warn(`warning: ${warning}`);
for (const error of errors) console.error(`error: ${error}`);

const count = Array.isArray(data) ? data.length : 0;
if (errors.length > 0) {
  console.error(
    `${errors.length} problem(s) in data/locations.json, data/tiles.json or public/photos/`,
  );
  process.exit(1);
}
const tiled = Object.keys(tiles as object).length;
console.log(
  `${count} location(s), ${photos.length} photo(s) and ${tiled} tiled photo(s) look good`,
);
