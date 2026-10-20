import { describe, expect, it } from 'vitest';
import { previewPath } from './photoPaths';

describe('previewPath', () => {
  it('puts the preview in a preview/ folder next to the full photo', () => {
    expect(previewPath('photos/north-green-mid.jpg')).toBe('photos/preview/north-green-mid.jpg');
  });

  it('handles a path without a folder', () => {
    expect(previewPath('gore-hall.jpg')).toBe('preview/gore-hall.jpg');
  });
});
