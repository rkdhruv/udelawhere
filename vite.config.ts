/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Only the photos' random file names, for Home's backdrop and the number of rounds on offer. The
// rest of data/locations.json stays out of the bundle when Supabase scores the games (#31).
const photoImages = (
  JSON.parse(readFileSync(new URL('data/locations.json', import.meta.url), 'utf8')) as {
    image: string;
  }[]
).map((location) => location.image);

export default defineConfig({
  plugins: [react()],
  define: {
    __PHOTO_IMAGES__: JSON.stringify(photoImages),
  },
  build: {
    // The 360 viewer's chunk is about 630 kB, nearly all of it three.js, which can't be split
    // further. It loads with the first panorama, not with the home screen.
    chunkSizeWarningLimit: 650,
  },
  test: {
    // Every test here takes well under a second, but a busy shared CI runner has stalled one past
    // Vitest's default 5 s (shareText, 5.2 s, on a run that passed when retried).
    testTimeout: 20_000,
  },
});
