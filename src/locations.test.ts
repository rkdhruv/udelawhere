import { afterEach, describe, expect, it, vi } from 'vitest';
import { photoUrl, previewUrl } from './locations';

const location = {
  id: 'north-green-mid',
  name: 'North Green, middle',
  lat: 39.68029,
  lng: -75.75237,
  heading: 162.8,
  image: 'photos/north-green-mid.jpg',
};

describe('photo URLs', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('work at the site root', () => {
    vi.stubEnv('BASE_URL', '/');
    expect(photoUrl(location)).toBe('/photos/north-green-mid.jpg');
    expect(previewUrl(location)).toBe('/photos/preview/north-green-mid.jpg');
  });

  it('work in a subpath given with a trailing slash', () => {
    vi.stubEnv('BASE_URL', '/udelawhere-0f486a/');
    expect(photoUrl(location)).toBe('/udelawhere-0f486a/photos/north-green-mid.jpg');
    expect(previewUrl(location)).toBe('/udelawhere-0f486a/photos/preview/north-green-mid.jpg');
  });

  // GitLab Pages builds used to pass the base like this, which broke every photo.
  it('work in a subpath given without a trailing slash', () => {
    vi.stubEnv('BASE_URL', '/udelawhere-0f486a');
    expect(photoUrl(location)).toBe('/udelawhere-0f486a/photos/north-green-mid.jpg');
    expect(previewUrl(location)).toBe('/udelawhere-0f486a/photos/preview/north-green-mid.jpg');
  });
});
