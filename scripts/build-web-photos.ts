// Writes a web-sized, metadata-free copy and a small preview of each location's photo to public/,
// where the app serves them from. Skips files that are already up to date unless run with --force.
// Usage: npm run photos:web [-- --force]

import { mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { previewPath } from '../src/photoPaths.ts';
import { PHOTO_EXTENSIONS, idFromFilename, type Location } from './locations.ts';
import {
  PREVIEW_QUALITY,
  PREVIEW_WIDTH,
  WEB_QUALITY,
  WEB_WIDTH,
  makeWebPhoto,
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

for (const location of locations) {
  const original = originals.get(location.id);
  await build(location.id, original, location.image, WEB_WIDTH, WEB_QUALITY);

  // Without the original, the committed full-size copy is a fine source for the preview.
  const fullCopy = path.join(publicDir, location.image);
  const preview = previewPath(location.image);
  await build(location.id, original ?? fullCopy, preview, PREVIEW_WIDTH, PREVIEW_QUALITY, {
    maxBytes: PREVIEW_MAX_BYTES,
  });
}

console.log(`Built ${built} photo(s); ${upToDate} already up to date`);
