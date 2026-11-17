import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  IMAGE_PATH,
  exifDateToIso,
  headingFromTags,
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
    heading: null,
    image: 'photos/0123456789abcdef.jpg',
    capturedAt: null,
    capturedBy: 'nathancblack',
    indoor: false,
    notes: 'Hand-entered',
    expectedScore: null,
    plays: 0,
    ...overrides,
  };
}

function photo(overrides: Partial<ScannedPhoto> = {}): ScannedPhoto {
  return {
    id: 'north-green-mid',
    file: 'north-green-mid.jpg',
    gps: greenGps,
    heading: 162.8,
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
      heading: null,
      capturedAt: '2026-10-01T14:30:00-04:00',
    });
  });

  it('returns nulls for a photo without metadata', async () => {
    expect(await readPhotoMetadata(fixture('no-gps.jpg'))).toEqual({
      gps: null,
      heading: null,
      capturedAt: null,
    });
  });

  it("reads the heading of a 360 photo's centre", async () => {
    expect((await readPhotoMetadata(fixture('with-heading.jpg'))).heading).toBe(162.8);
  });

  it('treats 0, 0 as no fix', async () => {
    expect((await readPhotoMetadata(fixture('zero-gps.jpg'))).gps).toBeNull();
  });
});

describe('headingFromTags', () => {
  it('reads GPano PoseHeadingDegrees, to a tenth of a degree', () => {
    expect(headingFromTags({ PoseHeadingDegrees: 65.95986688, GPSImgDirectionRef: 'T' })).toBe(66);
    expect(headingFromTags({ PoseHeadingDegrees: 162.8 })).toBe(162.8);
  });

  it('wraps headings into 0 up to 360', () => {
    expect(headingFromTags({ PoseHeadingDegrees: 360 })).toBe(0);
    expect(headingFromTags({ PoseHeadingDegrees: -90 })).toBe(270);
  });

  it('ignores headings from magnetic north, which are about 11° off on campus', () => {
    expect(headingFromTags({ PoseHeadingDegrees: 162.8, GPSImgDirectionRef: 'M' })).toBeNull();
  });

  it('returns null without a heading', () => {
    expect(headingFromTags(undefined)).toBeNull();
    expect(headingFromTags({ GPSImgDirection: 162.8, GPSImgDirectionRef: 'T' })).toBeNull();
    expect(headingFromTags({ PoseHeadingDegrees: 'north' })).toBeNull();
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
    expect(locations).toEqual([
      location({ ...greenGps, heading: 162.8, capturedAt: '2026-10-01T14:30:00-04:00' }),
    ]);
    expect(warnings).toEqual([]);
  });

  it('keeps a hand-entered heading when the photo has none, and warns when neither has one', () => {
    const kept = mergeLocations([location({ heading: 90 })], [photo({ heading: null })]);
    expect(kept.locations[0].heading).toBe(90);
    expect(kept.warnings).toEqual([]);

    const none = mergeLocations([location()], [photo({ heading: null })]);
    expect(none.locations[0].heading).toBeNull();
    expect(none.warnings).toEqual([
      'north-green-mid.jpg: no true-north heading; the game shows no compass there',
    ]);
  });

  it('never overwrites a heading already in the file, and warns when the photo disagrees', () => {
    const differs = mergeLocations([location({ heading: 150 })], [photo({ heading: 162.8 })]);
    expect(differs.locations[0].heading).toBe(150);
    expect(differs.warnings).toEqual([
      "north-green-mid.jpg: the photo's heading is 162.8°, but data/locations.json keeps 150°; " +
        "set it to null to take the photo's",
    ]);

    // The same bearing either side of north is no disagreement.
    const same = mergeLocations([location({ heading: 359.95 })], [photo({ heading: 0 })]);
    expect(same.locations[0].heading).toBe(359.95);
    expect(same.warnings).toEqual([]);
  });

  it('adds a heading to entries written before headings existed', () => {
    const old: Partial<Location> = location();
    delete old.heading;
    expect(mergeLocations([old as Location], [photo()]).locations[0].heading).toBe(162.8);
  });

  it('keeps hand-entered coordinates and warns when a photo has no GPS', () => {
    const { locations, warnings } = mergeLocations(
      [location()],
      [photo({ gps: null, capturedAt: null })],
    );
    expect(locations).toEqual([location({ heading: 162.8 })]);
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
      heading: 162.8,
      image: 'photos/fedcba9876543210.jpg',
      capturedAt: null,
      capturedBy: null,
      indoor: false,
      notes: '',
      expectedScore: null,
      plays: 0,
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
