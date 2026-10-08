// Writes a web-sized, metadata-free copy of each location's photo to public/, where the app
// serves it from. Skips photos whose web copy is already up to date unless run with --force.
// Usage: npm run photos:web [-- --force]

import { mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { PHOTO_EXTENSIONS, idFromFilename, type Location } from './locations.ts';
import { makeWebPhoto } from './web-photo.ts';

const root = path.join(import.meta.dirname, '..');
const photosDir = path.join(root, 'photos');
const publicDir = path.join(root, 'public');
const force = process.argv.includes('--force');

const locations = JSON.parse(
  await readFile(path.join(root, 'data', 'locations.json'), 'utf8'),
) as Location[];

const sources = new Map<string, string>();
for (const file of await readdir(photosDir)) {
  if (PHOTO_EXTENSIONS.test(file)) sources.set(idFromFilename(file), path.join(photosDir, file));
}

const modifiedAt = (file: string) =>
  stat(file).then(
    (stats) => stats.mtimeMs,
    () => null,
  );

let built = 0;
let upToDate = 0;
for (const location of locations) {
  const source = sources.get(location.id);
  const destination = path.join(publicDir, location.image);
  const sourceTime = source ? await modifiedAt(source) : null;
  const destinationTime = await modifiedAt(destination);

  if (!source || sourceTime === null) {
    if (destinationTime === null) {
      console.warn(`warning: ${location.id}: no photo in photos/ and no web copy in public/`);
    } else {
      upToDate += 1;
    }
    continue;
  }
  if (!force && destinationTime !== null && destinationTime >= sourceTime) {
    upToDate += 1;
    continue;
  }

  await mkdir(path.dirname(destination), { recursive: true });
  const result = await makeWebPhoto(source, destination);
  if (result.width !== result.height * 2) {
    console.warn(
      `warning: ${location.id}: ${result.width}x${result.height} is not 2:1; the 360 viewer expects an equirectangular panorama`,
    );
  }
  console.log(
    `${location.image}: ${result.width}x${result.height}, ${(result.bytes / 1e6).toFixed(1)} MB`,
  );
  built += 1;
}

console.log(`Built ${built} web photo(s); ${upToDate} already up to date`);
