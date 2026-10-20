// Checks data/locations.json and the photos in public/photos/ for mistakes that would break rounds:
// missing or mistyped fields, duplicate ids, missing or non-2:1 photos or previews, off-campus
// coordinates.
// Exits with an error if any are found. Usage: npm run validate

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PHOTO_EXTENSIONS } from './locations.ts';
import { validateLocations, type PhotoFile } from './validate.ts';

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

const { errors, warnings } = validateLocations(data, photos);
for (const warning of warnings) console.warn(`warning: ${warning}`);
for (const error of errors) console.error(`error: ${error}`);

const count = Array.isArray(data) ? data.length : 0;
if (errors.length > 0) {
  console.error(`${errors.length} problem(s) in data/locations.json or public/photos/`);
  process.exit(1);
}
console.log(`${count} location(s) and ${photos.length} photo(s) look good`);
