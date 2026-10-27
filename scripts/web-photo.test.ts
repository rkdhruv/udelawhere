import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import exifr from 'exifr';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTiles, makeWebPhoto, tileLevels } from './web-photo.ts';

const withGps = path.join(import.meta.dirname, 'fixtures', 'with-gps.jpg');

describe('makeWebPhoto', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'web-photo-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('resizes to the requested width and keeps the 2:1 shape', async () => {
    const result = await makeWebPhoto(withGps, path.join(dir, 'out.jpg'), 8);
    expect(result).toMatchObject({ width: 8, height: 4 });
    expect(result.bytes).toBeGreaterThan(0);
  });

  it('never enlarges a smaller photo', async () => {
    const result = await makeWebPhoto(withGps, path.join(dir, 'out.jpg'), 4096);
    expect(result).toMatchObject({ width: 16, height: 8 });
  });

  it('strips GPS and all other metadata', async () => {
    expect(await exifr.gps(withGps)).toBeDefined();

    const out = path.join(dir, 'out.jpg');
    await makeWebPhoto(withGps, out, 8);
    const metadata = await sharp(out).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(await exifr.gps(out)).toBeUndefined();
  });
});

describe('tileLevels', () => {
  it('tiles an 8K panorama at full and half width in 512 px tiles', () => {
    expect(tileLevels(8192)).toEqual([
      { width: 4096, cols: 8, rows: 4 },
      { width: 8192, cols: 16, rows: 8 },
    ]);
  });

  it('halves until a level fits the web width, trimming widths to whole tiles', () => {
    expect(tileLevels(11904)).toEqual([
      { width: 2976, cols: 8, rows: 4 },
      { width: 5952, cols: 16, rows: 8 },
      { width: 11904, cols: 32, rows: 16 },
    ]);
    expect(tileLevels(6100)).toEqual([
      { width: 3048, cols: 8, rows: 4 },
      { width: 6096, cols: 16, rows: 8 },
    ]);
  });

  it('skips photos no wider than the web copy', () => {
    expect(tileLevels(4096)).toEqual([]);
  });
});

describe('makeTiles', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'tiles-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('writes square tiles for every level, without metadata', async () => {
    const levels = [
      { width: 8, cols: 2, rows: 1 },
      { width: 16, cols: 4, rows: 2 },
    ];
    const bytes = await makeTiles(withGps, levels, (width, col, row) =>
      path.join(dir, `${width}`, `${col}_${row}.jpg`),
    );
    expect(bytes).toBeGreaterThan(0);
    expect((await readdir(path.join(dir, '8'))).sort()).toEqual(['0_0.jpg', '1_0.jpg']);
    expect(await readdir(path.join(dir, '16'))).toHaveLength(8);

    const tile = path.join(dir, '16', '3_1.jpg');
    const metadata = await sharp(tile).metadata();
    expect(metadata).toMatchObject({ width: 4, height: 4 });
    expect(metadata.exif).toBeUndefined();
    expect(await exifr.gps(tile)).toBeUndefined();
  });
});
