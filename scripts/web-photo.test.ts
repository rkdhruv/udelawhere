import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import exifr from 'exifr';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeWebPhoto } from './web-photo.ts';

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
