import { describe, expect, it } from 'vitest';
import { previewPath, tileFolder, tilePath } from './photoPaths';

describe('previewPath', () => {
  it('puts the preview in a preview/ folder next to the full photo', () => {
    expect(previewPath('photos/north-green-mid.jpg')).toBe('photos/preview/north-green-mid.jpg');
  });

  it('handles a path without a folder', () => {
    expect(previewPath('gore-hall.jpg')).toBe('preview/gore-hall.jpg');
  });
});

describe('tilePath', () => {
  it('puts each level of tiles in a folder named after the photo', () => {
    expect(tilePath('photos/north-green-mid.jpg', 8192, 3, 1)).toBe(
      'photos/tiles/north-green-mid/8192/3_1.jpg',
    );
    expect(tileFolder('photos/north-green-mid.jpg')).toBe('photos/tiles/north-green-mid');
  });
});
