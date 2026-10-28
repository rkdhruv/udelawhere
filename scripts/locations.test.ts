import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  IMAGE_PATH,
  exifDateToIso,
  idFromFilename,
  mergeLocations,
  newImagePath,
  readPhotoMetadata,
  type Location,
  type ScannedPhoto,
} from './locations.ts';

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name);

const greenGps = { lat: 39.68029, lng: -75.75237 };

function location(overrides: Partial<Location> = {}): Location {
  return {
    id: 'north-green-mid',
    name: 'North Green, middle',
    lat: 39.68,
    lng: -75.752,
    image: 'photos/0123456789abcdef.jpg',
    capturedAt: null,
    capturedBy: 'nathancblack',
    indoor: false,
    notes: 'Hand-entered',
    ...overrides,
  };
}

function photo(overrides: Partial<ScannedPhoto> = {}): ScannedPhoto {
  return {
    id: 'north-green-mid',
    file: 'north-green-mid.jpg',
    gps: greenGps,
    capturedAt: '2026-10-01T14:30:00-04:00',
    ...overrides,
  };
}

describe('idFromFilename', () => {
  it('turns file names into kebab-case ids', () => {
    expect(idFromFilename('north-green-mid.jpg')).toBe('north-green-mid');
    expect(idFromFilename('crosswalk_GoreHall.JPG')).toBe('crosswalk-gorehall');
    expect(idFromFilename(' Evans Hall (front).jpeg')).toBe('evans-hall-front');
  });
});

describe('exifDateToIso', () => {
  it('converts EXIF dates and keeps the offset', () => {
    expect(exifDateToIso('2026:10:01 14:30:00', '-04:00')).toBe('2026-10-01T14:30:00-04:00');
  });

  it('leaves the offset off when the camera did not record one', () => {
    expect(exifDateToIso('2026:10:01 14:30:00', undefined)).toBe('2026-10-01T14:30:00');
  });

  it('rejects missing and blank dates', () => {
    expect(exifDateToIso(undefined, undefined)).toBeNull();
    expect(exifDateToIso('0000:00:00 00:00:00', undefined)).toBeNull();
  });
});

describe('readPhotoMetadata', () => {
  it('reads GPS and capture time', async () => {
    expect(await readPhotoMetadata(fixture('with-gps.jpg'))).toEqual({
      gps: greenGps,
      capturedAt: '2026-10-01T14:30:00-04:00',
    });
  });

  it('returns nulls for a photo without metadata', async () => {
    expect(await readPhotoMetadata(fixture('no-gps.jpg'))).toEqual({
      gps: null,
      capturedAt: null,
    });
  });

  it('treats 0, 0 as no fix', async () => {
    expect((await readPhotoMetadata(fixture('zero-gps.jpg'))).gps).toBeNull();
  });
});

describe('newImagePath', () => {
  it('makes random names that say nothing about the spot', () => {
    const paths = Array.from({ length: 50 }, newImagePath);
    for (const image of paths) expect(image).toMatch(IMAGE_PATH);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe('mergeLocations', () => {
  it('updates coordinates and capture time from GPS but keeps hand-entered fields', () => {
    const { locations, warnings } = mergeLocations([location()], [photo()]);
    expect(locations).toEqual([location({ ...greenGps, capturedAt: '2026-10-01T14:30:00-04:00' })]);
    expect(warnings).toEqual([]);
  });

  it('keeps hand-entered coordinates and warns when a photo has no GPS', () => {
    const { locations, warnings } = mergeLocations(
      [location()],
      [photo({ gps: null, capturedAt: null })],
    );
    expect(locations).toEqual([location()]);
    expect(warnings).toEqual([
      'north-green-mid.jpg: no GPS data; keeping the hand-entered coordinates',
    ]);
  });

  it('never moves indoor locations', () => {
    const indoor = location({ indoor: true });
    expect(mergeLocations([indoor], [photo()]).locations[0]).toMatchObject({
      lat: indoor.lat,
      lng: indoor.lng,
      indoor: true,
    });
  });

  it('keeps locations whose photo is not on this machine', () => {
    const elsewhere = location({ id: 'memorial-hall-steps' });
    expect(mergeLocations([elsewhere], []).locations).toEqual([elsewhere]);
  });

  it('adds new photos with GPS after the existing entries', () => {
    const { locations, added } = mergeLocations(
      [location()],
      [photo(), photo({ id: 'evans-hall-front', file: 'evans-hall-front.jpg', capturedAt: null })],
      () => 'photos/fedcba9876543210.jpg',
    );
    expect(added).toEqual(['evans-hall-front']);
    expect(locations[1]).toEqual({
      id: 'evans-hall-front',
      name: 'Evans hall front',
      ...greenGps,
      image: 'photos/fedcba9876543210.jpg',
      capturedAt: null,
      capturedBy: null,
      indoor: false,
      notes: '',
    });
  });

  it('gives a location whose image names the spot a random one', () => {
    const named = location({ image: 'photos/north-green-mid.jpg' });
    const { locations } = mergeLocations([named], [photo()], () => 'photos/fedcba9876543210.jpg');
    expect(locations[0].image).toBe('photos/fedcba9876543210.jpg');
  });

  it('warns about and skips new photos without GPS', () => {
    const { locations, added, warnings } = mergeLocations(
      [],
      [photo({ id: 'smith-hall', file: 'smith-hall.jpg', gps: null })],
    );
    expect(locations).toEqual([]);
    expect(added).toEqual([]);
    expect(warnings[0]).toMatch(/smith-hall\.jpg: no GPS data; not added/);
  });

  it('warns about fixes outside campus', () => {
    const { warnings } = mergeLocations([], [photo({ gps: { lat: 39.9526, lng: -75.1652 } })]);
    expect(warnings[0]).toMatch(/outside the UD Newark area/);
  });

  it('skips a second photo with the same id', () => {
    const { locations, warnings } = mergeLocations(
      [],
      [photo(), photo({ file: 'North Green Mid.JPG' })],
    );
    expect(locations).toHaveLength(1);
    expect(warnings).toEqual([
      'North Green Mid.JPG: same id "north-green-mid" as north-green-mid.jpg; skipped',
    ]);
  });
});
