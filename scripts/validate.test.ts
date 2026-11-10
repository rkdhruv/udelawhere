import { describe, expect, it } from 'vitest';
import type { Location } from './locations.ts';
import { validateLocations, validateTiles, type PhotoFile } from './validate.ts';

/** Random photo names, as `npm run photos:locations` gives them. */
const PHOTO = '0123456789abcdef';
const OTHER_PHOTO = 'fedcba9876543210';

function location(overrides: Partial<Location> = {}): Location {
  return {
    id: 'north-green-mid',
    name: 'North Green, middle',
    lat: 39.68029,
    lng: -75.75237,
    heading: 162.8,
    image: `photos/${PHOTO}.jpg`,
    capturedAt: '2026-10-01T14:30:00-04:00',
    capturedBy: 'nathancblack',
    indoor: false,
    notes: '',
    expectedScore: null,
    plays: 0,
    ...overrides,
  };
}

function photo(path = `photos/${PHOTO}.jpg`, width = 4096, height = 2048): PhotoFile {
  return { path, width, height };
}

/** The full photo and the preview with this name. */
function photos(name = PHOTO): PhotoFile[] {
  return [photo(`photos/${name}.jpg`), photo(`photos/preview/${name}.jpg`, 1024, 512)];
}

describe('validateLocations', () => {
  it('accepts valid locations with matching photos', () => {
    const result = validateLocations(
      [
        location(),
        location({ id: 'gore-hall', image: `photos/${OTHER_PHOTO}.jpg`, capturedAt: null }),
      ],
      [...photos(), ...photos(OTHER_PHOTO)],
    );
    expect(result).toEqual({ errors: [], warnings: [] });
  });

  it('accepts an empty list', () => {
    expect(validateLocations([], [])).toEqual({ errors: [], warnings: [] });
  });

  it('rejects data that is not an array', () => {
    expect(validateLocations({ id: 'x' }, []).errors).toEqual([
      'data/locations.json: expected an array of locations',
    ]);
  });

  it('rejects entries that are not objects', () => {
    expect(validateLocations([null, 'gore-hall'], []).errors).toEqual([
      'entry 0: expected an object',
      'entry 1: expected an object',
    ]);
  });

  describe('fields', () => {
    it('reports missing fields', () => {
      const entry: Partial<Location> = location();
      delete entry.capturedBy;
      expect(validateLocations([entry], photos()).errors).toEqual([
        '"north-green-mid": missing "capturedBy"',
      ]);
    });

    it('reports fields with the wrong type', () => {
      const entry = { ...location(), lat: '39.68', indoor: 'no', notes: null };
      expect(validateLocations([entry], photos()).errors).toEqual([
        '"north-green-mid": "lat" should be a number',
        '"north-green-mid": "indoor" should be true or false',
        '"north-green-mid": "notes" should be a string',
      ]);
    });

    it('rejects an empty name and a capturedAt that is not a date', () => {
      const entry = location({ name: '  ', capturedAt: 'last Tuesday' });
      expect(validateLocations([entry], photos()).errors).toEqual([
        '"north-green-mid": "name" should be a non-empty string',
        '"north-green-mid": "capturedAt" should be an ISO date string or null',
      ]);
    });

    it('rejects NaN-like coordinates', () => {
      const entry = location({ lng: Infinity });
      expect(validateLocations([entry], photos()).errors).toEqual([
        '"north-green-mid": "lng" should be a number',
      ]);
    });

    it('accepts headings from 0 up to 360, or none', () => {
      for (const heading of [0, 162.8, 359.9, null]) {
        expect(validateLocations([location({ heading })], photos()).errors).toEqual([]);
      }
    });

    it('rejects headings outside 0 up to 360', () => {
      for (const heading of [-1, 360, 400, NaN]) {
        expect(validateLocations([location({ heading })], photos()).errors).toEqual([
          '"north-green-mid": "heading" should be degrees from 0 up to 360, or null',
        ]);
      }
    });

    it('reports unknown fields, which are usually typos', () => {
      const entry = { ...location(), capturdBy: 'felix' };
      expect(validateLocations([entry], photos()).errors).toEqual([
        '"north-green-mid": unknown field "capturdBy"',
      ]);
    });

    it('labels entries without a usable id by their position', () => {
      const entry = location({ id: 7 as unknown as string });
      expect(validateLocations([entry], photos()).errors).toContain(
        'entry 0: "id" should be a string',
      );
    });
  });

  describe('expected scores', () => {
    it('accepts a score with plays, or neither', () => {
      const scored = location({ expectedScore: 3120, plays: 6 });
      expect(validateLocations([scored], photos()).errors).toEqual([]);
      expect(validateLocations([location()], photos()).errors).toEqual([]);
    });

    it('requires whole points in range and a whole number of plays', () => {
      const entry = location({ expectedScore: 5001, plays: 1.5 });
      expect(validateLocations([entry], photos()).errors).toEqual([
        '"north-green-mid": "expectedScore" should be whole points from 0 to 5000, or null',
        '"north-green-mid": "plays" should be a whole number, 0 or more',
      ]);
    });

    it('requires the score and plays to agree', () => {
      expect(validateLocations([location({ expectedScore: 2000 })], photos()).errors).toEqual([
        '"north-green-mid": "expectedScore" should be null with no plays; run npm run playtests',
      ]);
      expect(validateLocations([location({ plays: 4 })], photos()).errors).toEqual([
        '"north-green-mid": "expectedScore" is missing for the plays recorded; run npm run playtests',
      ]);
    });
  });

  describe('ids', () => {
    it('requires kebab-case', () => {
      const entry = location({ id: 'North_Green' });
      expect(validateLocations([entry], photos()).errors).toEqual([
        '"North_Green": id should be kebab-case, like "memorial-hall-steps"',
      ]);
    });

    it('rejects duplicates', () => {
      const copy = location({ name: 'Copy', image: `photos/${OTHER_PHOTO}.jpg` });
      const result = validateLocations([location(), copy], [...photos(), ...photos(OTHER_PHOTO)]);
      expect(result.errors).toEqual(['"north-green-mid": id is used by more than one location']);
    });
  });

  describe('images', () => {
    it("requires a random name that doesn't give the spot away", () => {
      const entry = location({ image: 'photos/north-green-mid.jpg' });
      expect(validateLocations([entry], photos('north-green-mid')).errors).toEqual([
        '"north-green-mid": image should have a random name, like "photos/3f9c0a1b2d4e5f60.jpg", ' +
          "so it doesn't give the spot away; run npm run photos:locations",
      ]);
    });

    it('rejects an image used by more than one location', () => {
      const result = validateLocations([location(), location({ id: 'gore-hall' })], photos());
      expect(result.errors).toEqual(['"gore-hall": image is used by more than one location']);
    });
  });

  describe('photos', () => {
    it('reports a missing photo', () => {
      const [, preview] = photos();
      expect(validateLocations([location()], [preview]).errors).toEqual([
        `"north-green-mid": photo public/photos/${PHOTO}.jpg not found; run npm run photos:web`,
      ]);
    });

    it('reports a missing preview', () => {
      const [full] = photos();
      expect(validateLocations([location()], [full]).errors).toEqual([
        `"north-green-mid": photo public/photos/preview/${PHOTO}.jpg not found; run npm run photos:web`,
      ]);
    });

    it('requires a 2:1 panorama', () => {
      const [, preview] = photos();
      const tall = photo(undefined, 4096, 3072);
      expect(validateLocations([location()], [tall, preview]).errors).toEqual([
        `"north-green-mid": photo public/photos/${PHOTO}.jpg is 4096x3072; the 360 viewer needs 2:1`,
      ]);
    });

    it('requires a 2:1 preview', () => {
      const [full] = photos();
      const square = photo(`photos/preview/${PHOTO}.jpg`, 512, 512);
      expect(validateLocations([location()], [full, square]).errors).toEqual([
        `"north-green-mid": photo public/photos/preview/${PHOTO}.jpg is 512x512; the 360 viewer needs 2:1`,
      ]);
    });

    it('warns about photos and previews no location uses', () => {
      const result = validateLocations([location()], [...photos(), ...photos('old-spot')]);
      expect(result).toEqual({
        errors: [],
        warnings: [
          'public/photos/old-spot.jpg is not used by any location',
          'public/photos/preview/old-spot.jpg is not used by any location',
        ],
      });
    });
  });

  describe('coordinates', () => {
    it('rejects coordinates outside the campus area', () => {
      // 0, 0 is what some cameras write before they have a GPS fix.
      expect(validateLocations([location({ lat: 0, lng: 0 })], photos()).errors).toEqual([
        '"north-green-mid": 0, 0 is outside the campus area (lat 39.65 to 39.7, lng -75.78 to -75.72)',
      ]);
    });

    it('catches swapped latitude and longitude', () => {
      const entry = location({ lat: -75.75237, lng: 39.68029 });
      expect(validateLocations([entry], photos()).errors).toHaveLength(1);
    });

    it('checks indoor locations too', () => {
      const entry = location({ indoor: true, lat: 39.75 });
      expect(validateLocations([entry], photos()).errors).toHaveLength(1);
    });
  });
});

