// Reads GPS and capture time from the photos in photos/ and updates data/locations.json.
// Usage: npm run photos:locations

import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  PHOTO_EXTENSIONS,
  idFromFilename,
  mergeLocations,
  readPhotoMetadata,
  type Location,
  type ScannedPhoto,
} from './locations.ts';

const root = path.join(import.meta.dirname, '..');
const photosDir = path.join(root, 'photos');
const locationsFile = path.join(root, 'data', 'locations.json');

async function readExisting(): Promise<Location[]> {
  try {
    return JSON.parse(await readFile(locationsFile, 'utf8')) as Location[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

const files = (await readdir(photosDir)).filter((file) => PHOTO_EXTENSIONS.test(file)).sort();
const photos: ScannedPhoto[] = await Promise.all(
  files.map(async (file) => ({
    id: idFromFilename(file),
    file,
    ...(await readPhotoMetadata(path.join(photosDir, file))),
  })),
);

const existing = await readExisting();
const { locations, added, warnings } = mergeLocations(existing, photos);
await writeFile(locationsFile, JSON.stringify(locations, null, 2) + '\n');

for (const warning of warnings) console.warn(`warning: ${warning}`);
console.log(
  `Read ${files.length} photo(s); ${locations.length} location(s) in data/locations.json` +
    (added.length ? `, added ${added.join(', ')} (fill in name and capturedBy by hand)` : ''),
);
