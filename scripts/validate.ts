import { previewPath } from '../src/photoPaths.ts';
import { CAMPUS_BOUNDS, imagePath, isOnCampus, type Location } from './locations.ts';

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
  image: [isString, 'a string'],
  capturedAt: [
    (value) => value === null || (isString(value) && !Number.isNaN(Date.parse(value))),
    'an ISO date string or null',
  ],
  capturedBy: [(value) => value === null || isString(value), 'a string or null'],
  indoor: [(value) => typeof value === 'boolean', 'true or false'],
  notes: [isString, 'a string'],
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

    const { id, lat, lng, image } = fields;
    if (isString(id)) {
      if (!KEBAB_CASE.test(id)) error('id should be kebab-case, like "memorial-hall-steps"');
      if (seenIds.has(id)) error('id is used by more than one location');
      seenIds.add(id);
      if (isString(image) && image !== imagePath(id)) {
        error(`image should be "${imagePath(id)}" to match the id`);
      }
    }

    if (isString(image)) {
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