describe('validateTiles', () => {
  const images = new Map([['gore-hall', 'photos/gore-hall.jpg']]);
  const levels = [
    { width: 2048, cols: 4, rows: 2 },
    { width: 4096, cols: 8, rows: 4 },
  ];
  /** Every tile of `levels` for Gore Hall, except those in `skip`. */
  function tileFiles(skip: string[] = []): Set<string> {
    const files = new Set<string>();
    for (const { width, cols, rows } of levels) {
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          files.add(`photos/tiles/gore-hall/${width}/${col}_${row}.jpg`);
        }
      }
    }
    for (const file of skip) files.delete(file);
    return files;
  }

  it('accepts tiles that are all there', () => {
    expect(validateTiles({ 'gore-hall': levels }, images, tileFiles())).toEqual({
      errors: [],
      warnings: [],
    });
    expect(validateTiles({}, images, new Set())).toEqual({ errors: [], warnings: [] });
  });

  it('reports missing tiles', () => {
    const result = validateTiles(
      { 'gore-hall': levels },
      images,
      tileFiles(['photos/tiles/gore-hall/4096/7_3.jpg']),
    );
    expect(result.errors).toEqual([
      'data/tiles.json: "gore-hall": 1 tile(s) missing from public/photos/tiles/gore-hall/; run npm run photos:web',
    ]);
  });

  it('reports tiles for an unknown location', () => {
    const result = validateTiles({ 'old-main': levels }, images, tileFiles());
    expect(result.errors).toEqual(['data/tiles.json: "old-main": no location has this id']);
  });

  it('reports levels the viewer cannot show', () => {
    for (const bad of [
      [{ width: 3000, cols: 6, rows: 3 }],
      [{ width: 4096, cols: 8, rows: 8 }],
      [...levels].reverse(),
      [],
    ]) {
      const result = validateTiles({ 'gore-hall': bad }, images, tileFiles());
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain('levels are not ones the viewer can show');
    }
  });
});
