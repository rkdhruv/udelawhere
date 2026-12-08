/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { poolSizes, type MeasuredSpot } from './src/difficulty';

const locations = JSON.parse(
  readFileSync(new URL('data/locations.json', import.meta.url), 'utf8'),
) as (MeasuredSpot & { image: string })[];

// Only the photos' random file names, for Home's backdrop, and how many spots each difficulty
// has, for the choices on offer in Settings. The rest of data/locations.json stays out of the
// bundle when Supabase scores the games (#31).
const photoImages = locations.map((location) => location.image);

export default defineConfig({
  plugins: [react()],
  define: {
    __PHOTO_IMAGES__: JSON.stringify(photoImages),
    __DIFFICULTY_SPOTS__: JSON.stringify(poolSizes(locations)),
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
