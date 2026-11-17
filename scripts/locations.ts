import { randomBytes } from 'node:crypto';
import exifr from 'exifr';

/** One entry in data/locations.json (see data/locations.example.json). */
export interface Location {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /**
   * Compass bearing of the photo's centre, in degrees clockwise from true north. Bearings grow to
   * the right across the photo. Null if unknown; the game then shows no compass for the spot.
   */
  heading: number | null;
  /** Web image path relative to the app root; the file lives in public/. */
  image: string;
  capturedAt: string | null;
  capturedBy: string | null;
  indoor: boolean;
  notes: string;
  /**
   * Average points (0-5000) the team's playtests scored at this spot, or null before any; lower is
   * harder. Set by `npm run playtests` from data/playtests/ (#59).
   */
  expectedScore: number | null;
  /** Playtest guesses that `expectedScore` averages. */
  plays: number;
}

export interface PhotoMetadata {
  gps: { lat: number; lng: number } | null;
  heading: number | null;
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

/**
 * The bearing of a 360 photo's centre from its XMP `GPano:PoseHeadingDegrees`, which Orb and other
 * 360 cameras write. Orb also puts it in EXIF `GPSImgDirection`, with `GPSImgDirectionRef` saying
 * whether it is from true north (`T`) or magnetic north (`M`, when the phone had no location
 * access). Magnetic bearings are about 11° off on campus, so they count as no heading.
 */
export function headingFromTags(tags: Record<string, unknown> | undefined): number | null {
  const heading = tags?.PoseHeadingDegrees;
  if (typeof heading !== 'number' || !Number.isFinite(heading)) return null;
  if (tags?.GPSImgDirectionRef === 'M') return null;
  return Math.round((((heading % 360) + 360) % 360) * 10) / 10;
}

/** The smaller angle between two bearings, in degrees: 0.2 for 359.9 and 0.1. */
function angleBetween(a: number, b: number): number {
  const difference = Math.abs(a - b) % 360;
  return Math.min(difference, 360 - difference);
}

/**
 * Reads GPS position, heading, and capture time from a photo's EXIF and XMP. Missing values come
 * back as null.
 */
export async function readPhotoMetadata(file: string): Promise<PhotoMetadata> {
  const position = await exifr.gps(file).catch(() => undefined);
  const tags = await exifr
    .parse(file, { pick: ['DateTimeOriginal', 'OffsetTimeOriginal'], reviveValues: false })
    .catch(() => undefined);
  // `pick` skips XMP, so the heading needs a full read.
  const panorama = await exifr.parse(file, { xmp: true }).catch(() => undefined);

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
    heading: headingFromTags(panorama),
    capturedAt: exifDateToIso(tags?.DateTimeOriginal, tags?.OffsetTimeOriginal),
  };
}

export function isOnCampus({ lat, lng }: { lat: number; lng: number }): boolean {
  const b = CAMPUS_BOUNDS;
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}

/**
 * Updates the existing locations with what the photos say. GPS wins for outdoor photos, and a
 * photo's heading fills in a missing one; names, notes, capturedBy, the indoor flag, indoor
 * coordinates, and headings already in the file are hand-entered and never touched.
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
    // A heading already in the file stays, since it may have been entered by hand; the photo's only
    // fills in a missing one. Entries written before headings existed have no field at all.
    const kept = location.heading ?? null;
    updated.heading = kept ?? photo.heading;
    if (updated.heading === null) {
      warnings.push(`${photo.file}: no true-north heading; the game shows no compass there`);
    } else if (kept !== null && photo.heading !== null && angleBetween(kept, photo.heading) > 0.1) {
      warnings.push(
        `${photo.file}: the photo's heading is ${photo.heading}°, but data/locations.json keeps ` +
          `${kept}°; set it to null to take the photo's`,
      );
    }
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
      heading: photo.heading,
      image: newImage(),
      capturedAt: photo.capturedAt,
      capturedBy: null,
      indoor: false,
      notes: '',
      expectedScore: null,
      plays: 0,
    });
    added.push(photo.id);
  }

  return { locations, added, warnings };
}
