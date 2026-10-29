import { randomBytes } from 'node:crypto';
import exifr from 'exifr';

/** One entry in data/locations.json (see data/locations.example.json). */
export interface Location {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Web image path relative to the app root; the file lives in public/. */
  image: string;
  capturedAt: string | null;
  capturedBy: string | null;
  indoor: boolean;
  notes: string;
}

export interface PhotoMetadata {
  gps: { lat: number; lng: number } | null;
  capturedAt: string | null;
}

export interface ScannedPhoto extends PhotoMetadata {
  id: string;
  /** File name inside photos/, used in warnings. */
  file: string;
}

export interface MergeResult {
  locations: Location[];
  added: string[];
  warnings: string[];
}

export const PHOTO_EXTENSIONS = /\.jpe?g$/i;

/**
 * Generous box around the UD Newark campus. A fix outside it usually means the camera tagged the
 * photo before it had GPS lock (see docs/photo-capture.md).
 */
export const CAMPUS_BOUNDS = { south: 39.65, north: 39.7, west: -75.78, east: -75.72 };

/** `Gore_Hall Steps.JPG` -> `gore-hall-steps`. */
export function idFromFilename(file: string): string {
  return file
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Served photos get random names, so a player can't tell the spot from the file their browser
 * downloads (#31). A location keeps its name once given one.
 */
export const IMAGE_PATH = /^photos\/[0-9a-f]{16}\.jpg$/;

/** A new random path for a location's web-sized photo, such as `photos/3f9c0a1b2d4e5f60.jpg`. */
export function newImagePath(): string {
  return `photos/${randomBytes(8).toString('hex')}.jpg`;
}

/** `north-green-mid` -> `North green mid`, a starting point until someone names it by hand. */
function nameFromId(id: string): string {
  const words = id.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const roundCoordinate = (value: number) => Math.round(value * 1e6) / 1e6;

/** EXIF `2026:10:01 14:30:00` plus offset `-04:00` -> `2026-10-01T14:30:00-04:00`. */
export function exifDateToIso(date: unknown, offset: unknown): string | null {
  if (typeof date !== 'string') return null;
  const match = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})/.exec(date);
  if (!match || match[1] === '0000') return null;
  const zone = typeof offset === 'string' && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : '';
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}${zone}`;
}

/** Reads GPS position and capture time from a photo's EXIF. Missing values come back as null. */
export async function readPhotoMetadata(file: string): Promise<PhotoMetadata> {
  const position = await exifr.gps(file).catch(() => undefined);
  const tags = await exifr
    .parse(file, { pick: ['DateTimeOriginal', 'OffsetTimeOriginal'], reviveValues: false })
    .catch(() => undefined);

  const lat = position?.latitude;
  const lng = position?.longitude;
  // Some cameras write 0, 0 when they had no fix yet.
  const hasFix =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0);

  return {
    gps: hasFix ? { lat: roundCoordinate(lat), lng: roundCoordinate(lng) } : null,
    capturedAt: exifDateToIso(tags?.DateTimeOriginal, tags?.OffsetTimeOriginal),
  };
}

export function isOnCampus({ lat, lng }: { lat: number; lng: number }): boolean {
  const b = CAMPUS_BOUNDS;
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}

/**
 * Updates the existing locations with what the photos say. GPS wins for outdoor photos; names,
 * notes, capturedBy, the indoor flag, and indoor coordinates are hand-entered and never touched.
 * Entries whose photo isn't present are kept, since not everyone has every photo locally. New
 * locations, and any whose image doesn't have a random name yet, get one from `newImage`.
 */
export function mergeLocations(
  existing: Location[],
  photos: ScannedPhoto[],
  newImage = newImagePath,
): MergeResult {
  const warnings: string[] = [];
  const added: string[] = [];
  const photosById = new Map<string, ScannedPhoto>();

  for (const photo of photos) {
    const other = photosById.get(photo.id);
    if (other) {
      warnings.push(`${photo.file}: same id "${photo.id}" as ${other.file}; skipped`);
      continue;
    }
    photosById.set(photo.id, photo);
    if (photo.gps && !isOnCampus(photo.gps)) {
      warnings.push(
        `${photo.file}: GPS ${photo.gps.lat}, ${photo.gps.lng} is outside the UD Newark area; check the fix`,
      );
    }
  }

  const locations = existing.map((location) => {
    const photo = photosById.get(location.id);
    if (!photo) return location;

    const image = IMAGE_PATH.test(location.image) ? location.image : newImage();
    const updated = { ...location, image };
    if (photo.capturedAt) updated.capturedAt = photo.capturedAt;
    if (!photo.gps) {
      warnings.push(`${photo.file}: no GPS data; keeping the hand-entered coordinates`);
    } else if (!location.indoor) {
      updated.lat = photo.gps.lat;
      updated.lng = photo.gps.lng;
    }
    return updated;
  });

  const knownIds = new Set(existing.map((location) => location.id));
  const newPhotos = [...photosById.values()]
    .filter((photo) => !knownIds.has(photo.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  for (const photo of newPhotos) {
    if (!photo.gps) {
      warnings.push(
        `${photo.file}: no GPS data; not added. Add "${photo.id}" to data/locations.json by hand`,
      );
      continue;
    }
    locations.push({
      id: photo.id,
      name: nameFromId(photo.id),
      lat: photo.gps.lat,
      lng: photo.gps.lng,
      image: newImage(),
      capturedAt: photo.capturedAt,
      capturedBy: null,
      indoor: false,
      notes: '',
    });
    added.push(photo.id);
  }

  return { locations, added, warnings };
}
