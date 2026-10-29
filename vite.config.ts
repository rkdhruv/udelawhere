/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
