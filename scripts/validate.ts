import { previewPath, tileFolder, tilePath } from '../src/photoPaths.ts';
import { MAX_POINTS } from '../src/scoring.ts';
import { CAMPUS_BOUNDS, IMAGE_PATH, isOnCampus, type Location } from './locations.ts';

/** A photo found in public/, by its path relative to public/ (the same form as `image`). */
export interface PhotoFile {
  path: string;
  width: number;
  height: number;
}

export interface ValidationResult {
  errors: string[];
  warnings: string[];
}

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Each field of a `Location`, with a check for its type and how to describe that type. */
const FIELDS: Record<keyof Location, [check: (value: unknown) => boolean, type: string]> = {
  id: [isString, 'a string'],
  name: [(value) => isString(value) && value.trim() !== '', 'a non-empty string'],
  lat: [isNumber, 'a number'],
  lng: [isNumber, 'a number'],
  heading: [
    (value) => value === null || (isNumber(value) && value >= 0 && value < 360),
    'degrees from 0 up to 360, or null',
  ],
  image: [isString, 'a string'],
  capturedAt: [
    (value) => value === null || (isString(value) && !Number.isNaN(Date.parse(value))),
    'an ISO date string or null',
  ],
  capturedBy: [(value) => value === null || isString(value), 'a string or null'],
  indoor: [(value) => typeof value === 'boolean', 'true or false'],
  notes: [isString, 'a string'],
  expectedScore: [
    (value) =>
      value === null ||
      (Number.isInteger(value) && isNumber(value) && value >= 0 && value <= MAX_POINTS),
    `whole points from 0 to ${MAX_POINTS}, or null`,
  ],
  plays: [
    (value) => Number.isInteger(value) && (value as number) >= 0,
    'a whole number, 0 or more',
  ],
};

/**
 * Checks the contents of data/locations.json against the photos in public/. Errors would break
 * rounds in production; warnings are worth a look but don't fail the check.
 */
export function validateLocations(data: unknown, photos: PhotoFile[]): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Array.isArray(data)) {
    return { errors: ['data/locations.json: expected an array of locations'], warnings };
  }

  const photosByPath = new Map(photos.map((photo) => [photo.path, photo]));
  const seenIds = new Set<string>();
  const usedImages = new Set<string>();

  data.forEach((entry: unknown, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      errors.push(`entry ${index}: expected an object`);
      return;
    }
    const fields = entry as Record<string, unknown>;
    const label = isString(fields.id) && fields.id ? `"${fields.id}"` : `entry ${index}`;
    const error = (message: string) => errors.push(`${label}: ${message}`);

    for (const [field, [check, type]] of Object.entries(FIELDS)) {
      if (!(field in fields)) error(`missing "${field}"`);
      else if (!check(fields[field])) error(`"${field}" should be ${type}`);
    }
    for (const field of Object.keys(fields)) {
      if (!(field in FIELDS)) error(`unknown field "${field}"`);
    }

    const { id, lat, lng, image, expectedScore, plays } = fields;
    if (isString(id)) {
      if (!KEBAB_CASE.test(id)) error('id should be kebab-case, like "memorial-hall-steps"');
      if (seenIds.has(id)) error('id is used by more than one location');
      seenIds.add(id);
    }

    if (isString(image)) {
      if (!IMAGE_PATH.test(image)) {
        error(
          'image should have a random name, like "photos/3f9c0a1b2d4e5f60.jpg", so it ' +
            "doesn't give the spot away; run npm run photos:locations",
        );
      }
      if (usedImages.has(image)) error('image is used by more than one location');
      for (const file of [image, previewPath(image)]) {
        usedImages.add(file);
        const photo = photosByPath.get(file);
        if (!photo) {
          error(`photo public/${file} not found; run npm run photos:web`);
        } else if (photo.width !== photo.height * 2) {
          error(`photo public/${file} is ${photo.width}x${photo.height}; the 360 viewer needs 2:1`);
        }
      }
    }

    // Set together by npm run playtests: no plays means no expected score, and the reverse.
    if (plays === 0 && isNumber(expectedScore)) {
      error('"expectedScore" should be null with no plays; run npm run playtests');
    }
    if (isNumber(plays) && plays > 0 && expectedScore === null) {
      error('"expectedScore" is missing for the plays recorded; run npm run playtests');
    }

    if (isNumber(lat) && isNumber(lng) && !isOnCampus({ lat, lng })) {
      const b = CAMPUS_BOUNDS;
      error(
        `${lat}, ${lng} is outside the campus area ` +
          `(lat ${b.south} to ${b.north}, lng ${b.west} to ${b.east})`,
      );
    }
  });

  for (const photo of photos) {
    if (!usedImages.has(photo.path)) {
      warnings.push(`public/${photo.path} is not used by any location`);
    }
  }

  return { errors, warnings };
}

const isPowerOfTwo = (value: unknown) =>
  isNumber(value) && value >= 1 && (value & (value - 1)) === 0;

/**
 * Checks data/tiles.json against the locations' photos (`images`, by id) and the tile files in
 * public/: each entry belongs to a location, its levels are ones the viewer can show, and none of
 * its tiles are missing.
 */
export function validateTiles(
  data: unknown,
  images: Map<string, string>,
  tileFiles: Set<string>,
): ValidationResult {
  const errors: string[] = [];
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {
      errors: ['data/tiles.json: expected an object of tile levels by location id'],
      warnings: [],
    };
  }

  for (const [id, levels] of Object.entries(data)) {
    const error = (message: string) => errors.push(`data/tiles.json: "${id}": ${message}`);
    const image = images.get(id);
    if (!image) {
      error('no location has this id');
      continue;
    }
    // Square tiles in power-of-2 columns and rows, smallest level first.
    const valid =
      Array.isArray(levels) &&
      levels.length > 0 &&
      levels.every(
        (level, i) =>
          isPowerOfTwo(level?.cols) &&
          level.rows * 2 === level.cols &&
          isNumber(level.width) &&
          level.width > 0 &&
          level.width % level.cols === 0 &&
          (i === 0 || level.width > levels[i - 1].width),
      );
    if (!valid) {
      error('levels are not ones the viewer can show; run npm run photos:web -- --force');
      continue;
    }
    let missing = 0;
    for (const { width, cols, rows } of levels) {
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          if (!tileFiles.has(tilePath(image, width, col, row))) missing += 1;
        }
      }
    }
    if (missing > 0) {
      error(`${missing} tile(s) missing from public/${tileFolder(image)}/; run npm run photos:web`);
    }
  }
  return { errors, warnings: [] };
}
